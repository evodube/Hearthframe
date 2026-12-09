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

// Translations. Every text the player sees has a key; the English text is built into the DLL
// (src/Strings.inc), and Data\SKSE\Plugins\Hearthframe\Lang\<language>.json can replace any of it.
// <language> is the game's own sLanguage (Skyrim.ini) unless Hearthframe.ini sets sLanguage.
// Lines a translation leaves out stay English, so old or half-done translations keep working.
//
// Placeholders are named: "No {shape} pictures in this folder." - a translation can move them
// around or leave them out. Translated text is never used as a printf format.

#include <imgui.h>

#include <initializer_list>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace Lang
{
	// Hearthframe.ini sLanguage (empty = the game's own language). Call before the first T().
	void SetOverride(const std::string& a_language);

	// Reads the language file. Only the first call does anything, and T()/F() call it themselves -
	// late on purpose: the game's sLanguage is only known once the game has read its INI files.
	void Load();

	// The text for a key, translated if the language file has it. The pointer stays valid for the
	// whole session. An unknown key comes back as the key itself (and is logged once).
	const char* T(std::string_view a_key);

	// The text for a key with {name} placeholders filled in.
	using Arg = std::pair<std::string_view, std::string>;
	std::string F(std::string_view a_key, std::initializer_list<Arg> a_args);

	// "1 picture" / "3 pictures": uses a_key + ".one" when a_n == 1, otherwise a_key + ".other",
	// with {n} filled in (plus any other placeholders).
	std::string Plural(std::string_view a_key, long long a_n, std::initializer_list<Arg> a_args = {});

	// Like T(), but nullptr when there is no such key (for optional lines such as key caps).
	const char* Find(std::string_view a_key);

	// A shape's display name: "Landscape" -> the "shape.Landscape" line.
	const char* ShapeName(const char* a_english);

	// A frame's display name, e.g. "Rustic Dark Oak" -> the "frame.RusticDarkOak" line if translated.
	const char* FrameName(const char* a_english);

	// Every line as the player reads it (the translation where there is one), for the Magelight pages.
	std::vector<std::pair<std::string_view, const char*>> All();

	// The language in use ("english", "french", ...), and the font the language file asks for
	// (full path, empty if none) - merged into every font so its letters show up.
	const std::string& Language();
	const std::string& ExtraFont();

	// Every letter the fonts must carry: Latin, Greek, Cyrillic, punctuation, plus every character
	// the language file uses (so Chinese, Japanese or Korean only adds the glyphs it needs).
	// a_small: also adds the wider ranges (only worth it for the text-sized fonts).
	const ImWchar* GlyphRanges(bool a_small);
}

using Lang::T;
