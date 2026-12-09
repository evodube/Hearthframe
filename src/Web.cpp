// Hearthframe - an in-game picture gallery and wall frames for Skyrim Special Edition
// Copyright (C) 2026 evodube
//
// This program is free software: you can redistribute it and/or modify it under the terms of the
// GNU General Public License as published by the Free Software Foundation, either version 3 of the
// License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
// even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License along with this program
// (LICENSE.txt). If not, see <https://www.gnu.org/licenses/>.

#include "Web.h"

#include "GameCursor.h"

#include "magelight/MagelightUI_API.h"  // Magelight UI's public API (MIT, src/magelight/LICENSE-MagelightUI.txt)

namespace fs = std::filesystem;

namespace Web
{
	namespace
	{
		namespace ML = MAGELIGHT_API;

		const ML::MagelightApi4* g_api = nullptr;
		ML::ModId                g_mod = 0;
		ML::ViewId               g_view = 0;     // the gallery page
		ML::ViewId               g_hudView = 0;  // the bar while hanging
		std::atomic<bool>        g_dead{ false };     // the page couldn't load, or the overlay turned itself off
		std::atomic<bool>        g_hudDead{ false };
		std::atomic<bool>        g_open{ false };     // holds UI mode
		std::atomic<bool>        g_want{ false };     // asked for it
		std::atomic<std::int64_t> g_askedAt{ 0 };
		std::atomic<bool>        g_evEntered{ false }, g_evExited{ false }, g_evReady{ false };
		std::atomic<bool>        g_hudReload{ false };
		bool                     g_hudShown = false;
		std::string              g_hudLast;
		std::atomic<bool>        g_gpuLogged{ false };

		std::mutex               g_msgMtx;
		std::vector<std::string> g_msgs;

		struct Retired
		{
			ML::ImageId               id = 0;
			ID3D11ShaderResourceView* srv = nullptr;
			std::int64_t              at = 0;  // free from this time on (steady ms)
		};
		std::mutex           g_retireMtx;
		std::vector<Retired> g_retired;
		std::atomic<std::uint32_t> g_imageSerial{ 0 };

		std::int64_t NowMs()
		{
			return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
		}

		bool Host(std::uint32_t a_version) { return g_api && g_api->hostVersionNumber >= a_version; }

		std::string Utf8(const fs::path& a_p)
		{
			const auto u = a_p.u8string();
			return { reinterpret_cast<const char*>(u.data()), u.size() };
		}

		// Data\Magelight\Hearthframe\views\<a_name>\index.html, "" if it isn't installed
		std::string PagePath(const wchar_t* a_name)
		{
			wchar_t buf[MAX_PATH]{};
			::GetModuleFileNameW(nullptr, buf, MAX_PATH);
			const auto      p = fs::path(buf).parent_path() / L"Data" / L"Magelight" / L"Hearthframe" / L"views" / a_name / L"index.html";
			std::error_code ec;
			return fs::exists(p, ec) ? Utf8(p) : std::string();
		}

		// the page's thread (or the render thread): only copy it out
		void OnMessage(ML::ViewId, const char* a_arg, void*)
		{
			if (!a_arg) {
				return;
			}
			std::lock_guard lk(g_msgMtx);
			if (g_msgs.size() < 4096) {
				g_msgs.emplace_back(a_arg);
			}
		}

