/* Hearthframe - the gallery (Magelight UI page). GPL-3.0, see LICENSE.txt.
   Hearthframe.dll (src/Gallery.cpp) calls, through magelight.on:
     hfLang(json)      every line as the player reads it, by key (src/Strings.inc)
     hfFrames(json)    the frame shapes and frames: names, canvas shape, texture size, each preview's cut-out
     hfOpen(json)      {open, screen: "gallery" | "frame", replace}: shown, which window, choosing a picture for a frame
     hfState(json)     the gallery's settings and counts
     hfList(json)      {gen, scanning, items: [[i, name, w, h, folder, unreadable, why, thumbnail url], ...]}
     hfItems(json)     {gen, items: [...]}: cards that changed (a thumbnail came or went, the size was read, renamed)
     hfFull(json)      {gen, i, url, w, h, failed}: the viewer's picture
     hfPreviews(json)  {shape: {style: url}}: frame preview pictures asked for
     hfPlaced(json)    {loading, list}: the Placed Pictures window
     hfFrame(json)     the frame menu's frame
     hfSettings(json)  the Settings window's values;  hfKey(json) a key picked there;  hfRename(json) how a rename went
   and the page answers with magelight.send("hf", {k: what, ...}) (Gallery.cpp HandleWebMessage). */
