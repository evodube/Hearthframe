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

// Hearthhub (evodube/hearthhub): one key opens a launcher listing the mods that joined; picking Hearthframe opens the
// gallery. The gallery key is off while Hearthframe is in the launcher, and back when the player takes it out.

#include "Hub.h"

#include "Gallery.h"

#include "HearthhubAPI.h"

namespace Hub
{
	namespace
	{
		std::string g_keyName;
	}

	void Register()
	{
		const auto* hub = HearthhubAPI::Get();
		if (!hub) {
			spdlog::info("Hearthhub not installed - the gallery key works on its own");
			return;
		}
		g_keyName = Gallery::ToggleKeyName();
		HearthhubAPI::EntryV1 e{};
		e.id = "Hearthframe.Gallery";  // never change: Hearthhub keeps the player's choice by it
		e.modName = "Hearthframe";
		e.label = "Gallery";
		e.description = "Your pictures (looking at a hung one: its menu)";
		e.nativeKey = g_keyName.c_str();
		e.accent = 0x8FB3D9;
		e.Open = [](void*) { return Gallery::LauncherOpen(true); };  // as the key: a hung picture looked at opens its menu
		e.Close = [](void*) { Gallery::LauncherClose(); };
		e.IsOpen = [](void*) { return Gallery::IsOpen(); };
		e.SetNativeKeyEnabled = [](void*, bool a_on) { Gallery::SetNativeKeyEnabled(a_on, Gallery::Launcher::Hearthhub); };
		if (hub->RegisterEntry(&e)) {
			spdlog::info("Hearthhub: the gallery joined the launcher (key {} {})", g_keyName, hub->IsManaged(e.id) ? "handed to it" : "kept");
		} else {
			spdlog::warn("Hearthhub: joining failed - the gallery key works on its own");
		}
	}
}