		// the game thread (SKSE task)
		void OnEvent(const ML::EventData* a_ev, void*)
		{
			if (!a_ev) {
				return;
			}
			if (g_hudView && a_ev->view == g_hudView) {
				if (a_ev->type == ML::Event::ViewLoadFailed) {
					g_hudDead = true;
					spdlog::warn("Magelight: the hanging bar's page didn't load ({}): the classic bar", a_ev->detail ? a_ev->detail : "");
				} else if (a_ev->type == ML::Event::ViewReloaded || a_ev->type == ML::Event::ViewDomReady) {
					g_hudReload = true;  // (send the values again)
				} else if (a_ev->type == ML::Event::ConsoleMessage && a_ev->x >= 1) {
					spdlog::warn("Hanging bar page{} line {}: {}", a_ev->x >= 2 ? " error" : "", a_ev->y, a_ev->detail ? a_ev->detail : "");
				}
				return;
			}
			if (a_ev->view && a_ev->view != g_view) {
				return;
			}
			switch (a_ev->type) {
			case ML::Event::ViewDomReady:
			case ML::Event::ViewReloaded:
				g_evReady = true;
				break;
			case ML::Event::ViewLoadFailed:
				spdlog::error("Magelight: the gallery page couldn't load ({}); the classic windows open instead", a_ev->detail ? a_ev->detail : "");
				g_dead = true;
				break;
			case ML::Event::RenderDead:
				spdlog::error("Magelight UI turned its overlay off; the classic windows open instead");
				g_dead = true;
				g_hudDead = true;
				if (g_open || g_want) {
					g_evExited = true;
				}
				g_open = false;
				g_want = false;
				break;
			case ML::Event::UIModeEntered:
				g_open = true;
				g_want = false;
				g_evEntered = true;
				g_api->ShowView(g_view, true);
				break;
			case ML::Event::UIModeExited:
			case ML::Event::UIModeRefused:
				if (a_ev->type == ML::Event::UIModeRefused) {
					spdlog::info("Magelight didn't open the gallery ({})", a_ev->detail ? a_ev->detail : "");
				}
				g_open = false;
				g_want = false;
				g_evExited = true;
				g_api->ShowView(g_view, false);  // (leaving UI mode doesn't hide a page by itself)
				break;
			case ML::Event::ConsoleMessage:
				if (a_ev->x >= 1) {
					spdlog::warn("Gallery page{} line {}: {}", a_ev->x >= 2 ? " error" : "", a_ev->y, a_ev->detail ? a_ev->detail : "");
				}
				break;
			default:
				break;
			}
		}

		void OnLog(int a_level, const char* a_msg, void*)
		{
			if (a_level >= 1) {
				spdlog::warn("Magelight: {}", a_msg ? a_msg : "");
			}
		}

		ML::ViewId MakeView(const char* a_name, const std::string& a_path, bool a_hud)
		{
			ML::ViewDesc vd{};
			vd.size = sizeof(vd);
			vd.name = a_name;
			vd.htmlPath = a_path.c_str();
			vd.anchor = ML::Anchor::TopLeft;
			vd.fullscreen = true;
			vd.clickThrough = a_hud;
			vd.startVisible = false;
			vd.layer = a_hud ? ML::Layer::Hud : ML::Layer::Panel;
			vd.uiScale = 0.0f;
			vd.onDomReady = nullptr;
			ML::ViewId id = 0;
			if (g_api->CreateViewEx(g_mod, &vd, &id) != ML::Result::Ok || !id) {
				spdlog::warn("Magelight: the {} page wasn't made ({})", a_name, g_api->GetLastErrorMessage(g_mod));
				return 0;
			}
			return id;
		}
	}

