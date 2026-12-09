/* Hearthframe - the hanging bar (Magelight UI page). GPL-3.0, see LICENSE.txt.
   window.hfHud(json): {frame, shape, size (%), dist ("+0.25"), resize (0 wheel + arrows, 1 arrows, 2 wheel), scale (%), font (px), t: words} */
(function () {
	"use strict";
	const ML = window.magelight || null;
	const $ = (id) => document.getElementById(id);
	const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
	const ZOOM = !!(window.CSS && CSS.supports && CSS.supports("zoom", "2"));
	const ARROWS = { Up: "↑", Down: "↓", Left: "←", Right: "→" };
	let D = null;

	function fit() {
		const ui = Math.max(0.6, Math.min(2, ((D && D.scale) || 100) / 100));
		const k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) * ui || 1;
		const W = window.innerWidth / k, H = window.innerHeight / k, st = $("stage");
		st.style.width = W + "px";
		st.style.height = H + "px";
		if (ZOOM) st.style.zoom = k;
		else { st.style.transform = "scale(" + k + ")"; st.style.transformOrigin = "0 0"; }
		const bar = $("bar");
		bar.style.left = (W - bar.offsetWidth) / 2 + "px";
		bar.style.top = H - bar.offsetHeight - 60 + "px";
	}
	window.addEventListener("resize", fit);

	function render() {
		const bar = $("bar");
		if (!D) { bar.classList.add("hidden"); return; }
		const T = D.t || {};
		const cap = (k) => (ARROWS[k] ? '<span class="key arrow">' + ARROWS[k] + "</span>" : '<span class="key">' + esc(T[k] || k) + "</span>");
		const caps = (spec) => spec.split("/").map((alt) => alt.split("+").map(cap).join("+")).join("/");
		const keys = D.resize === 1 ? ["LMB", "Left/Right", "Shift+Left/Right", "Up/Down", "RMB/Esc"]
			: D.resize === 2 ? ["LMB", "Wheel", "Shift+Wheel", "Up/Down", "RMB/Esc"]
			: ["LMB", "Wheel/Left/Right", "Shift+Wheel", "Up/Down", "RMB/Esc"];
		const words = [T.hintHang, T.hintSize, T.hintFrame, T.hintDistance, T.hintCancel];
		let h = '<div class="row"><div class="what"><div class="lbl">' + esc(T.hanging) + '</div><div class="val">' + esc(D.frame) + "<span>" + esc(D.shape) + "</span></div></div>";
		h += '<div class="num"><div class="lbl">' + esc(T.size) + '</div><div class="val">' + esc(D.size) + '%</div></div><div class="sep"></div>';
		h += '<div class="num"><div class="lbl">' + esc(T.distance) + '</div><div class="val">' + esc(D.dist) + "</div></div></div>";
		h += '<div class="keys">' + keys.map((k, i) => '<span class="k">' + caps(k) + "<span>" + esc(words[i] || "") + "</span></span>").join("") + "</div>";
		bar.innerHTML = h;
		bar.classList.remove("hidden");
		fit();
	}

	window.hfHud = function (json) {
		try { D = typeof json === "string" ? JSON.parse(json) : json; } catch (e) { return; }
		document.documentElement.style.fontSize = Math.max(12, Math.min(32, (D && D.font) || 18)) + "px";  // (fFontSize)
		render();
	};
	if (ML && ML.on) ML.on("hfHud", window.hfHud);
	fit();
})();
