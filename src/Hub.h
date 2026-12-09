// Hearthframe - an in-game picture gallery and wall frames for Skyrim Special Edition
// Copyright (C) 2026 evodube. GPL-3.0 (LICENSE.txt).

#pragma once

namespace Hub
{
	// SKSE kPostLoad: if Hearthhub is installed, the gallery joins its launcher (one key for all of evodube's menus).
	// While it's in the launcher, the gallery key is switched off (in memory only). Without Hearthhub nothing changes.
	void Register();
}