	void Startup(bool a_enabled)
	{
		if (!a_enabled) {
			spdlog::info("Magelight UI: switched off (bMagelight=0): the classic windows");
			return;
		}
		g_api = ML::RequestApi4();
		if (!g_api) {
			spdlog::info("Magelight UI isn't installed: the classic windows");
			return;
		}
		const std::string page = PagePath(L"gallery");
		if (page.empty()) {
			spdlog::warn("Magelight UI {} is there, but Data\\Magelight\\Hearthframe\\views\\gallery\\index.html isn't: the classic windows", g_api->hostVersion);
			g_api = nullptr;
			return;
		}
		ML::ModDesc d{};
		d.size = sizeof(d);
		d.modId = "Hearthframe";
		d.displayName = "Hearthframe";
		d.modVersion = 0;
		d.minHostVersion = ML::PackVersion(1, 5, 0);
		d.callbackThread = ML::CallbackThread::GameThread;
		d.onEvent = &OnEvent;
		d.onLog = &OnLog;
		d.user = nullptr;
		d.sessionName = nullptr;
		if (const auto r = g_api->RegisterMod(&d, &g_mod); r != ML::Result::Ok) {
			spdlog::warn("Magelight UI {}: Hearthframe couldn't register (result {}; it needs 1.5.0 or newer): the classic windows", g_api->hostVersion, static_cast<int>(r));
			g_api = nullptr;
			return;
		}
		g_view = MakeView("gallery", page, false);
		if (!g_view) {
			return;
		}
		g_api->RegisterJSListenerEx(g_view, "hf", &OnMessage, nullptr);
		if (Host(3111)) {
			g_api->SetViewPrepaint(g_view, true);  // the first open is already painted
		}
		if (Host(2800)) {
			g_api->SetScrollStep(g_view, 120);  // (Magelight's own is 40 px a notch: slow through a big folder)
		}
		if (Host(2900)) {
			g_api->SetViewSounds(g_view, "open", "close");  // (the game's own menu sounds)
		}
		// The cursor the game shows (its Interface\cursormenu.swf: a cursor mod's, read on the spot, or the vanilla one the
		// page ships a drawing of) instead of Magelight's arrow, as in Hearthsworn's ledger; the I-beam stays over text fields.
		if (Host(3100) && g_api->QueryCapability("cursor") == 1) {
			GameCursor::Found gc;
			const bool        own = GameCursor::Read(gc);
			ML::CursorDesc    cd{};
			cd.size = sizeof(cd);
			cd.hotspotX = own ? gc.hotX : 1.0f;
			cd.hotspotY = own ? gc.hotY : 1.0f;
			cd.height = own ? gc.height : 58.0f;  // (vanilla: 42 px in a 640x480 movie, placed at 0.62)
			cd.pressShrink = true;
			for (const auto state : { ML::kCursorArrow, ML::kCursorPointer }) {
				cd.state = state;
				cd.imagePath = !own ? "img/cursor.png" : state == ML::kCursorPointer ? gc.pointer.c_str() : gc.arrow.c_str();
				if (g_api->SetViewCursor(g_view, &cd) != ML::Result::Ok) {
					spdlog::info("Magelight: the game's cursor wasn't taken ({}): Magelight's arrow", g_api->GetLastErrorMessage(g_mod));
					break;
				}
			}
			spdlog::info("Magelight: the cursor is {}", own ? "the cursor mod's (from cursormenu.swf)" : "the game's arrow");
		}
		if (const std::string hud = PagePath(L"hud"); !hud.empty()) {
			g_hudView = MakeView("hud", hud, true);
		}
		spdlog::info("Magelight UI {}: Hearthframe's windows are its pages{}", g_api->hostVersion, g_hudView ? "" : " (the hanging bar stays classic)");
	}

	bool HasHost() { return g_api && g_mod && g_view && !g_dead; }

	bool Usable()
	{
		if (!HasHost()) {
			return false;
		}
		const bool gpu = g_api->IsGpuAccelerated && g_api->IsGpuAccelerated();
		if (!gpu && !g_gpuLogged.exchange(true)) {
			spdlog::warn("Magelight UI draws on the CPU here and can't show pictures: the classic windows");
		}
		return gpu;
	}

	bool IsOpen() { return g_open || g_want; }
	bool Pending() { return g_want && !g_open; }

	bool Open()
	{
		if (!HasHost()) {
			return false;
		}
		if (IsOpen()) {
			return true;
		}
		std::uint32_t flags = ML::kUIModeFlagNone;  // the world keeps going (a frame being changed or moved shows it)
		if (Host(10100)) {
			flags |= ML::kUIModeFlagReclaim;
		}
		g_want = true;
		g_askedAt = NowMs();
		if (const auto r = g_api->RequestUIMode(g_view, flags); r != ML::Result::Ok) {
			g_want = false;
			spdlog::info("Magelight: UI mode refused ({}: {})", static_cast<int>(r), g_api->GetLastErrorMessage(g_mod));
			return false;
		}
		return true;
	}

	void Retry()
	{
		// The key pressed again while the last ask is still waiting on Magelight (another mod holding UI mode, a menu
		// opening as it was asked...): drop that ask and ask again, rather than the key doing nothing until it answers
		if (!g_api || !g_mod || !Pending() || NowMs() - g_askedAt < 400) {
			return;
		}
		spdlog::info("Magelight: still waiting on UI mode after {} ms; asking again", NowMs() - g_askedAt.load());
		if (Host(10100)) {
			g_api->CancelUIModeRequest(g_mod);
		} else {
			g_api->ReleaseUIMode(g_mod);
		}
		g_want = false;
		Open();
	}