(function () {
	"use strict";

	// ------------------------------------------------------------ host
	const ML = window.magelight || null;
	const IN_GAME = !!window.__MAGELIGHT__;
	let L = {};
	const t = (k) => (L[k] != null ? L[k] : k);
	const f = (k, o) => t(k).replace(/\{([a-z_]+)\}/g, (m, n) => (o && o[n] != null ? o[n] : m));
	const plural = (k, n, o) => f(k + (n === 1 ? ".one" : ".other"), Object.assign({ n: n }, o || {}));
	function send(o) {
		const s = JSON.stringify(o);
		if (ML) ML.send("hf", s);
		else if (window.hfMock) window.hfMock(o);
	}
	const sound = (n) => { if (ML && ML.sound) ML.sound(n); };
	let escHeld = false;
	function escCapture(on) {
		if (on === escHeld) return;
		escHeld = on;
		if (ML) ML.send("__escapecapture", on ? "1" : "0");
	}

	// ------------------------------------------------------------ state
	const S = {
		st: { thumbSize: 200, uiScale: 100, fontSize: 18, folderTab: 0, onWalls: 0, folder: "", notice: "", replace: false, hangStyle: 7, key: 0x42, keyOn: true },
		shapes: [], gen: -1, scanning: true, items: [], full: null, previews: {}, placed: { loading: false, list: [] }, frame: null,
	};
	const U = {
		open: !IN_GAME, screen: "gallery", search: "", viewing: -1, dlg: null, ctx: null, strip: false,
	};
	let vis = [];                    // the items shown: search and folder tab applied
	let counts = [0, 0, 0, 0];

	// ------------------------------------------------------------ helpers
	const $ = (id) => document.getElementById(id);
	const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
	const cssUrl = (u) => "url('" + String(u).replace(/'/g, "%27") + "')";
	const TIMES = "×", DOT = "·";
	const stem = (n) => { const d = n.lastIndexOf("."); return d > 0 ? n.slice(0, d) : n; };
	const extOf = (n) => { const d = n.lastIndexOf("."); return d > 0 ? n.slice(d) : ""; };
	const ICON = {
		x: '<path d="M6 6l12 12M18 6L6 18"/>',
		lens: '<circle cx="10" cy="10" r="6.5"/><path d="M15 15l5 5"/>',
		pin: '<path d="M12 22s7-7.6 7-13a7 7 0 0 0-14 0c0 5.4 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>',
		folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
		left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
		refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5M4 13a8 8 0 0 0 14.6 4.5"/><path d="M5 3v4h4M19 21v-4h-4"/>',
		gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
	};
	const ico = (n, cls) => '<svg viewBox="0 0 24 24"' + (cls ? ' class="' + cls + '"' : "") + ">" + (ICON[n] || "") + "</svg>";
	const CORNER = '<svg viewBox="0 0 30 30"><path d="M2 28 V5 Q2 2 5 2 H28" fill="none" stroke="#9a7250" stroke-width="1.4"/><path d="M7 22 V9 Q7 7 9 7 H22" fill="none" stroke="#4a1810" stroke-width="2"/><circle cx="6.5" cy="6.5" r="2" fill="#a3241a"/></svg>';
	const corners = () => ["tl", "tr", "bl", "br"].map((c) => '<div class="corner ' + c + '">' + CORNER + "</div>").join("");
	const closeBtn = (act, cls) => '<button class="close' + (cls ? " " + cls : "") + '" data-act="' + act + '" data-ml-sound="cancel" title="' + esc(t("gallery.hint_close")) + '">' + ico("x") + "</button>";
	// a key cap ("LMB", "Ctrl"...): its word from the key.* lines; arrows drawn as arrows
	const ARROWS = { Up: "↑", Down: "↓", Left: "←", Right: "→" };
	const cap = (k) => (ARROWS[k] ? '<span class="key arrow">' + ARROWS[k] + "</span>" : '<span class="key">' + esc(L["key." + k] || k) + "</span>");
	// "Shift+Wheel/Left/Right" -> caps joined by + and /
	const caps = (spec) => spec.split("/").map((alt) => alt.split("+").map(cap).join("+")).join("/");

	// ------------------------------------------------------------ fit to the screen
	const ZOOM = !!(window.CSS && CSS.supports && CSS.supports("zoom", "2"));
	let K = 1, W = 1920, H = 1080;
	function fit() {
		const ui = Math.max(0.6, Math.min(2, (S.st.uiScale || 100) / 100));
		K = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) * ui;
		if (!(K > 0)) K = 1;
		W = window.innerWidth / K;
		H = window.innerHeight / K;
		const st = $("stage");
		st.style.width = W + "px";
		st.style.height = H + "px";
		if (ZOOM) { st.style.zoom = K; st.style.transform = ""; }
		else { st.style.transform = "scale(" + K + ")"; st.style.transformOrigin = "0 0"; }
		document.documentElement.style.fontSize = Math.max(12, Math.min(32, S.st.fontSize || 18)) + "px";
		const win = $("win"), ww = Math.min(1400, W * 0.98), wh = Math.min(860, H * 0.98);
		Object.assign(win.style, { width: ww + "px", height: wh + "px", left: (W - ww) / 2 + "px", top: (H - wh) / 2 + "px" });
		place();
		renderGrid(true);
	}
	// the frame menu centred, the change-frame strip low
	function place() {
		const fm = $("fmenu");
		fm.style.left = (W - 660) / 2 + "px";
		fm.style.top = Math.max(10, (H - fm.offsetHeight) / 2) + "px";
		const sp = $("strip"), sw = Math.min(1040, W - 40);
		sp.style.width = sw + "px";
		sp.style.left = (W - sw) / 2 + "px";
		sp.style.top = Math.max(10, H - 40 - sp.offsetHeight) + "px";
	}
	window.addEventListener("resize", fit);

	// ------------------------------------------------------------ the list
	function itemOf(a) { return { i: a[0], n: a[1], w: a[2], h: a[3], s: a[4], bad: !!a[5], e: a[6] || "", u: a[7] || "" }; }
	function filter() {
		const q = U.search.trim().toLowerCase();
		const tab = S.st.folderTab | 0;
		counts = [0, 0, 0, 0];
		vis = [];
		for (const it of S.items) {
			if (!it) continue;
			if (q && it.n.toLowerCase().indexOf(q) < 0) continue;
			counts[0]++;
			if (it.s > 0 && it.s < 4) counts[it.s]++;
			if (tab === 0 || tab === it.s) vis.push(it.i);
		}
		if (U.viewing >= 0 && vis.indexOf(U.viewing) < 0) closeViewer();  // (it no longer matches the search)
	}

	// ------------------------------------------------------------ the gallery window
	function renderTop() {
		const replace = S.st.replace;
		let h = '<div class="who"><div class="title">Hearthframe</div><div class="sub">';
		if (replace) h += '<span class="path">' + esc(t("main.choose_new_picture")) + "</span>";
		else h += '<span class="path link" data-act="openFolder" title="' + esc(t("main.open_folder_tip")) + '">' + esc(S.st.folder) + '</span><button class="btn" data-act="openFolder" data-ml-sound="click" title="' + esc(t("main.open_folder_tip")) + '">' + ico("folder") + esc(t("main.open_folder")) + "</button>";
		h += "</div></div>";
		const total = S.items.length, shown = vis.length;
		h += '<div class="stat"><b>' + (U.search ? shown + " / " + total : shown) + "</b><span>" + esc(t("main.stat_pictures")) + "</span></div>";
		h += '<div class="stat btnlike" data-act="placed" data-ml-sound="click" title="' + esc(t("main.stat_on_walls_tip")) + '"><b>' + (S.st.onWalls | 0) + "</b><span>" + esc(t("main.stat_on_walls")) + "</span></div>";
		h += closeBtn("close");
		$("top").innerHTML = h;
	}

	function renderTools() {
		const viewer = U.viewing >= 0 || inSettings();
		$("tools").classList.toggle("hidden", viewer);
		$("tabs").classList.toggle("hidden", viewer);
		if (viewer) return;
		if (!$("search")) {
			let h = '<button class="btn" data-act="refresh" data-ml-sound="click">' + ico("refresh") + esc(t("gallery.refresh")) + "</button>";
			h += '<button class="btn" data-act="settings" data-ml-sound="click">' + ico("gear") + esc(t("gallery.settings")) + "</button>";
			h += '<div class="gap"></div><div class="search">' + ico("lens", "lens") + '<input id="search" class="input" type="text" spellcheck="false" placeholder="' + esc(t("gallery.search_hint")) + '"><button class="clear hidden" id="clearSearch" data-act="clearSearch" title="' + esc(t("gallery.clear_search")) + '">' + ico("x") + "</button></div>";
			h += '<div class="gap"></div><div class="slider"><span class="lbl">' + esc(t("gallery.thumbnails")) + '</span><input type="range" id="thumbRange" min="100" max="320" step="10"><span class="val" id="thumbVal"></span></div>';
			h += '<div class="slider" title="' + esc(t("gallery.interface_tip")) + '"><span class="lbl">' + esc(t("gallery.interface")) + '</span><input type="range" id="uiRange" min="60" max="200" step="5"><span class="val" id="uiVal"></span></div>';
			$("tools").innerHTML = h;
			$("search").addEventListener("input", (e) => { U.search = e.target.value; $("clearSearch").classList.toggle("hidden", !U.search); refreshGrid(); updateEsc(); });
			$("thumbRange").addEventListener("input", (e) => { S.st.thumbSize = +e.target.value; $("thumbVal").textContent = S.st.thumbSize + " px"; renderGrid(true); });
			$("thumbRange").addEventListener("change", (e) => send({ k: "thumbSize", v: +e.target.value }));
			$("uiRange").addEventListener("input", (e) => { $("uiVal").textContent = e.target.value + "%"; });
			$("uiRange").addEventListener("change", (e) => setUiScale(+e.target.value));
		}
		if (document.activeElement !== $("search")) $("search").value = U.search;
		$("clearSearch").classList.toggle("hidden", !U.search);
		$("thumbRange").value = S.st.thumbSize;
		$("thumbVal").textContent = S.st.thumbSize + " px";
		$("uiRange").value = S.st.uiScale;
		$("uiVal").textContent = S.st.uiScale + "%";
	}

	function renderTabs() {
		const names = [t("gallery.tab_all")].concat(S.shapes.map((s) => s.name));
		let h = "";
		names.forEach((n, i) => {
			h += '<button class="tab' + ((S.st.folderTab | 0) === i ? " on" : "") + '" data-act="tab" data-v="' + i + '" data-ml-sound="click">' + esc(n) + '<span class="n">' + counts[i] + "</span></button>";
		});
		$("tabs").innerHTML = h;
	}

	function renderFoot() {
		const k = (spec, label) => '<span class="k">' + caps(spec) + "<span>" + esc(label) + "</span></span>";
		let h;
		if (U.viewing >= 0) h = k("Left/Right", t("viewer.previous") + " / " + t("viewer.next")) + k("Esc", t("viewer.back"));
		else h = k("LMB", t("gallery.hint_open")) + k("RMB", t("gallery.hint_rename")) + k("Ctrl+Wheel", t("gallery.hint_interface")) + k("Esc", t("gallery.hint_close"));
		$("foot").innerHTML = h;
	}

	// ---- the grid: cards on a 1920 x 1080 stage; only those near the view are made
	const cards = new Map();  // item index -> its element
	let geo = null, needKey = "";
	function layout() {
		const grid = $("grid");
		const cell = S.st.thumbSize || 200;
		const fs = Math.max(12, Math.min(32, S.st.fontSize || 18));
		const gap = 24, pad = 22;
		const labelH = Math.ceil(fs * 0.82 * 1.25 + fs * 0.76 * 1.25 + 14);
		const width = Math.max(cell, grid.clientWidth - pad * 2);
		const cols = Math.max(1, Math.floor((width + gap) / (cell + gap)));
		const indent = pad + Math.max(0, (width - (cols * cell + (cols - 1) * gap)) / 2);
		return { cell, gap, labelH, cols, indent, rowH: cell + labelH + gap, pad };
	}
	function cardTip(it) {
		if (it.bad && it.e) return it.n + "\n" + f("gallery.tip_unreadable", { error: it.e });
		return it.n + (it.w > 0 ? "\n" + it.w + " " + TIMES + " " + it.h : "") + "\n" + t("gallery.tip_rename");
	}
	function cardHtml(it, g) {
		let pic;
		if (it.u) pic = '<img src="' + esc(it.u) + '" alt="">';
		else {
			let pw = g.cell, ph = Math.round(g.cell * 0.75);
			if (it.w > 0 && it.h > 0) { const s = Math.min(g.cell / it.w, g.cell / it.h); pw = Math.round(it.w * s); ph = Math.round(it.h * s); }
			pic = '<div class="ph' + (it.bad ? " bad" : "") + '" style="width:' + pw + "px;height:" + ph + 'px">' + esc(it.bad ? t("common.cant_read") : t("common.loading")) + "</div>";
		}
		return '<div class="pic" style="width:' + g.cell + "px;height:" + g.cell + 'px">' + pic + "</div>" +
			'<div class="nm" style="top:' + (g.cell + 8) + 'px">' + esc(it.n) + "</div>" +
			'<div class="dm" style="top:' + (g.cell + 8 + Math.round((S.st.fontSize || 18) * 0.82 * 1.25)) + 'px">' + (it.w > 0 ? it.w + " " + TIMES + " " + it.h : "&nbsp;") + "</div>";
	}
	function stampOf(it, g) { return it.u + "|" + it.n + "|" + it.w + "|" + it.h + "|" + it.bad + "|" + g.cell; }
	let gridQueued = false;
	function renderGrid(relayout) {
		if (!U.open || U.screen !== "gallery" || U.viewing >= 0) return;
		const grid = $("grid"), inner = $("gridInner");
		if (relayout || !geo) geo = layout();
		const g = geo, n = vis.length, rows = Math.ceil(n / g.cols);
		inner.style.height = (rows ? rows * g.rowH + g.pad : 0) + "px";
		const top = Math.max(0, grid.scrollTop - inner.offsetTop), h = grid.clientHeight;
		const r0 = Math.max(0, Math.floor(top / g.rowH) - 1), r1 = Math.min(rows, Math.ceil((top + h) / g.rowH) + 1);
		const keep = new Set();
		for (let k = r0 * g.cols; k < Math.min(n, r1 * g.cols); k++) {
			const i = vis[k], it = S.items[i];
			if (!it) continue;
			keep.add(i);
			let el = cards.get(i);
			if (!el) { el = document.createElement("div"); el.className = "card"; el.dataset.i = i; inner.appendChild(el); cards.set(i, el); }
			const row = Math.floor(k / g.cols), col = k % g.cols;
			const x = g.indent + col * (g.cell + g.gap), y = g.pad + row * g.rowH;
			if (el._x !== x || el._y !== y) { el.style.left = x + "px"; el.style.top = y + "px"; el._x = x; el._y = y; }
			el.style.width = g.cell + "px";
			el.style.height = g.cell + g.labelH + "px";
			const st = stampOf(it, g);
			if (el._st !== st) { el.innerHTML = cardHtml(it, g); el._st = st; el.title = cardTip(it); }
		}
		for (const [i, el] of cards) if (!keep.has(i)) { el.remove(); cards.delete(i); }
		// the thumbnails wanted: what's in view, and a screen's worth above and below
		const rows2 = Math.ceil(h / g.rowH);
		const n0 = Math.max(0, (Math.floor(top / g.rowH) - rows2) * g.cols), n1 = Math.min(n, (Math.ceil((top + h) / g.rowH) + rows2) * g.cols);
		const firstView = Math.floor(top / g.rowH) * g.cols, lastView = Math.min(n, Math.ceil((top + h) / g.rowH) * g.cols);
		const need = [];
		for (let k = firstView; k < lastView; k++) need.push(vis[k]);  // in view first
		for (let k = n0; k < n1; k++) if (k < firstView || k >= lastView) need.push(vis[k]);
		const key = S.gen + ":" + need.join(",");
		if (key !== needKey) { needKey = key; send({ k: "need", gen: S.gen, v: need }); }
	}
	function queueGrid() {
		if (gridQueued) return;
		gridQueued = true;
		requestAnimationFrame(() => { gridQueued = false; renderGrid(false); });
	}
	function clearCards() { for (const el of cards.values()) el.remove(); cards.clear(); needKey = ""; }
	function renderNote() {
		let h = "";
		if (S.st.notice) h += '<div class="notice">' + esc(S.st.notice) + "</div>";
		const tab = S.st.folderTab | 0;
		if (!vis.length) {
			let title, text;
			if (S.scanning && !S.items.length) { title = t("gallery.loading.title"); text = f("gallery.loading.text", { folder: S.st.folder }); }
			else if (U.search && S.items.length) { title = t("gallery.no_matches.title"); text = f("gallery.no_matches.text", { search: U.search }); }
			else if (tab > 0 && S.items.length) { title = t("gallery.empty_tab.title"); text = f("gallery.empty_tab.text", { shape: (S.shapes[tab - 1] || {}).name || "" }); }
			else { title = t("gallery.no_pictures.title"); text = t("gallery.no_pictures.text") + "\n" + S.st.folder; }
			h += '<div class="empty"><div class="head">' + esc(title) + '</div><div class="hint">' + esc(text) + "</div></div>";
		}
		$("gridNote").innerHTML = h;
	}
	function refreshGrid() {
		filter();
		renderNote();
		renderTop();
		renderTabs();
		renderGrid(true);
	}

	// ---- the viewer
	function viewerPos() { return vis.indexOf(U.viewing); }
	function openViewer(i) {
		if (!S.items[i]) return;
		U.viewing = i;
		U.ctx = null;
		renderCtx();
		send({ k: "view", i: i, gen: S.gen });
		renderWindow();
	}
	function closeViewer() {
		if (U.viewing < 0) return;
		U.viewing = -1;
		S.full = null;
		send({ k: "back" });
		renderWindow();
	}
	function stepViewer(d) {
		const n = vis.length;
		if (!n) return;
		const p = viewerPos();
		sound("prevnext");
		openViewer(vis[((p < 0 ? 0 : p + d) % n + n) % n]);
	}
	function renderViewer() {
		const v = $("viewer"), on = U.viewing >= 0 && S.items[U.viewing];
		v.classList.toggle("hidden", !on);
		$("grid").classList.toggle("hidden", !!on || inSettings());
		v.classList.toggle("hidden", !on || inSettings());
		if (!on) { v.innerHTML = ""; return; }
		const it = S.items[U.viewing];
		const full = S.full && S.full.i === U.viewing && S.full.gen === S.gen ? S.full : null;
		const url = full && full.url ? full.url : it.u;
		const primary = S.st.replace
			? '<button class="btn main big" data-act="useForFrame" data-ml-sound="ok">' + esc(t("viewer.use_for_frame")) + "</button>"
			: '<button class="btn main big" data-act="hangDialog" data-ml-sound="ok">' + esc(t("viewer.hang_on_wall")) + "</button>";
		let h = '<div class="vbar"><button class="btn big" data-act="back" data-ml-sound="cancel">' + ico("back") + esc(t("viewer.back")) + "</button>";
		h += '<button class="btn big" data-act="prev">' + ico("left") + esc(t("viewer.previous")) + "</button>";
		h += '<button class="btn big" data-act="next">' + esc(t("viewer.next")) + ico("right") + "</button>";
		h += '<button class="btn big" data-act="rename" data-i="' + it.i + '" data-ml-sound="click">' + esc(t("viewer.rename")) + '</button><div class="fill"></div>' + primary + "</div>";
		h += '<div class="vinfo"><div class="nm">' + esc(it.n) + '</div><div class="sub">' + (it.w > 0 ? it.w + " " + TIMES + " " + it.h + "   " + DOT + "   " : "") + esc(f("viewer.position", { n: viewerPos() + 1, total: vis.length })) + "</div></div>";
		h += '<div class="stagebox">' + (url ? '<img src="' + esc(url) + '" alt="">' : '<div class="msg">' + esc(full && full.failed ? t("viewer.unreadable") : t("common.loading")) + "</div>") + "</div>";
		v.innerHTML = h;
	}

	function renderWindow() {
		renderTop();
		renderTools();
		renderTabs();
		renderNote();
		renderViewer();
		renderFoot();
		$("foot").classList.toggle("hidden", inSettings());
		if (U.viewing < 0 && !inSettings()) renderGrid(true);
		updateEsc();
	}

	// ------------------------------------------------------------ frame previews (a picture in a frame)
	function wantPreviews(shape) {
		if (S.previews[shape] && S.previews[shape]._asked) return;
		S.previews[shape] = S.previews[shape] || {};
		S.previews[shape]._asked = true;
		send({ k: "previews", shape: shape });
	}
	// a frame preview at boxW x boxH with the picture (url) filling its cut-out
	function framed(shape, style, picUrl, boxW, boxH) {
		const sh = S.shapes[shape], st = sh && sh.styles[style];
		const pv = st && st.pv, fr = (S.previews[shape] || {})[style];
		if (!pv) {  // no preview installed: the picture cropped to the frame's canvas
			const a = sh ? sh.aspect : 1.5;
			let w = boxW, h = boxW / a;
			if (h > boxH) { h = boxH; w = h * a; }
			return '<div class="framed none" style="width:' + boxW + "px;height:" + boxH + 'px"><div class="hole" style="left:' + (boxW - w) / 2 + "px;top:" + (boxH - h) / 2 + "px;width:" + w + "px;height:" + h + "px;" + (picUrl ? "background-image:" + cssUrl(picUrl) : "") + '"></div></div>';
		}
		const s = Math.min(boxW / pv[0], boxH / pv[1]), fw = pv[0] * s, fh = pv[1] * s, ox = (boxW - fw) / 2, oy = (boxH - fh) / 2;
		const hx = ox + pv[2] * s - 1, hy = oy + pv[3] * s - 1, hw = (pv[4] - pv[2]) * s + 2, hh = (pv[5] - pv[3]) * s + 2;
		let h = '<div class="framed" style="width:' + boxW + "px;height:" + boxH + 'px">';
		h += '<div class="hole" style="left:' + hx + "px;top:" + hy + "px;width:" + hw + "px;height:" + hh + "px;" + (picUrl ? "background-image:" + cssUrl(picUrl) : "") + '"></div>';
		h += '<div class="shade" style="left:' + hx + "px;top:" + hy + "px;width:" + hw + "px;height:" + hh + 'px"></div>';
		if (fr) h += '<img class="fr" src="' + esc(fr) + '" style="left:' + ox + "px;top:" + oy + "px;width:" + fw + "px;height:" + fh + 'px" alt="">';
		return h + "</div>";
	}

	// ------------------------------------------------------------ dialogs
	// a dialog page; subName: the line under the title is a name (in capitals, like every name)
	function dialog(cls, title, sub, body, btns, x, subName) {
		return '<div class="page dialog ' + cls + '">' + corners() + (x ? closeBtn(x, "x") : "") + '<div class="dtop"><div class="title">' + esc(title) + "</div>" + (sub ? '<div class="sub' + (subName ? " caps" : "") + '">' + esc(sub) + "</div>" : "") + "</div>" + body + (btns ? '<div class="dbtns">' + btns + "</div>" : "") + "</div>";
	}

	const inSettings = () => !!(U.dlg && U.dlg.kind === "settings");
	function renderDlg() {
		const d = U.dlg, box = $("dlg"), pane = $("setpane"), sett = inSettings();
		// Settings take the gallery window's place (its grid, toolbar and tabs); the other dialogs come up over it
		if (sett !== !pane.classList.contains("hidden")) {
			pane.classList.toggle("hidden", !sett);
			if (!sett) pane.innerHTML = "";
			if (U.screen === "gallery") renderWindow();
		}
		box.classList.toggle("hidden", !d || sett);
		if (!d) { box.innerHTML = ""; updateEsc(); return; }
		const keepScroll = (sel) => { const el = box.querySelector(sel); return el ? el.scrollTop : 0; };
		const restore = (sel, v) => { const el = box.querySelector(sel); if (el) el.scrollTop = v; };
		if (d.kind === "hang") {
			const sc = keepScroll(".tiles");
			box.innerHTML = renderHang(d);
			restore(".tiles", sc);
		} else if (d.kind === "rename") {
			const had = $("renameInput");
			if (!had) {
				box.innerHTML = renderRename(d);
				const inp = $("renameInput");
				inp.value = d.value;
				inp.addEventListener("input", (e) => { d.value = e.target.value; });
				setTimeout(() => { inp.focus(); inp.select(); }, 0);
			} else {
				const m = box.querySelector(".msg");
				m.className = "msg " + (d.error ? "warn" : "hint");
				m.textContent = d.error || t("rename.note");
			}
		} else if (d.kind === "placed") {
			const sc = keepScroll(".list");
			box.innerHTML = renderPlaced(d);
			restore(".list", sc);
		} else if (d.kind === "settings") {
			const r = pane.querySelector(".rows"), sc = r ? r.scrollTop : 0;
			pane.innerHTML = renderSettings(d);
			const r2 = pane.querySelector(".rows");
			if (r2) r2.scrollTop = sc;
			bindSettings(d);
		}
		updateEsc();
	}

	// ---- hang on wall
	function renderHang(d) {
		const it = S.items[d.i];
		if (!it) return "";
		const best = it.s > 0 ? it.s - 1 : 0;
		let chips = '<div class="seg chips">';
		S.shapes.forEach((s, i) => {
			chips += '<button class="' + (d.shape === i ? "on" : "") + '" data-act="hangShape" data-v="' + i + '" data-ml-sound="click">' + esc(s.name) + (i === best ? '<span class="best">' + esc(t("hang.best_fit")) + "</span>" : "") + "</button>";
		});
		chips += "</div>";
		const sh = S.shapes[d.shape] || { styles: [], tex: [0, 0] };
		const n = sh.styles.length;
		d.style = Math.max(0, Math.min(n - 1, d.style));
		let body = '<div class="dbody"><div class="head">' + esc(t("hang.shape")) + "</div>" + chips + '<div class="head">' + esc(t("hang.frame")) + "</div>";
		body += '<div class="pick"><div class="bigpv panel">' + framed(d.shape, d.style, it.u, 348, 330) + '<div class="fname">' + esc((sh.styles[d.style] || {}).name || "") + '</div><div class="idx">' + (d.style + 1) + " / " + n + "</div></div>";
		body += '<div class="tiles">';
		sh.styles.forEach((s, i) => {
			body += '<div class="tile' + (i === d.style ? " on" : "") + '" data-act="hangStyle" data-v="' + i + '" data-ml-sound="focus" title="' + esc(s.name) + '">' + framed(d.shape, i, it.u, 150, 120) + '<div class="tn">' + esc(s.name) + "</div></div>";
		});
		body += "</div></div>";
		body += '<div class="hint note">' + esc(f("hang.cropped", { texture: sh.tex[0] + " " + TIMES + " " + sh.tex[1] })) + "</div></div>";
		const btns = '<button class="btn main big wide" data-act="hang" data-ml-sound="ok">' + esc(t("hang.hang_it")) + '</button><button class="btn big wide" data-act="dlgClose" data-ml-sound="cancel">' + esc(t("common.cancel")) + "</button>";
		return dialog("hang", t("hang.title"), it.n, body, btns, "dlgClose", true);
	}

	// ---- rename
	function renderRename(d) {
		const it = S.items[d.i] || { n: "" };
		const body = '<div class="dbody"><div class="head">' + esc(t("rename.new_name")) + '</div><div class="row"><input id="renameInput" class="input" type="text" spellcheck="false" maxlength="200"><span class="ext">' + esc(d.ext) + "</span></div>" +
			'<div class="msg ' + (d.error ? "warn" : "hint") + '">' + esc(d.error || t("rename.note")) + "</div></div>";
		const btns = '<button class="btn main big wide" data-act="renameGo" data-ml-sound="ok">' + esc(t("rename.rename")) + '</button><button class="btn big wide" data-act="dlgClose" data-ml-sound="cancel">' + esc(t("common.cancel")) + "</button>";
		return dialog("rename", t("rename.title"), it.n, body, btns, "dlgClose", true);
	}

	// ---- placed pictures
	function renderPlaced(d) {
		const P = S.placed, list = P.list || [];
		const strays = list.filter((p) => p.stray).length;
		let body = '<div class="dbody" style="display:flex;flex-direction:column">';
		if (strays) {
			body += '<div class="strays"><div class="hint">' + esc(plural("placed.strays", strays)) + '</div><button class="btn' + (d.confirmStrays ? " main" : " danger") + '" data-act="strays" data-ml-sound="click">' + esc(d.confirmStrays ? t("placed.strays_confirm") : t("placed.strays_remove")) + "</button></div>";
		}
		body += '<div class="panel list">';
		if (P.loading && !list.length) body += '<div class="hint">' + esc(t("placed.looking")) + "</div>";
		else if (!list.length) body += '<div><div class="head">' + esc(t("placed.empty.title")) + '</div><div class="hint">' + esc(t("placed.empty.text")) + "</div></div>";
		list.forEach((p, i) => {
			const a = p.aspect > 0 ? p.aspect : 1;
			let w = 200, h = 200 / a;
			if (h > 200) { h = 200; w = 200 * a; }
			const where = p.place + (p.region && p.region !== p.place ? ", " + p.region : "") + "  " + (p.interior ? t("placed.interior") : t("placed.exterior"));
			const tip = (p.stray ? t("placed.stray_name") : p.name) + "\n" + where + "\n" + f("placed.tip", { frame: p.frame, shape: p.shape, size: p.size + "%" });
			const inner = p.stray ? t("placed.no_picture") : p.url ? "" : p.missing ? t("common.file_not_found") : t("common.loading");
			body += '<div class="pcard" title="' + esc(tip) + '"><div class="pic"><div class="canvas" style="width:' + w + "px;height:" + h + "px;" + (p.url ? "background-image:" + cssUrl(p.url) : "") + '">' + esc(inner) + "</div></div>";
			body += '<div class="pn' + (p.stray ? " stray" : "") + '">' + esc(p.stray ? t("placed.stray_name") : p.name) + "</div>";
			body += '<div class="pw">' + ico("pin") + "<span>" + esc(where) + "</span></div>";
			const conf = d.confirm === i;
			body += '<button class="btn' + (conf ? " main" : " danger") + '" data-act="delPlaced" data-v="' + i + '" data-ml-sound="click">' + esc(conf ? t("placed.delete_confirm") : t("placed.delete")) + "</button></div>";
		});
		body += "</div></div>";
		const pics = list.length - strays;
		const btns = '<div class="fill"></div><button class="btn main big" style="min-width:220px" data-act="dlgClose" data-ml-sound="ok">' + esc(t("common.done")) + "</button>";
		return dialog("placed", t("placed.title"), plural("placed.subtitle", pics), body, btns, "dlgClose");
	}

	// ---- settings
	const UNSAFE = [0x0f, 0x38, 0xb8, 0x1d, 0x9d, 0x2a, 0x36, 0xdb, 0xdc, 0x1c, 0x9c];  // Tab, Alt, Ctrl, Shift, Windows, Enter
	const RESOLUTIONS = [512, 1024, 2048, 4096];
	function settingRow(key, label, help, ctl, dis) {
		return '<div class="setting' + (dis ? " dis" : "") + '" data-hlp="' + key + '"><div class="lab">' + esc(label) + '</div><div class="ctl">' + ctl + "</div></div>";
	}
	const chk = (k, on) => '<button class="check' + (on ? " on" : "") + '" data-act="setChk" data-k="' + k + '" data-ml-sound="click"></button>';
	const rng = (k, v, min, max, step, val) => '<div class="slider"><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"><span class="val" data-val="' + k + '">' + esc(val) + "</span></div>";
	const segs = (k, v, opts) => '<div class="seg">' + opts.map((o) => '<button class="' + (o[0] === v ? "on" : "") + '" data-act="setSeg" data-k="' + k + '" data-v="' + o[0] + '" data-ml-sound="click">' + esc(o[1]) + "</button>").join("") + "</div>";
	const HELP = {
		folder: ["settings.folder", "settings.folder_help"], recursive: ["settings.recursive", "settings.recursive_help"], key: ["settings.key", "settings.key_help"],
		thumbSize: ["settings.thumb_size"], uiScale: ["settings.ui_size", "settings.ui_size_help"], fontSize: ["settings.text_size"],
		defaultStyle: ["settings.default_frame", "settings.default_frame_help"], placeReach: ["settings.reach", "settings.reach_help"], examineReach: ["settings.examine", "settings.examine_help"],
		resizeWith: ["settings.resize_with", "settings.resize_with_help"], resolution: ["settings.resolution", "settings.resolution_help"], cleanUp: ["settings.cleanup", "settings.cleanup_help"],
		notifications: ["settings.note_all", "settings.note_all_help"], showSize: ["settings.note_size", "settings.note_size_help"], showDistance: ["settings.note_distance", "settings.note_distance_help"],
		showFrameName: ["settings.note_frame", "settings.note_frame_help"], showPlacementHelp: ["settings.note_help"], showConfirmations: ["settings.note_confirm", "settings.note_confirm_help"],
		showPlacementWarnings: ["settings.note_warn", "settings.note_warn_help"], showErrors: ["settings.note_errors", "settings.note_errors_help"], placementInfo: ["settings.info_line", "settings.info_line_help"],
	};
	function styleName(shape, i) { const sh = S.shapes[shape]; if (!sh || !sh.styles.length) return "?"; return sh.styles[Math.max(0, Math.min(sh.styles.length - 1, i))].name; }
	function renderSettings(d) {
		const m = d.m;
		const tabs = [t("settings.tab_gallery"), t("settings.tab_frames"), t("settings.tab_notifications")];
		const blurbs = [t("settings.blurb_gallery"), t("settings.blurb_frames"), t("settings.blurb_notifications")];
		let body = '<div class="tabs">' + tabs.map((n, i) => '<button class="tab' + (d.tab === i ? " on" : "") + '" data-act="setTab" data-v="' + i + '" data-ml-sound="click">' + esc(n) + "</button>").join("") + "</div>";
		body += '<div class="split"><div class="panel rows">';
		if (!m) body += '<div class="hint">' + esc(t("common.loading")) + "</div>";
		else if (d.tab === 0) {
			body += '<div class="head">' + esc(t("settings.pictures")) + "</div>";
			body += settingRow("folder", t("settings.folder"), "", '<input class="input" id="setFolder" type="text" spellcheck="false"><button class="btn" data-act="setOpen" data-ml-sound="click" title="' + esc(t("settings.open_tip")) + '">' + esc(t("settings.open")) + "</button>");
			body += settingRow("recursive", t("settings.recursive"), "", chk("recursive", m.recursive));
			body += '<div class="head">' + esc(t("settings.controls")) + "</div>";
			body += settingRow("key", t("settings.key"), "", '<button class="keybtn' + (d.capture ? " wait" : "") + '" data-act="setKey" data-ml-sound="click">' + esc(d.capture ? t("settings.press_key") : m.keyName) + "</button>" + (m.keyWarning ? '<span class="warn">' + esc(m.keyWarning) + "</span>" : ""));
			body += '<div class="head">' + esc(t("settings.look")) + "</div>";
			body += settingRow("thumbSize", t("settings.thumb_size"), "", rng("thumbSize", m.thumbSize, 100, 320, 10, m.thumbSize + " px"));
			body += settingRow("uiScale", t("settings.ui_size"), "", rng("uiScale", m.uiScale, 60, 200, 5, m.uiScale + "%"));
			body += settingRow("fontSize", t("settings.text_size"), "", rng("fontSize", m.fontSize, 12, 32, 1, m.fontSize + " px"));
		} else if (d.tab === 1) {
			const lc = S.shapes[0] ? S.shapes[0].styles.length : 1;
			body += '<div class="head">' + esc(t("settings.hanging")) + "</div>";
			body += settingRow("defaultStyle", t("settings.default_frame"), "", rng("defaultStyle", m.defaultStyle, 0, Math.max(0, lc - 1), 1, styleName(0, m.defaultStyle)).replace('class="val"', 'class="val caps"') +
				'<div class="hint" data-val="defaultOthers">' + esc(f("settings.default_frame_others", { square: styleName(1, m.defaultStyle), portrait: styleName(2, m.defaultStyle) })) + "</div>");
			body += settingRow("placeReach", t("settings.reach"), "", rng("placeReach", m.placeReach, 500, 10000, 100, m.placeReach + " " + t("settings.units")));
			body += settingRow("examineReach", t("settings.examine"), "", rng("examineReach", m.examineReach, 100, 5000, 50, m.examineReach + " " + t("settings.units")));
			body += settingRow("resizeWith", t("settings.resize_with"), "", segs("resizeWith", m.resizeWith, [[0, t("settings.resize_both")], [1, t("settings.resize_arrows")], [2, t("settings.resize_wheel")]]));
			body += '<div class="head">' + esc(t("settings.on_walls")) + "</div>";
			body += settingRow("resolution", t("settings.resolution"), "", segs("resolution", m.resolution, RESOLUTIONS.map((r) => [r, String(r)])) + '<div class="hint">' + esc(t("settings.resolution_note")) + "</div>");
			body += settingRow("cleanUp", t("settings.cleanup"), "", chk("cleanUp", m.cleanUp));
		} else {
			const off = !m.notifications;
			body += '<div class="head">' + esc(t("settings.messages")) + "</div>";
			body += settingRow("notifications", t("settings.note_all"), "", chk("notifications", m.notifications));
			["showSize", "showDistance", "showFrameName", "showPlacementHelp", "showConfirmations", "showPlacementWarnings", "showErrors"].forEach((k) => {
				body += settingRow(k, t(HELP[k][0]), "", chk(k, m[k]), off);
			});
			body += '<div class="head">' + esc(t("settings.while_hanging")) + "</div>";
			body += settingRow("placementInfo", t("settings.info_line"), "", chk("placementInfo", m.placementInfo));
		}
		body += "</div>";
		const hk = d.hover && HELP[d.hover];
		body += '<div class="panel desc"><div class="dt">' + esc(hk ? t(hk[0]) : tabs[d.tab]) + '</div><div class="dx">' + esc(hk ? (hk[1] ? t(hk[1]) : "") : blurbs[d.tab]) + "</div></div></div>";
		const btns = '<button class="btn big" data-act="setReset" data-ml-sound="click">' + esc(t("settings.reset_tab")) + '</button><div class="ini">' + esc(m ? m.iniPath : "") + '</div><div class="fill"></div>' +
			'<button class="btn big" style="min-width:170px" data-act="dlgClose" data-ml-sound="cancel">' + esc(t("common.cancel")) + '</button><button class="btn main big" style="min-width:170px" data-act="setSave" data-ml-sound="ok">' + esc(t("common.save")) + "</button>";
		// in the gallery window itself (over the grid, like the viewer), not a window of its own
		return '<div class="setbar"><button class="btn big" data-act="dlgClose" data-ml-sound="cancel">' + ico("back") + esc(t("viewer.back")) + '</button><div class="head">' + esc(t("settings.title")) + '</div><div class="sub">' + esc(t("settings.subtitle")) + "</div></div>" +
			body + '<div class="dbtns">' + btns + "</div>";
	}
	function bindSettings(d) {
		const box = $("setpane");
		const fold = $("setFolder");
		if (fold && d.m) { fold.value = d.m.folder; fold.addEventListener("input", (e) => { d.m.folder = e.target.value; }); }
		box.querySelectorAll('input[type=range]').forEach((r) => {
			r.addEventListener("input", (e) => {
				const k = e.target.dataset.k, v = +e.target.value;
				d.m[k] = v;
				const out = box.querySelector('[data-val="' + k + '"]');
				let txt = String(v);
				if (k === "thumbSize" || k === "fontSize") txt = v + " px";
				else if (k === "uiScale") txt = v + "%";
				else if (k === "placeReach" || k === "examineReach") txt = v + " " + t("settings.units");
				else if (k === "defaultStyle") {
					txt = styleName(0, v);
					const o = box.querySelector('[data-val="defaultOthers"]');
					if (o) o.textContent = f("settings.default_frame_others", { square: styleName(1, v), portrait: styleName(2, v) });
				}
				if (out) out.textContent = txt;
			});
		});
		box.querySelectorAll(".setting").forEach((row) => {
			row.addEventListener("mouseenter", () => {
				if (d.hover === row.dataset.hlp) return;
				d.hover = row.dataset.hlp;
				const hk = HELP[d.hover];
				const dt = box.querySelector(".desc .dt"), dx = box.querySelector(".desc .dx");
				if (hk && dt && dx) { dt.textContent = t(hk[0]); dx.textContent = hk[1] ? t(hk[1]) : ""; }
			});
		});
	}
	function resetSettingsTab(d) {
		const m = d.m;
		if (!m) return;
		if (d.tab === 0) {
			m.folder = m.defaultFolder; m.recursive = false; m.thumbSize = 200; m.uiScale = 100; m.fontSize = 18;
			m.keyName = m.defaultKeyName; m.keyWarning = "";
			send({ k: "key", v: 0x42 });  // F8
		} else if (d.tab === 1) {
			m.defaultStyle = 7; m.resolution = 1024; m.placeReach = 2000; m.examineReach = 600; m.cleanUp = true; m.resizeWith = 0;
		} else {
			m.notifications = true; m.showSize = m.showDistance = m.showFrameName = false;
			m.showPlacementHelp = m.showConfirmations = m.showPlacementWarnings = m.showErrors = true; m.placementInfo = true;
		}
		renderDlg();
	}

	// ------------------------------------------------------------ the frame menu
	let repeat = 0, fDrag = false;
	function renderFrame() {
		const fm = $("fmenu"), F = S.frame;
		document.body.classList.toggle("frame", U.screen === "frame");
		document.body.classList.toggle("strip", U.screen === "frame" && U.strip);
		if (U.screen !== "frame" || !F) { fm.innerHTML = ""; $("strip").innerHTML = ""; return; }
		if (U.strip) { renderStrip(); place(); updateEsc(); return; }
		let w = 220 * F.aspect, h = 220;
		if (w > 560) { w = 560; h = w / F.aspect; }
		let inner = '<div class="head">' + esc(t("framed.picture")) + "</div>";
		if (F.picture) inner += '<div class="fpic"><div class="canvas" style="width:' + w + "px;height:" + h + "px;" + (F.url ? "background-image:" + cssUrl(F.url) : "") + '">' + (F.url ? "" : esc(F.missing ? t("common.file_not_found") : F.loading ? t("common.loading") : t("framed.no_preview"))) + "</div></div>";
		inner += '<div class="fname' + (F.picture ? "" : " unknown") + '">' + esc(F.picture || t("framed.unknown_picture")) + "</div>";
		inner += '<div class="head">' + esc(t("framed.size")) + '</div><div class="slider" style="margin-bottom:16px"><input type="range" id="fSize" min="30" max="300" step="1" value="' + F.size + '"><span class="val" id="fSizeVal">' + F.size + "%</span></div>";
		inner += '<div class="head">' + esc(t("framed.distance")) + '</div><div class="pair"><button class="btn big" data-hold="-1">' + esc(t("framed.closer")) + '</button><button class="btn big" data-hold="1">' + esc(t("framed.further")) + "</button></div>";
		let h2 = corners() + closeBtn("close", "x") + '<div class="dtop"><div class="title">' + esc(t("framed.title")) + '</div><div class="sub caps">' + esc(f("framed.subtitle", { frame: F.styleName, shape: F.shapeName })) + "</div></div>";
		const nStyles = S.shapes[F.shape] ? S.shapes[F.shape].styles.length : 0;
		h2 += '<div class="panel inner">' + inner + "</div>";
		h2 += '<div class="grid2"><button class="btn big' + (nStyles < 2 ? " off" : "") + '" data-act="fStrip" data-ml-sound="click">' + esc(t("framed.change_frame")) + '</button><button class="btn main big" data-act="fPicture" data-ml-sound="ok">' + esc(t("framed.change_picture")) + "</button>";
		h2 += '<button class="btn big' + (F.canMove ? "" : " off") + '" data-act="fMove" data-ml-sound="click">' + esc(t("framed.move")) + '</button><button class="btn big danger" data-act="fTakeDown" data-ml-sound="click">' + esc(t("framed.take_down")) + "</button></div>";
		fm.innerHTML = h2;
		const sz = $("fSize");
		let last = 0;
		sz.addEventListener("mousedown", () => { fDrag = true; });
		sz.addEventListener("input", (e) => {
			F.size = +e.target.value;
			$("fSizeVal").textContent = F.size + "%";
			const now = performance.now();
			if (now - last > 60) { last = now; send({ k: "fSize", v: F.size }); }
		});
		sz.addEventListener("change", (e) => { fDrag = false; send({ k: "fSize", v: +e.target.value }); });
		place();
		updateEsc();
	}
	function renderStrip() {
		const F = S.frame, sp = $("strip"), sh = S.shapes[F.shape];
		if (!sh) return;
		wantPreviews(F.shape);
		const row = sp.querySelector(".row"), sc = row ? row.scrollLeft : -1;
		let h = corners() + '<div class="dtop"><div class="title">' + esc(t("change.title")) + '</div><div class="sub">' + esc(f("change.subtitle", { shape: F.shapeName })) + '</div><button class="btn main big" style="min-width:200px" data-act="stripDone" data-ml-sound="ok">' + esc(t("common.done")) + "</button></div>";
		h += '<div class="row">';
		sh.styles.forEach((s, i) => {
			const cur = i === F.style;
			h += '<div class="tile' + (cur ? " on" : "") + (F.changing && !cur ? " busy" : "") + '" data-act="fFrame" data-v="' + i + '" data-ml-sound="focus" title="' + esc(s.name) + '">' + (cur ? '<span class="badge">' + esc(t("change.current")) + "</span>" : "") + framed(F.shape, i, F.url, 168, 134) + '<div class="tn">' + esc(s.name) + "</div></div>";
		});
		h += "</div>";
		sp.innerHTML = h;
		const r = sp.querySelector(".row");
		if (sc >= 0) r.scrollLeft = sc;
		else r.scrollLeft = Math.max(0, F.style * 198 - 300);  // bring the current frame into view as it opens
		r.addEventListener("wheel", (e) => { if (!e.ctrlKey) { r.scrollLeft += (e.deltaY || e.deltaX) > 0 ? 198 : -198; e.preventDefault(); } }, { passive: false });
	}
	function stopRepeat() { if (repeat) { clearTimeout(repeat); clearInterval(repeat); repeat = 0; } }
	document.addEventListener("mousedown", (e) => {
		const b = e.button === 0 && e.target.closest && e.target.closest("[data-hold]");
		if (!b) return;
		const v = +b.dataset.hold;
		send({ k: "fNudge", v: v });
		sound("click");
		stopRepeat();
		repeat = setTimeout(() => { repeat = setInterval(() => send({ k: "fNudge", v: v }), 50); }, 275);  // hold to keep moving
	});
	document.addEventListener("mouseup", () => { stopRepeat(); fDrag = false; });
	window.addEventListener("blur", stopRepeat);

	// ------------------------------------------------------------ the context menu (right-click on a card)
	function renderCtx() {
		const c = $("ctx");
		c.classList.toggle("hidden", !U.ctx);
		if (!U.ctx) { c.innerHTML = ""; return; }
		c.innerHTML = '<button data-act="ctxOpen" data-ml-sound="click">' + esc(t("gallery.menu_open")) + '</button><button data-act="ctxRename" data-ml-sound="click">' + esc(t("gallery.menu_rename")) + "</button>";
		c.style.left = Math.min(U.ctx.x, W - 190) + "px";
		c.style.top = Math.min(U.ctx.y, H - 100) + "px";
	}
	// a mouse point in the stage's own pixels (the stage sits at 0,0, zoomed by K)
	function stagePoint(e) { return { x: e.clientX / K, y: e.clientY / K }; }
	document.addEventListener("contextmenu", (e) => {
		e.preventDefault();
		const card = e.target.closest && e.target.closest(".card");
		if (!card || U.dlg) { if (U.ctx) { U.ctx = null; renderCtx(); } return; }
		const p = stagePoint(e);
		U.ctx = { i: +card.dataset.i, x: p.x, y: p.y };
		renderCtx();
	});

	// ------------------------------------------------------------ actions
	function openRename(i) {
		const it = S.items[i];
		if (!it) return;
		U.ctx = null;
		renderCtx();
		U.dlg = { kind: "rename", i: i, value: stem(it.n), ext: extOf(it.n), error: "" };
		renderDlg();
	}
	function setUiScale(v) {
		v = Math.max(60, Math.min(200, Math.round(v / 5) * 5));
		if (v === S.st.uiScale) return;
		S.st.uiScale = v;
		send({ k: "uiScale", v: v });
		fit();
		renderTools();
	}
	function closeDlg() {
		const d = U.dlg;
		U.dlg = null;
		renderDlg();
		if (d && d.kind === "rename" && U.viewing >= 0) renderViewer();
	}
	const H_ = {
		close: () => send({ k: "close" }),
		openFolder: () => send({ k: "openFolder" }),
		refresh: () => { send({ k: "refresh" }); },
		settings: () => { U.dlg = { kind: "settings", tab: 0, m: null, hover: null, capture: false }; renderDlg(); send({ k: "settings" }); },
		placed: () => { U.dlg = { kind: "placed", confirm: -1, confirmStrays: false }; S.placed = { loading: true, list: [] }; renderDlg(); send({ k: "placed" }); },
		clearSearch: () => { U.search = ""; const s = $("search"); if (s) s.value = ""; refreshGrid(); },
		tab: (el) => { const v = +el.dataset.v; if (v === S.st.folderTab) return; S.st.folderTab = v; send({ k: "folderTab", v: v }); $("grid").scrollTop = 0; clearCards(); refreshGrid(); },
		back: () => closeViewer(),
		prev: () => stepViewer(-1),
		next: () => stepViewer(1),
		rename: (el) => openRename(+el.dataset.i),
		useForFrame: () => { if (U.viewing >= 0) send({ k: "useForFrame", i: U.viewing, gen: S.gen }); },
		hangDialog: () => {
			const it = S.items[U.viewing];
			if (!it) return;
			const shape = it.s > 0 ? it.s - 1 : 0;  // the best-fitting shape preselected
			U.dlg = { kind: "hang", i: it.i, shape: shape, style: S.st.hangStyle | 0 };
			wantPreviews(shape);
			renderDlg();
		},
		hangShape: (el) => { U.dlg.shape = +el.dataset.v; wantPreviews(U.dlg.shape); renderDlg(); },
		hangStyle: (el) => { U.dlg.style = +el.dataset.v; renderDlg(); },
		hang: () => { const d = U.dlg; send({ k: "hang", i: d.i, gen: S.gen, shape: d.shape, style: d.style }); },
		dlgClose: () => { if (U.dlg && U.dlg.capture) { U.dlg.capture = false; } closeDlg(); },
		renameGo: () => { const d = U.dlg; if (!d) return; send({ k: "rename", i: d.i, gen: S.gen, t: d.value }); },
		strays: () => { const d = U.dlg; if (d.confirmStrays) { send({ k: "strays" }); d.confirmStrays = false; } else d.confirmStrays = true; renderDlg(); },
		delPlaced: (el) => { const d = U.dlg, i = +el.dataset.v; if (d.confirm === i) { send({ k: "delPlaced", i: i }); d.confirm = -1; S.placed.list.splice(i, 1); } else d.confirm = i; renderDlg(); },
		setTab: (el) => { const d = U.dlg; d.tab = +el.dataset.v; d.hover = null; d.capture = false; renderDlg(); },
		setChk: (el) => { const d = U.dlg, k = el.dataset.k; d.m[k] = !d.m[k]; renderDlg(); },
		setSeg: (el) => { const d = U.dlg; d.m[el.dataset.k] = +el.dataset.v; renderDlg(); },
		setOpen: () => send({ k: "openFolder" }),
		setKey: () => { const d = U.dlg; d.capture = !d.capture; renderDlg(); },
		setReset: () => resetSettingsTab(U.dlg),
		setSave: () => {
			const d = U.dlg;
			if (!d || !d.m) return;
			const o = { k: "save" };
			for (const key of ["folder", "recursive", "thumbSize", "uiScale", "fontSize", "defaultStyle", "resolution", "placeReach", "examineReach", "cleanUp", "resizeWith",
				"notifications", "showSize", "showDistance", "showFrameName", "showPlacementHelp", "showConfirmations", "showPlacementWarnings", "showErrors", "placementInfo"]) o[key] = d.m[key];
			send(o);
			// shown at once (the game's state follows)
			S.st.thumbSize = d.m.thumbSize; S.st.uiScale = d.m.uiScale; S.st.fontSize = d.m.fontSize;
			closeDlg();
			fit();
			renderWindow();
		},
		ctxOpen: () => { const i = U.ctx.i; U.ctx = null; renderCtx(); openViewer(i); },
		ctxRename: () => openRename(U.ctx.i),
		// the frame menu
		fStrip: () => { U.strip = true; renderFrame(); },
		stripDone: () => { U.strip = false; renderFrame(); },
		fFrame: (el) => { const v = +el.dataset.v; if (!S.frame || v === S.frame.style || S.frame.changing) return; send({ k: "fFrame", v: v }); },
		fPicture: () => send({ k: "fPicture" }),
		fMove: () => send({ k: "fMove" }),
		fTakeDown: () => send({ k: "fTakeDown" }),
	};
	document.addEventListener("click", (e) => {
		const el = e.target.closest ? e.target.closest("[data-act]") : null;
		if (U.ctx && !(el && /^ctx/.test(el.dataset.act))) { U.ctx = null; renderCtx(); }
		if (el && H_[el.dataset.act]) H_[el.dataset.act](el, e);
		else {
			const card = e.target.closest && e.target.closest(".card");
			if (card && e.button === 0 && !U.dlg) { sound("click"); openViewer(+card.dataset.i); }
		}
		updateEsc();
	});
	$("grid").addEventListener("scroll", queueGrid);
	document.addEventListener("wheel", (e) => {
		if (!e.ctrlKey) return;
		e.preventDefault();
		setUiScale((S.st.uiScale || 100) + (e.deltaY < 0 ? 10 : -10));  // Ctrl + wheel: the interface size
	}, { passive: false });

	// ------------------------------------------------------------ keys
	// DirectInput scan codes (KeyboardEvent.code), for the gallery key
	const DIK = { Escape: 1, Digit1: 2, Digit2: 3, Digit3: 4, Digit4: 5, Digit5: 6, Digit6: 7, Digit7: 8, Digit8: 9, Digit9: 10, Digit0: 11, Minus: 12, Equal: 13, Backspace: 14, Tab: 15, KeyQ: 16, KeyW: 17, KeyE: 18, KeyR: 19, KeyT: 20, KeyY: 21, KeyU: 22, KeyI: 23, KeyO: 24, KeyP: 25, BracketLeft: 26, BracketRight: 27, Enter: 28, ControlLeft: 29, KeyA: 30, KeyS: 31, KeyD: 32, KeyF: 33, KeyG: 34, KeyH: 35, KeyJ: 36, KeyK: 37, KeyL: 38, Semicolon: 39, Quote: 40, Backquote: 41, ShiftLeft: 42, Backslash: 43, KeyZ: 44, KeyX: 45, KeyC: 46, KeyV: 47, KeyB: 48, KeyN: 49, KeyM: 50, Comma: 51, Period: 52, Slash: 53, ShiftRight: 54, NumpadMultiply: 55, AltLeft: 56, Space: 57, CapsLock: 58, F1: 59, F2: 60, F3: 61, F4: 62, F5: 63, F6: 64, F7: 65, F8: 66, F9: 67, F10: 68, NumLock: 69, ScrollLock: 70, Numpad7: 71, Numpad8: 72, Numpad9: 73, NumpadSubtract: 74, Numpad4: 75, Numpad5: 76, Numpad6: 77, NumpadAdd: 78, Numpad1: 79, Numpad2: 80, Numpad3: 81, Numpad0: 82, NumpadDecimal: 83, F11: 87, F12: 88, NumpadEnter: 156, ControlRight: 157, NumpadDivide: 181, AltRight: 184, Home: 199, ArrowUp: 200, PageUp: 201, ArrowLeft: 203, ArrowRight: 205, End: 207, ArrowDown: 208, PageDown: 209, Insert: 210, Delete: 211, MetaLeft: 219, MetaRight: 220 };
	let keyArmed = false, openedAt = 0;
	document.addEventListener("keyup", (e) => { if (DIK[e.code] === S.st.key) keyArmed = true; });
	// Esc: put away what's on top. False: nothing was (the window itself closes)
	function backOne(dry) {
		const d = U.dlg;
		if (U.ctx) { if (!dry) { U.ctx = null; renderCtx(); } return true; }
		if (d && d.capture) { if (!dry) { d.capture = false; renderDlg(); } return true; }
		if (d) { if (!dry) closeDlg(); return true; }
		if (U.screen === "frame" && U.strip) { if (!dry) { U.strip = false; renderFrame(); } return true; }
		if (U.screen === "gallery" && U.viewing >= 0) { if (!dry) closeViewer(); return true; }
		if (U.screen === "gallery" && U.search) { if (!dry) H_.clearSearch(); return true; }
		return false;
	}
	// Magelight closes the page on Esc by itself, unless the page has something to put away first
	function updateEsc() { escCapture(U.open && backOne(true)); }
	document.addEventListener("keydown", (e) => { onKey(e); updateEsc(); });
	function onKey(e) {
		const d = U.dlg;
		if (d && d.capture) {  // Settings: the gallery key
			e.preventDefault();
			const dik = DIK[e.code];
			if (e.code === "Escape") { d.capture = false; renderDlg(); return; }
			if (!dik || UNSAFE.indexOf(dik) >= 0 || e.altKey || e.ctrlKey) return;  // (Tab, Alt, Ctrl, Shift, Windows, Enter: never)
			d.capture = false;
			send({ k: "key", v: dik });
			renderDlg();
			return;
		}
		const inField = /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== "range";
		if (e.key === "Tab") { e.preventDefault(); return; }
		if (e.key === "Escape") { if (backOne(false)) e.preventDefault(); return; }
		// the gallery key closes it: a fresh press, not the one that opened it (still down as the page comes up, its
		// release may never reach the page)
		if (IN_GAME && !e.repeat && S.st.keyOn && DIK[e.code] === S.st.key && !(inField && e.key.length === 1)) {
			const since = performance.now() - openedAt;
			if ((keyArmed && since > 250) || since > 700) send({ k: "close" });
			return;
		}
		if (e.key === "Enter") {
			if (d && d.kind === "rename") { e.preventDefault(); H_.renameGo(); return; }
			if (d && d.kind === "hang") { e.preventDefault(); H_.hang(); return; }
		}
		if (inField) return;
		if ((e.ctrlKey && e.code === "KeyF") || e.key === "/") {
			if (U.screen === "gallery" && U.viewing < 0 && !d && $("search")) { e.preventDefault(); $("search").focus(); }
			return;
		}
		if (!d && U.screen === "gallery" && U.viewing >= 0) {
			if (e.key === "ArrowLeft") { stepViewer(-1); e.preventDefault(); }
			else if (e.key === "ArrowRight") { stepViewer(1); e.preventDefault(); }
		}
	}

	// ------------------------------------------------------------ from the game
	function on(name, fn) {
		window[name] = function (json) {
			let o = null;
			try { o = typeof json === "string" ? JSON.parse(json) : json; } catch (e) { return; }
			fn(o);
			updateEsc();
		};
		if (ML && ML.on) ML.on(name, window[name]);
	}
	on("hfLang", (o) => { L = o || {}; $("tools").innerHTML = ""; renderAll(); });  // (the toolbar is made again in this language)
	on("hfFrames", (o) => { S.shapes = (o && o.shapes) || []; renderAll(); });
	on("hfState", (o) => {
		const before = S.st.uiScale + "/" + S.st.fontSize + "/" + S.st.thumbSize + "/" + S.st.folderTab;
		Object.assign(S.st, o || {});
		const after = S.st.uiScale + "/" + S.st.fontSize + "/" + S.st.thumbSize + "/" + S.st.folderTab;
		if (before !== after) { fit(); filter(); }
		if (U.screen === "gallery") { renderTop(); renderTools(); renderTabs(); renderNote(); }
		if (U.viewing >= 0) renderViewer();
	});
	on("hfOpen", (o) => {
		const was = U.open;
		U.open = !!(o && o.open);
		document.body.classList.toggle("open", U.open);
		if (!U.open) {
			// the pictures go back to the game: nothing may show them any more
			U.dlg = null; U.ctx = null; U.strip = false; U.viewing = -1;
			S.full = null; S.frame = null; S.placed = { loading: false, list: [] };
			for (const it of S.items) if (it) it.u = "";
			clearCards();
			$("viewer").innerHTML = "";
			$("dlg").innerHTML = "";
			$("fmenu").innerHTML = "";
			$("strip").innerHTML = "";
			escCapture(false);
			stopRepeat();
			return;
		}
		const screen = o.screen === "frame" ? "frame" : "gallery";
		if (!was || screen !== U.screen) {
			U.dlg = null; U.ctx = null; U.strip = false;
			if (!was) { keyArmed = false; openedAt = performance.now(); }
		}
		if (screen === "gallery" && U.screen !== "gallery") { U.viewing = -1; }
		U.screen = screen;
		S.st.replace = !!o.replace;
		fit();
		renderAll();
	});
	on("hfList", (o) => {
		S.gen = o.gen;
		S.scanning = !!o.scanning;
		S.items = (o.items || []).map(itemOf);
		S.full = null;
		if (U.viewing >= 0) { U.viewing = -1; }
		if (U.dlg && (U.dlg.kind === "hang" || U.dlg.kind === "rename")) U.dlg = null;
		clearCards();
		$("grid").scrollTop = 0;
		filter();
		if (U.screen === "gallery") { renderWindow(); renderDlg(); }
	});
	on("hfItems", (o) => {
		if (o.gen !== S.gen) return;
		let shape = false;
		for (const a of o.items || []) {
			const it = itemOf(a), old = S.items[it.i];
			if (!old || old.s !== it.s || old.n !== it.n) shape = true;
			S.items[it.i] = it;
		}
		if (U.screen !== "gallery") return;
		if (shape) { filter(); renderTop(); renderTabs(); renderNote(); }
		renderGrid(shape);
		if (U.viewing >= 0) renderViewer();
		if (U.dlg && U.dlg.kind === "hang") renderDlg();
	});
	on("hfFull", (o) => {
		if (o.gen !== S.gen) return;
		S.full = o;
		if (U.viewing >= 0) renderViewer();
	});
	on("hfPreviews", (o) => {
		for (const sh in o) {
			S.previews[sh] = S.previews[sh] || {};
			for (const st in o[sh]) S.previews[sh][st] = o[sh][st];
		}
		if (U.dlg && U.dlg.kind === "hang") renderDlg();
		if (U.screen === "frame" && U.strip) renderStrip();
	});
	on("hfPlaced", (o) => {
		S.placed = o || { loading: false, list: [] };
		if (U.dlg && U.dlg.kind === "placed") renderDlg();
	});
	on("hfFrame", (o) => {
		S.frame = o;
		if (U.screen !== "frame") return;
		if (U.strip) { renderStrip(); return; }
		if (fDrag) return;  // (the size slider being dragged keeps its own value)
		renderFrame();
	});
	on("hfSettings", (o) => {
		if (!U.dlg || U.dlg.kind !== "settings") return;
		U.dlg.m = o;
		renderDlg();
	});
	on("hfKey", (o) => {
		if (!U.dlg || U.dlg.kind !== "settings" || !U.dlg.m) return;
		U.dlg.m.keyName = o.name;
		U.dlg.m.keyWarning = o.warning || "";
		renderDlg();
	});
	on("hfRename", (o) => {
		const d = U.dlg;
		if (!d || d.kind !== "rename" || d.i !== o.i) return;
		if (o.ok) closeDlg();
		else { d.error = o.error || ""; renderDlg(); }
	});

	function renderAll() {
		if (!U.open) return;
		if (U.screen === "gallery") { filter(); renderWindow(); }
		renderFrame();
		renderDlg();
		renderCtx();
	}

	$("win").insertAdjacentHTML("afterbegin", corners());
	fit();
	if (IN_GAME) send({ k: "ready" });
	if (ML) ML.send("__prepaint", "1");
	window.hfPage = { S: S, U: U, render: renderAll, fit: fit };  // (for the preview harness)
})();
