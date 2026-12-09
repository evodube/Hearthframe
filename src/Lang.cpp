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

#include "Lang.h"

#include <nlohmann/json.hpp>

namespace fs = std::filesystem;

namespace Lang
{
	namespace
	{
		struct Builtin
		{
			const char* key;
			const char* text;
		};

		// The English text, built in. tools/make_lang.py writes Lang/english.json from this list.
		constexpr Builtin kBuiltin[] = {
#define X(k, v) { k, v },
#include "Strings.inc"
#undef X
		};

		std::once_flag                                                       g_once;
		std::string                                                          g_override;
		std::string                                                          g_language = "english";
		std::string                                                          g_font;
		std::unordered_map<std::string_view, const char*>                    g_english;   // key -> built-in text
		std::unordered_map<std::string, std::string, std::hash<std::string>> g_tr;        // key -> translation
		std::unordered_map<std::string, std::string>                         g_unknown;   // keys asked for that don't exist
		std::mutex                                                           g_unknownMtx;
		ImVector<ImWchar>                                                    g_rangesSmall;
		ImVector<ImWchar>                                                    g_rangesLarge;

		std::string Lower(std::string a_s)
		{
			for (auto& c : a_s) {
				c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
			}
			return a_s;
		}

		std::string Utf8(const fs::path& a_p)
		{
			const auto u = a_p.u8string();
			return { reinterpret_cast<const char*>(u.data()), u.size() };
		}

		fs::path LangDir()
		{
			std::error_code ec;
			return fs::absolute(fs::path(L"Data\\SKSE\\Plugins\\Hearthframe\\Lang"), ec);
		}

		// The game's language: sLanguage from Skyrim.ini (ENGLISH, FRENCH, RUSSIAN, CHINESE, ...).
		std::string GameLanguage()
		{
			if (auto* ini = RE::INISettingCollection::GetSingleton()) {
				if (auto* s = ini->GetSetting("sLanguage:General")) {
					if (const char* v = s->GetString(); v && *v) {
						return Lower(v);
					}
				}
			}
			return "english";
		}