	void Close()
	{
		if (!g_api || !g_mod || !IsOpen()) {
			return;
		}
		if (!g_open && Host(10100) && g_api->CancelUIModeRequest(g_mod) == ML::Result::Ok) {
			g_want = false;
			g_evExited = true;
			return;
		}
		g_api->ReleaseUIMode(g_mod);
	}

	void Call(const char* a_fn, const std::string& a_json)
	{
		if (g_api && g_view && !g_dead) {
			g_api->InteropCall(g_view, a_fn, a_json.c_str());
		}
	}

	Events TakeEvents()
	{
		Events e;
		e.entered = g_evEntered.exchange(false);
		e.exited = g_evExited.exchange(false);
		e.ready = g_evReady.exchange(false);
		return e;
	}

	std::vector<std::string> TakeMessages()
	{
		std::vector<std::string> out;
		std::lock_guard          lk(g_msgMtx);
		out.swap(g_msgs);
		return out;
	}

	void Tick()
	{
		// an ask for UI mode that neither opened nor was refused: let it go, so the key isn't swallowed from then on
		if (Pending() && NowMs() - g_askedAt > 4000) {
			spdlog::info("Magelight: UI mode never came ({} ms); the ask is dropped", NowMs() - g_askedAt.load());
			if (Host(10100)) {
				g_api->CancelUIModeRequest(g_mod);
			} else {
				g_api->ReleaseUIMode(g_mod);
			}
			g_want = false;
			g_evExited = true;
		}
		std::vector<Retired> due;
		{
			std::lock_guard lk(g_retireMtx);
			const auto      now = NowMs();
			for (auto it = g_retired.begin(); it != g_retired.end();) {
				if (it->at <= now) {
					due.push_back(*it);
					it = g_retired.erase(it);
				} else {
					++it;
				}
			}
		}
		for (auto& r : due) {
			if (r.id && g_api && g_api->UnregisterImage) {
				g_api->UnregisterImage(r.id);
			}
			if (r.srv) {
				r.srv->Release();
			}
		}
		if (g_hudReload.exchange(false)) {
			g_hudLast.clear();
		}
	}

	std::uint32_t RegisterImage(ID3D11ShaderResourceView* a_srv, unsigned a_w, unsigned a_h)
	{
		if (!a_srv || !g_api || !g_mod || !g_api->IsGpuAccelerated || !g_api->IsGpuAccelerated()) {
			return 0;
		}
		const std::string name = fmt::format("hearthframe.{}", ++g_imageSerial);
		ML::ImageId       id = 0;
		if (g_api->RegisterTextureImageEx) {
			if (g_api->RegisterTextureImageEx(g_mod, name.c_str(), a_srv, a_w, a_h, &id) != ML::Result::Ok) {
				id = 0;
			}
		} else if (g_api->RegisterTextureImage) {
			id = g_api->RegisterTextureImage(name.c_str(), a_srv, a_w, a_h);
		}
		if (!id) {
			spdlog::warn("Magelight: a picture couldn't be handed to the page ({})", g_api->GetLastErrorMessage ? g_api->GetLastErrorMessage(g_mod) : "");
		}
		return id;
	}

	std::string ImageUrl(std::uint32_t a_id)
	{
		const char* u = g_api && a_id && g_api->ImageUrl ? g_api->ImageUrl(a_id) : nullptr;
		return u ? u : "";
	}

	void ReleaseImage(std::uint32_t a_id, ID3D11ShaderResourceView* a_srv)
	{
		if (!a_id && !a_srv) {
			return;
		}
		std::lock_guard lk(g_retireMtx);
		g_retired.push_back({ a_id, a_srv, NowMs() + 1500 });
	}

	bool HudUsable() { return g_api && g_hudView && !g_hudDead && !g_dead; }

	void Hud(const std::string& a_json)
	{
		if (!HudUsable()) {
			return;
		}
		if (a_json != g_hudLast) {
			g_hudLast = a_json;
			g_api->InteropCall(g_hudView, "hfHud", a_json.c_str());
		}
		if (!g_hudShown) {
			g_api->ShowView(g_hudView, true);
			g_hudShown = true;
		}
	}

	void HideHud()
	{
		if (g_hudShown && g_api && g_hudView) {
			g_api->ShowView(g_hudView, false);
		}
		g_hudShown = false;
	}
}
