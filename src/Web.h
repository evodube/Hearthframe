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

#pragma once

// Hearthframe's windows as HTML pages drawn by Magelight UI (an optional SKSE plugin: Data\SKSE\Plugins\Magelight.dll).
//   Data\Magelight\Hearthframe\views\gallery\index.html  the gallery, viewer, hang dialog, placed pictures, settings
//                                                        and the frame menu (one page, held in Magelight's UI mode)
//   Data\Magelight\Hearthframe\views\hud\index.html      the bar at the bottom while hanging (click-through)
// This file is only the plumbing to Magelight: Gallery.cpp decides what the pages show and does what they ask.
// Without Magelight (or with bMagelight=0 in Hearthframe.ini, or Magelight's CPU renderer, which can't show
// pictures) the classic ImGui windows open, as before.

struct ID3D11ShaderResourceView;

namespace Web
{
	void Startup(bool a_enabled);  // kDataLoaded: finds Magelight, makes the pages' views (hidden until opened)
	bool HasHost();                // any thread: Magelight is there and the gallery page loaded
	bool Usable();                 // any thread: HasHost, and Magelight draws on the GPU (it can show the pictures)
	bool IsOpen();                 // any thread: holds UI mode, or asked for it
	bool Pending();                // any thread: asked for UI mode, not entered yet
	bool Open();                   // any thread: ask for UI mode (false: refused now)
	void Retry();                  // the gallery key again while Pending(): ask again
	void Close();                  // any thread

	// The gallery page: window.<a_fn>(a_json). Any thread; dropped while the page isn't there.
	void Call(const char* a_fn, const std::string& a_json);

	// Main thread (Gallery::OnPresent), once a frame: what happened since the last call.
	struct Events
	{
		bool entered = false;  // UI mode came (the page is on screen)
		bool exited = false;   // UI mode went (Esc, a load, Close...)
		bool ready = false;    // the page (re)loaded: send it everything again
	};
	Events                   TakeEvents();
	std::vector<std::string> TakeMessages();  // what the page sent (JSON objects), oldest first
	void                     Tick();          // main thread: frees pictures the page has let go of; drops a stuck ask

	// Pictures on the game's device for the page (thumbnails, the viewer, frame previews). 0 / "" when Magelight
	// can't take them. Release: the page must have let go of the URL; the texture is unregistered and released a
	// moment later (Magelight may still be drawing a frame that shows it).
	std::uint32_t RegisterImage(ID3D11ShaderResourceView* a_srv, unsigned a_w, unsigned a_h);
	std::string   ImageUrl(std::uint32_t a_id);
	void          ReleaseImage(std::uint32_t a_id, ID3D11ShaderResourceView* a_srv);

	// The bar at the bottom while hanging a picture: its own click-through page. False: no page (the classic bar).
	bool HudUsable();
	void Hud(const std::string& a_json);  // shows it with these values (sent only when they change)
	void HideHud();
}