		// Reads a text file as UTF-8. Notepad's "Unicode" (UTF-16) and a UTF-8 BOM are both fine.
		bool ReadUtf8(const fs::path& a_path, std::string& a_out)
		{
			std::ifstream in(a_path, std::ios::binary);
			if (!in) {
				return false;
			}
			std::string raw((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
			if (raw.size() >= 2 && static_cast<unsigned char>(raw[0]) == 0xFF && static_cast<unsigned char>(raw[1]) == 0xFE) {
				const auto* w = reinterpret_cast<const wchar_t*>(raw.data() + 2);
				const int   wn = static_cast<int>((raw.size() - 2) / 2);
				const int   n = ::WideCharToMultiByte(CP_UTF8, 0, w, wn, nullptr, 0, nullptr, nullptr);
				a_out.assign(static_cast<std::size_t>((std::max)(n, 0)), '\0');
				if (n > 0) {
					::WideCharToMultiByte(CP_UTF8, 0, w, wn, a_out.data(), n, nullptr, nullptr);
				}
				return true;
			}
			if (raw.size() >= 3 && raw.compare(0, 3, "\xEF\xBB\xBF") == 0) {
				raw.erase(0, 3);
			}
			a_out = std::move(raw);
			return true;
		}

		// "{name}" placeholders in a text, for checking a translation against the English line.
		std::vector<std::string> Placeholders(std::string_view a_text)
		{
			std::vector<std::string> out;
			for (std::size_t at = 0; (at = a_text.find('{', at)) != std::string_view::npos; ++at) {
				const auto end = a_text.find('}', at);
				if (end == std::string_view::npos) {
					break;
				}
				out.emplace_back(a_text.substr(at, end - at + 1));
			}
			return out;
		}

		void LoadFile(const fs::path& a_path)
		{
			std::string text;
			if (!ReadUtf8(a_path, text)) {
				spdlog::warn("Lang: can't open {}", Utf8(a_path));
				return;
			}
			nlohmann::json j;
			try {
				j = nlohmann::json::parse(text, nullptr, true, true);  // comments (// and /* */) are allowed
			} catch (const nlohmann::json::parse_error& e) {
				spdlog::error("Lang: {} is not valid JSON - using English. {}", Utf8(a_path.filename()), e.what());
				return;
			}
			if (!j.is_object()) {
				spdlog::error("Lang: {} must be one {{ ... }} object - using English", Utf8(a_path.filename()));
				return;
			}
			int used = 0, unknown = 0, broken = 0;
			for (auto& [key, value] : j.items()) {
				if (!key.empty() && key[0] == '_') {  // _language, _author, _font, _note...
					if (key == "_font" && value.is_string()) {
						const auto name = value.get<std::string>();
						std::error_code ec;
						for (const auto& dir : { LangDir(), LangDir().parent_path() / L"Fonts" }) {
							const auto p = dir / fs::path(std::u8string(reinterpret_cast<const char8_t*>(name.data()), name.size()));
							if (!name.empty() && fs::exists(p, ec)) {
								g_font = Utf8(p);
								break;
							}
						}
						if (g_font.empty()) {
							spdlog::warn("Lang: font {} not found next to the language file or in Fonts\\", name);
						}
					} else if (value.is_string()) {
						spdlog::info("Lang: {} = {}", key, value.get<std::string>());
					}
					continue;
				}
				if (!value.is_string()) {
					spdlog::warn("Lang: \"{}\" must be text in quotes - skipped", key);
					++broken;
					continue;
				}
				if (!g_english.contains(key)) {
					spdlog::warn("Lang: unknown key \"{}\" (renamed or removed in this version?) - skipped", key);
					++unknown;
					continue;
				}
				auto s = value.get<std::string>();
				if (s.empty()) {
					continue;  // empty = not translated yet
				}
				const auto english = Placeholders(g_english[key]);
				for (const auto& ph : Placeholders(s)) {
					if (std::find(english.begin(), english.end(), ph) == english.end()) {
						std::string have;
						for (const auto& e : english) {
							have += (have.empty() ? "" : " ") + e;
						}
						spdlog::warn("Lang: \"{}\" has {} - not one the game fills in here (this line has: {})", key, ph, have.empty() ? "none" : have);
					}
				}
				g_tr[key] = std::move(s);
				++used;
			}
			const int missing = static_cast<int>(std::size(kBuiltin)) - used;
			spdlog::info("Lang: {} - {} of {} lines translated{}{}{}", Utf8(a_path.filename()), used, std::size(kBuiltin),
				missing > 0 ? fmt::format(", {} left in English", missing) : std::string(),
				unknown ? fmt::format(", {} unknown", unknown) : std::string(), broken ? fmt::format(", {} broken", broken) : std::string());
			if (missing > 0) {
				std::string list;
				for (const auto& b : kBuiltin) {
					if (!g_tr.contains(b.key)) {
						list += (list.empty() ? "" : ", ") + std::string(b.key);
					}
				}
				spdlog::info("Lang: still English: {}", list);
			}
		}

		void BuildRanges()
		{
			static const ImWchar kBase[] = {
				0x0020, 0x00FF,  // Basic Latin + Latin-1 (all Western European languages)
				0x2000, 0x206F,  // punctuation: dashes, quotes, ellipsis, bullet
				0x20AC, 0x20AC,  // euro sign
				0x2190, 0x2193,  // arrows
				0,
			};
			static const ImWchar kWide[] = {
				0x0100, 0x017F,  // Latin Extended-A: Polish, Czech, Turkish, Hungarian, Baltic...
				0x0218, 0x021B,  // Romanian s/t with comma
				0x0370, 0x03FF,  // Greek
				0x0400, 0x04FF,  // Cyrillic: Russian, Ukrainian, Bulgarian, Serbian...
				0,  // (anything rarer comes in through the translation's own letters below)
			};
			for (int pass = 0; pass < 2; ++pass) {
				ImFontGlyphRangesBuilder b;
				b.AddRanges(kBase);
				if (pass == 0) {
					b.AddRanges(kWide);  // text-sized fonts: also picture names in any of these alphabets
				}
				for (const auto& [k, v] : g_tr) {
					b.AddText(v.c_str());  // Chinese/Japanese/Korean: just the characters the translation uses
				}
				b.BuildRanges(pass == 0 ? &g_rangesSmall : &g_rangesLarge);
			}
		}

		std::string Fill(std::string a_text, std::initializer_list<Arg> a_args)
		{
			for (const auto& [name, value] : a_args) {
				const std::string tag = "{" + std::string(name) + "}";
				for (std::size_t at = 0; (at = a_text.find(tag, at)) != std::string::npos;) {
					a_text.replace(at, tag.size(), value);
					at += value.size();
				}
			}
			return a_text;
		}

		std::string FrameKey(std::string_view a_english)
		{
			std::string key = "frame.";
			bool        up = true;
			for (const char c : a_english) {
				if (std::isalnum(static_cast<unsigned char>(c))) {
					key += up ? static_cast<char>(std::toupper(static_cast<unsigned char>(c))) : c;
					up = false;
				} else {
					up = true;
				}
			}
			return key;
		}
	}

	void SetOverride(const std::string& a_language)
	{
		g_override = Lower(a_language);
	}

	void Load()
	{
		std::call_once(g_once, [] {
			for (const auto& b : kBuiltin) {
				g_english.emplace(b.key, b.text);
			}
			const bool forced = !g_override.empty();
			g_language = forced ? g_override : GameLanguage();
			const auto file = LangDir() / fs::path(g_language + ".json");
			std::error_code ec;
			if (g_language == "english" && !forced) {
				spdlog::info("Lang: english (built in)");
			} else if (fs::exists(file, ec)) {
				LoadFile(file);
			} else {
				spdlog::info("Lang: no {} in {} - using English", Utf8(file.filename()), Utf8(LangDir()));
			}
			BuildRanges();
		});
	}

	const char* T(std::string_view a_key)
	{
		Load();
		if (const auto it = g_tr.find(std::string(a_key)); it != g_tr.end()) {
			return it->second.c_str();
		}
		if (const auto it = g_english.find(a_key); it != g_english.end()) {
			return it->second;
		}
		std::lock_guard lk(g_unknownMtx);
		auto [it, added] = g_unknown.try_emplace(std::string(a_key), std::string(a_key));
		if (added) {
			spdlog::error("Lang: no text for key \"{}\" (bug - please report)", a_key);
		}
		return it->second.c_str();
	}

	std::string F(std::string_view a_key, std::initializer_list<Arg> a_args)
	{
		return Fill(T(a_key), a_args);
	}

	std::string Plural(std::string_view a_key, long long a_n, std::initializer_list<Arg> a_args)
	{
		const std::string key = std::string(a_key) + (a_n == 1 ? ".one" : ".other");
		return Fill(Fill(T(key), { { "n", std::to_string(a_n) } }), a_args);
	}

	const char* Find(std::string_view a_key)
	{
		Load();
		if (const auto it = g_tr.find(std::string(a_key)); it != g_tr.end()) {
			return it->second.c_str();
		}
		const auto it = g_english.find(a_key);
		return it != g_english.end() ? it->second : nullptr;
	}

	const char* ShapeName(const char* a_english)
	{
		if (!a_english) {
			return "";
		}
		const char* t = Find(std::string("shape.") + a_english);
		return t ? t : a_english;
	}

	const char* FrameName(const char* a_english)
	{
		if (!a_english) {
			return "";
		}
		const char* t = Find(FrameKey(a_english));  // frame.* lines are in Strings.inc (tools/make_lang.py keeps them in step)
		return t ? t : a_english;
	}

	std::vector<std::pair<std::string_view, const char*>> All()
	{
		Load();
		std::vector<std::pair<std::string_view, const char*>> out;
		out.reserve(std::size(kBuiltin));
		for (const auto& b : kBuiltin) {
			const auto it = g_tr.find(b.key);
			out.emplace_back(b.key, it != g_tr.end() ? it->second.c_str() : b.text);
		}
		return out;
	}

	const std::string& Language()
	{
		Load();
		return g_language;
	}

	const std::string& ExtraFont()
	{
		Load();
		return g_font;
	}

	const ImWchar* GlyphRanges(bool a_small)
	{
		Load();
		return a_small ? g_rangesSmall.Data : g_rangesLarge.Data;
	}
}
