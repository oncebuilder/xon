/*! XON 2.2.1 part: wireframes | MIT */
// Reads /wireframes.json and shows each page as a list of layer files from /layers/ (docs/wireframes.md).
// It does nothing on an ordinary page (no request, no message): it starts only on a wireframes page, see mine().
// It has no trigger: the page has no markup yet. Load it with a plain script tag after the core (or use the one joined
// file dist/xon.site.min.js = xon.min.js + this part); it starts when it registers. Layers are inserted by
// xon.dom.setHTML at the level "template" (a site's own markup: scripts, on... handlers and script URLs are removed);
// Page metadata (title, description, keywords, image, robots, and the site's url) is written into the head by tags().
// the .js and .css files a layer names with <script src> and <link rel="stylesheet"> (or that wireframes.json lists)
// are loaded by xon.requireScript / xon.loadStyle (same site only, so script-src 'self' and Trusted Types need no
// exception). Its messages are XON940 to XON950 (docs/errors.md).
window.xon.part('wireframes', function (xon) {
	'use strict';
	var win = window, doc = document, loc = win.location;
	var NAME = /^(?:[A-Za-z0-9][\w-]*\/)*[A-Za-z0-9][\w.-]*\.(html|php|css|js)$/, CTL = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffe\uffff]/;
	var bad = [], map, pages = Object.create(null), layout0 = [], texts = {}, links = {}, els = {}, jsDone = {}, named = {};
	var shown = null, at = '', layoutNow = '', baseTitle = doc.title, announcer = null, site = '', origin = '', dflt = {};
	var n = Date.now(), entry = 0, scrolls = {}, swapped = false, turn = 0, complete = false;
	var FETCH = { cache: 'no-cache', credentials: 'same-origin' };
	// a site in a sub-folder (example.com/mysite/) says so once: <meta name="xon-base" content="/mysite/"> in the head
	var bm = doc.querySelector('meta[name="xon-base"]'), bs = (bm ? bm.content : '').replace(/^\/+|\/+$/g, ''), BASE = bs ? '/' + bs + '/' : '/';

	/** "/about.html", "/about/", "about" -> "/about"; "/index.html" -> "/" */
	function key(path) { return '/' + path.replace(/\/index\.html$|\.html$|\/+$/g, '').replace(/^\//, ''); }
	/** an address as the browser has it ("/mysite/about.html") -> the key of the page ("/about") */
	function where(p) { try { p = decodeURIComponent(p); } catch (e) { } return key(p.indexOf(BASE) === 0 ? p.slice(BASE.length - 1) : p + '/' === BASE ? '/' : p); }
	function nm(name) { return String(name).replace(/^\/?layers\//, ''); }
	function kind(name) { var m = NAME.exec(name); return m ? m[1] : ''; }
	/** one report: the kind says when (parse: a mistake in wireframes.json; request: a file; security: something removed) */
	function say(kind, code, message) { xon.report(kind, 'XON' + code + ': ' + message); }

	/** read wireframes.json once: names and addresses are made plain here and nowhere else */
	function read(json) {
		var list = function (a, what) {
			return (Array.isArray(a) ? a : []).map(nm).filter(function (name) {
				if (name === '@page' || kind(name)) return true;
				say('parse', 941, 'layers/' + name + ' (' + what + '): a name has only letters, digits, - _ and . (no space)');
				bad.push(name);
				return false;
			});
		};
		Object.keys(json).forEach(function (k) { if (['layout', 'pages', 'preload', 'url'].indexOf(k) < 0) say('parse', 942, 'unknown key "' + k + '" in wireframes.json is ignored (the keys are layout, pages, preload and url)'); });
		var notList = function (v, what) { if (v !== undefined && !Array.isArray(v)) say('parse', 943, 'a list must be written in [ ], not as one string - ' + what + ': nothing of it is shown'); };
		notList(json.layout, 'layout');
		Object.keys(json.pages || {}).forEach(function (k) { var p = json.pages[k]; if (p && typeof p === 'object' && !Array.isArray(p)) { notList(p.layers, 'the layers of ' + k); notList(p.layout, 'the layout of ' + k); } });
		if (json.url !== undefined) {
			var u = !CTL.test(json.url) && /^(https?:\/\/[^\/\s?#\\]+)(\/[^\s?#\\]*)?$/.exec(json.url);
			if (u && (u[2] || '').replace(/\/+$/, '') === (bs ? '/' + bs : '')) { origin = u[1]; site = origin + (bs ? '/' + bs : ''); }
			else say('parse', 950, '"url" is the address of the home page, https://example.com - no canonical, og:url or sitemap');
		}
		layout0 = list(json.layout, 'layout');
		if (layout0.length && layout0.indexOf('@page') < 0) say('parse', 944, 'the layout has no "@page", so the page is shown after the layout');
		var carry = '';
		Object.keys(json.pages || {}).forEach(function (address) {
			var p = json.pages[address], K = key(address);
			// one rule with the tool and Xonry: no . or .. part (also written %2e), no \, no control character
			if (/\/(\.|%2e){1,2}(\/|$)|[\\\t\n\r]/i.test(K) || CTL.test(K)) return say('parse', 950, 'the page ' + JSON.stringify(address) + ' is not a page address: write it like /about or /a/b (no . or .. part, no \\, no control character) - it is left out');
			if (Array.isArray(p)) p = { layers: p };
			else if (p && typeof p === 'object') Object.keys(p).forEach(function (f) { if (['title', 'description', 'keywords', 'image', 'robots', 'layers', 'layout'].indexOf(f) < 0) say('parse', 942, 'unknown key "' + f + '" in page ' + address + ' is ignored'); });
			else p = {};
			var m = {};
			['title', 'description', 'keywords', 'image', 'robots'].forEach(function (f) {
				var v = p[f];
				if (v === undefined || v === '') return;
				if (typeof v !== 'string') say('parse', 950, 'page ' + key(address) + ': "' + f + '" is text in " ", not a list or number - it is left out');
				else if (CTL.test(v)) say('parse', 950, 'page ' + key(address) + ': "' + f + '" holds a control character (a character you cannot see) - it is left out');
				else if (f === 'image' && !/^(?:https:\/\/[^\s\\]+|\/(?!\/)[^\s\\]*)$/.test(v)) say('parse', 950, 'page ' + key(address) + ': "image" is an address that starts with / or https:// - it is left out');
				else m[f] = v;
			});
			if (!carry && BASE !== '/' && key(address).indexOf(BASE) === 0) carry = key(address);
			pages[key(address)] = { title: m.title, description: m.description, keywords: m.keywords, image: m.image, robots: m.robots, layers: list(p.layers, address), layout: p.layout ? list(p.layout, address) : layout0 };
		});
		if (carry) say('parse', 948, 'the page name ' + carry + ' has the folder in it. wireframes.json stays as it is: write ' + carry.slice(BASE.length - 1));
	}
	function pageOf(k) { return pages[k] || null; }

	// ---- the files a layer names: <script src> and <link rel="stylesheet">, taken out of its text, same site only ----
	// the text is parsed as a page is, in an inert document (nothing loads or runs there): a script tag in a textarea, a template,
	// noscript or an attribute value stays text, as on any page. That document runs no scripts, so it would read <noscript> as
	// markup: it is read as <noframes> (raw text up to its end tag, as noscript is on a page that runs scripts; same length, so
	// the code of a script is taken from the text as written, at the same place)
	function extract(name, t) {
		var r = t.replace(/<(\/?)noscript(?=[\s\/>])/gi, '<$1noframes'), box = xon._.parse('<body>' + r).body, files = [];
		[].forEach.call(box.querySelectorAll('script,link'), function (e) {
			var js = e.localName === 'script', a = function (k) { return e.getAttribute(k); }, addr = a(js ? 'src' : 'href'), ty = (a('type') || '').toLowerCase(), ns = e.namespaceURI, c = e.textContent, i = r.indexOf(c);
			if (/Math/.test(ns) || !js && /svg/.test(ns)) return; // a math <script> never runs, an svg <link> names nothing: left in the text, as on any page
			if (js && addr == null && /^(|module|(text|application)\/javascript)$/.test(ty)) files.push({ js: true, code: i < 0 ? c : t.substr(i, c.length), mod: ty === 'module', by: name }); // a script written in the layer: it runs when the layer is shown (run())
			else if (addr == null || (js ? ty && !/^(text|application)\/javascript$/.test(ty) : !/^stylesheet$/i.test(a('rel')))) return; // another kind of script or link: left in the text
			else if (addr.indexOf(BASE) !== 0 || !/^\/(?:[\w.-]+\/)*[\w.-]+\.(?:js|css)$/.test(addr) || /\.\./.test(addr) || /\.css$/.test(addr) === js) {
				say('security', 949, 'layers/' + name + ' names ' + addr + ': a layer names only files of this site, an address that starts with ' + BASE + (BASE !== '/' && /^\/[\w.\/-]+$/.test(addr) ? ' (write ' + BASE.slice(0, -1) + addr + ')' : '') + ' - it is not loaded (a style sheet from another site goes into index.html)');
			} else files.push({ js: js, a: addr, m: a('media'), by: name });
			e.parentNode.removeChild(e);
		});
		named[name] = files;
		return box;
	}
	// ---- asking for files: one rule for every listed file ----
	function ask(name, search) {
		var php = kind(name) === 'php', url = BASE + 'layers/' + name + (php && search ? search : '');
		return win.fetch(url, FETCH).then(function (r) {
			if (!r.ok) throw new Error('layers/' + name + ' (HTTP ' + r.status + ')');
			if (r.url && new win.URL(r.url).origin !== loc.origin) throw new Error('layers/' + name + ' (answered by another site)'); // a redirect to another site is never run
			return r.text();
		}).then(function (t) {
			if (/^\s*<(!doctype|html)/i.test(t)) throw new Error('layers/' + name + ' (a whole page came back, not that file)');
			if (php && /^\s*<\?(php|=)/i.test(t)) { var e = new Error('layers/' + name + ' (PHP source came back)'); e.fix = 'layers/' + name + ' is PHP and this host does not run PHP. Use a .html layer, or a host with Xonry.'; throw e; }
			var box = extract(name, t); t = box.innerHTML.replace(/<(\/?)noframes/g, '<$1noscript'); // (a script tag that is text, in a textarea or a style sheet, is not one)
			if (!php && (box.querySelector('script') || /\son[a-z]+\s*=\s*"/i.test(t))) say('security', 947, 'layers/' + name + ': on...= and a script that is not plain JavaScript are taken out; write data-on-click');
			return t;
		});
	}
	function html(name, search) {
		var php = kind(name) === 'php';
		if (!php && texts[name]) return texts[name];
		var p = ask(name, search);
		if (!php) { texts[name] = p; p.catch(function () { delete texts[name]; }); }
		return p;
	}
	/** a style sheet or script of this site by its address ("/layers/a.css"); the key of both is the address */
	function fail(by, a, e) { var x = new Error(by ? by + ' names ' + a + ' (not found)' : a.slice(1) + ' (' + e + ')'); if (by) x.fix = 'layers/' + by + ' names ' + a + ', which could not be loaded: put that file there, or take the tag out of the layer.'; return x; }
	function css(a, by, media) {
		if (!links[a]) links[a] = new Promise(function (done, no) {
			var timer = win.setTimeout(done, 3000); // a slow style sheet never holds the page for long
			var link = els[a] = xon.loadStyle(a, function (e) {
				win.clearTimeout(timer);
				if (e && e.type === 'error') { if (link && link.parentNode) link.parentNode.removeChild(link); delete els[a]; delete links[a]; no(fail(by, a, 'not found')); } else done();
			});
			link.setAttribute('data-wireframe-style', a.indexOf(BASE + 'layers/') === 0 ? a.slice(BASE.length + 7) : a);
			if (media) link.media = media;
		});
		return links[a];
	}
	function js(a, by) {
		if (!jsDone[a]) jsDone[a] = xon.requireScript(a).then(function () { }, function (e) {
			delete jsDone[a];
			throw fail(by, a, 'the script did not run');
		});
		return jsDone[a];
	}
	/** a script written in a layer runs as in an ordinary page: a real script element, so the site's policy applies to it; if the policy forbids it, one message */
	var waiting = [], told = {}, heard = 0;
	function stop(by) { if (!told[by]) { told[by] = 1; say('security', 951, 'layers/' + by + ': the site\'s Content-Security-Policy or Trusted Types does not allow a script written in a layer. Move the code into a file and name it: <script src="/layers/name.js" defer></script>, or allow it in the site\'s policy'); } }
	function inline(f) {
		var s = doc.createElement('script'), w = { s: s, by: f.by };
		if (!heard++) doc.addEventListener('securitypolicyviolation', function (e) { // the browser names the blocked script element as the target: that one, not the oldest
			for (var i = 0; i < waiting.length; i++) if (waiting[i].s === e.target) { if (e.blockedURI === 'inline' && /^script-src/.test(e.effectiveDirective)) stop(waiting[i].by); return; }
		});
		if (f.mod) s.type = 'module';
		waiting.push(w);
		try { s.text = f.code; doc.head.appendChild(s); } catch (e) { stop(f.by); }
		setTimeout(function () { waiting.splice(waiting.indexOf(w), 1); if (s.parentNode) s.parentNode.removeChild(s); }, 50);
	}
	/** everything a page needs: { before, page, after, styles } as text. Rejects naming the first missing file. */
	function prepare(page, search, withLayout) {
		var top = withLayout ? page.layout : [], names = top.concat(page.layers), out = { before: '', page: '', after: '', styles: [] }, todo = [];
		var at = page.layout.indexOf('@page');
		if (at < 0) at = page.layout.length;
		var texts = function (list) {
			return Promise.all(list.filter(function (x) { return kind(x) === 'html' || kind(x) === 'php'; }).map(function (x) { return html(x, search); })).then(function (p) { return p.join('\n'); });
		};
		var layers = page.layout.concat(page.layers), L = BASE + 'layers/';
		layers.forEach(function (x) { if (kind(x) === 'css') out.styles.push(L + x); });
		var jobs = out.styles.map(function (a) { return css(a); }), chain = Promise.resolve();
		names.forEach(function (x) { if (kind(x) === 'js') chain = chain.then(function () { return js(L + x); }); });
		jobs.push(chain, texts(page.layers).then(function (t) { out.page = t; }));
		if (withLayout) jobs.push(texts(page.layout.slice(0, at)).then(function (t) { out.before = t; }), texts(page.layout.slice(at + 1)).then(function (t) { out.after = t; }));
		return Promise.all(jobs).then(function () {
			// then what the layers name: sheets in parallel, scripts one after the other, each address once
			var sheets = [];
			layers.filter(function (x, i) { return layers.indexOf(x) === i; }).forEach(function (x) {
				(named[x] || []).forEach(function (f) {
					if (!f.js && out.styles.indexOf(f.a) < 0) { out.styles.push(f.a); sheets.push(css(f.a, f.by, f.m)); }
					if (f.js && names.indexOf(x) > -1) todo.push(f);
				});
			});
			return Promise.all(sheets);
		}).then(function () {
			// named scripts run when the layer is in the page, so they find what it holds: out.run() after the insert
			out.run = function (me) { var c = Promise.resolve(); told = {}; todo.forEach(function (f) { c = c.then(function () { if (!(me < turn)) return f.a ? js(f.a, f.by) : inline(f); }); }); return c; }; // me: the turn of a click; a later click won, so the rest of this page does not run
			return out;
		});
	}

	// ---- what the page says about itself ----
	function titleOf(page, text) {
		if (page.title) return page.title;
		var h = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(text || '');
		var t = h ? h[1].replace(/<[^>]*>/g, '').replace(/&(#\d+|amp|lt|gt|quot);/g, function (m, e) {
			return String.fromCharCode(e.charAt(0) === '#' ? +e.slice(1) : { amp: 38, lt: 60, gt: 62, quot: 34 }[e]);
		}).replace(/\s+/g, ' ').trim() : '';
		return t || baseTitle;
	}
	/** the head tags of a page: one of each kind, set with setAttribute (no value is ever parsed as markup); no value gives index.html's own back, or none */
	var KINDS = ['description', 'keywords', 'robots', 'og:title', 'og:description', 'og:image', 'og:url', 'canonical'];
	function tagsOf(id) { var c = id === 'canonical'; return doc.head.querySelectorAll(c ? 'link[rel="canonical"]' : 'meta[' + (id.indexOf('og:') ? 'name' : 'property') + '="' + id + '"]'); }
	function encode(k) { return k.split('/').map(function (x) { return encodeURIComponent(x).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); }).join('/'); }
	function values(k, page, text) {
		var o = { description: page.description, keywords: page.keywords, robots: page.robots, 'og:title': titleOf(page, text), 'og:description': page.description }, i = page.image;
		if (i) o['og:image'] = i.charAt(0) !== '/' ? i : site ? (i.indexOf(BASE) ? site + i : origin + i) : null;
		if (site && k !== '/404') o.canonical = o['og:url'] = site + (k === '/' ? '/' : encode(k) + '.html');
		return o;
	}
	function tags(k, page, text) {
		var v = values(k, page, text);
		KINDS.forEach(function (id) {
			var all = tagsOf(id), value = v[id] != null ? v[id] : dflt[id], c = id === 'canonical', el = all[0];
			for (var i = all.length; --i > (value == null ? -1 : 0);) all[i].parentNode.removeChild(all[i]);
			if (value == null) return;
			if (!el) { el = doc.head.appendChild(doc.createElement(c ? 'link' : 'meta')); el.setAttribute(c ? 'rel' : id.indexOf('og:') ? 'name' : 'property', id); }
			el.setAttribute(c ? 'href' : 'content', value);
		});
	}
	function announce(message) { if (announcer) announcer.textContent = message; }
	function settle(k, page, parts) {
		shown = k; at = k;
		layoutNow = JSON.stringify(page.layout);
		if (parts) {
			doc.title = titleOf(page, parts.page);
			tags(k, page, parts.page);
			Object.keys(els).forEach(function (x) {
				var l = els[x];
				l.disabled = parts.styles.indexOf(x) < 0;
			});
		}
		var all = doc.querySelectorAll('a[href]');
		for (var i = 0; i < all.length; i++) {
			var u = new win.URL(all[i].href), on = all[i].getAttribute('href').charAt(0) !== '#' && u.origin === loc.origin && where(u.pathname) === k;
			if (on) all[i].setAttribute('aria-current', 'page'); else all[i].removeAttribute('aria-current');
		}
	}
	function put(target, text, swap) { xon.dom.setHTML(target, text, { level: 'template', render: true, swap: swap }); }
	function plain(parent, message) { var p = parent.appendChild(doc.createElement('p')); p.setAttribute('role', 'alert'); p.textContent = message; }
	/** a layer name that is not allowed is left out; the page says so, and what to do */
	function flag(main) {
		var b = bad.filter(function (x, i) { return bad.indexOf(x) === i; });
		if (b.length) plain(main, 'wireframes.json lists ' + b.map(function (x) { return '"' + x + '"'; }).join(', ') + ', which is not a usable name: use letters, digits, - _ and . only (about-us.html, not About Us.html), in the file and in wireframes.json.');
	}
	function changed(k, first) { win.dispatchEvent(new win.CustomEvent('xonroutechange', { detail: { path: k, first: first } })); }

	// ---- a click, Back or Forward: only the page area changes ----
	function go(k, page, url, push, scroll) {
		var mine = ++turn, main = doc.getElementById('page');
		main.setAttribute('aria-busy', 'true');
		var slow = win.setTimeout(function () { // a layer that never answers: after 8 s the click becomes a normal page load
			if (mine !== turn) return;
			turn++; main.removeAttribute('aria-busy');
			say('request', 945, 'a layer took more than 8 seconds - loading the page the normal way');
			if (push) loc.assign(url.href); else loc.reload();
		}, 8000);
		return prepare(page, url.search, false).then(function (parts) {
			win.clearTimeout(slow);
			if (mine !== turn) return; // a later click won
			if (!swapped) {
				swapped = true; entry = ++n;
				try { win.history.replaceState({ wf: entry }, ''); win.history.scrollRestoration = 'manual'; } catch (e) { }
			}
			if (push) {
				scrolls[entry] = [win.pageXOffset, win.pageYOffset];
				entry = ++n;
				win.history.pushState({ wf: entry }, '', url.pathname + url.search + url.hash);
			}
			put(main, parts.page);
			flag(main);
			main.setAttribute('data-wireframe', k);
			settle(k, page, parts);
			return parts.run(mine).then(function () {
				if (mine !== turn) return;
				main.removeAttribute('aria-busy');
				var anchor = url.hash ? doc.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
				if (scroll) win.scrollTo(scroll[0], scroll[1]); else if (anchor) anchor.scrollIntoView(); else win.scrollTo(0, 0);
				try { main.focus({ preventScroll: true }); } catch (e) { }
				announce(doc.title);
				changed(k);
			});
		}).then(null, function (error) {
			win.clearTimeout(slow);
			if (mine !== turn) return;
			main.removeAttribute('aria-busy');
			say('request', 946, 'a layer is missing or failed: ' + error.message + ' - loading the page the normal way');
			if (push) loc.assign(url.href); else loc.reload();
		});
	}

	// ---- the first time ----
	function adopt() { // a page already links its own files: they count as loaded; those of a complete page under layers/ also switch off when left
		Array.prototype.forEach.call(doc.querySelectorAll('link[rel="stylesheet"][href], script[src]'), function (el) {
			var u = new win.URL(el.href || el.src);
			if (u.origin !== loc.origin) return;
			if (el.localName === 'script') jsDone[u.pathname] = Promise.resolve();
			else { links[u.pathname] = Promise.resolve(); if (complete && el.getAttribute('data-wireframe-style') !== 'site' && u.pathname.indexOf(BASE + 'layers/') === 0) els[u.pathname] = el; }
		});
	}
	function start() {
		var main = doc.querySelector('main[data-wireframe]'), k = main ? key(main.getAttribute('data-wireframe')) : where(loc.pathname), page = pageOf(k);
		complete = !!main;
		adopt();
		if (main) {
			var here = pageOf(where(loc.pathname)) ? where(loc.pathname) : '/404';
			if (page) settle(k, page, null);
			at = where(loc.pathname) === k ? k : at;
			if (here !== k && pageOf(here) && JSON.stringify(pageOf(here).layout) === layoutNow) go(here, pageOf(here), loc, false, [0, 0]);
			else changed(k, true);
			return;
		}
		main = doc.createElement('main');
		main.id = 'page';
		main.tabIndex = -1;
		if (!page) { k = '/404'; page = pageOf(k); }
		if (!page) { doc.title = 'Page not found'; doc.body.appendChild(main); plain(main, 'Page not found.'); return; }
		main.setAttribute('data-wireframe', k);
		prepare(page, loc.search, true).then(function (parts) {
			doc.body.appendChild(main);
			put(main, parts.page);
			flag(main);
			if (parts.before) put(main, parts.before, 'before');
			if (parts.after) put(main, parts.after, 'after');
			settle(k, page, parts);
			at = where(loc.pathname);
			main.setAttribute('aria-busy', 'true');
			return parts.run(turn).then(function () { // a click while the first page's scripts run: the rest of them stop, and go() owns the page area
				turn || main.removeAttribute('aria-busy');
				var anchor = loc.hash ? doc.getElementById(decodeURIComponent(loc.hash.slice(1))) : null;
				if (anchor) anchor.scrollIntoView();
				changed(k, true);
			}, function (error) {
				main.removeAttribute('aria-busy');
				say('request', 946, 'a layer is missing or failed: ' + (error.fix || error.message));
				plain(main, 'This page could not be shown: ' + (error.fix || error.message));
				changed(k, true);
			});
		}).then(null, function (error) {
			var file = error.message.replace(/ \(.*$/, ''), why = error.fix || file + ' is missing: put that file in the folder layers/, or take its name out of wireframes.json.';
			say('request', 946, 'a layer is missing or failed: ' + (error.fix || error.message));
			// keep the menu and the rest of the layout, put the message in the page area
			prepare({ layout: page.layout, layers: [] }, loc.search, true).then(function (parts) {
				doc.body.appendChild(main);
				if (parts.before) put(main, parts.before, 'before');
				if (parts.after) put(main, parts.after, 'after');
				plain(main, 'This page could not be shown: ' + why);
				settle(k, page, parts);
				changed(k, true);
			}, function () {
				doc.body.appendChild(main);
				plain(main, 'This page could not be shown: ' + why);
			});
		});
	}
	function begin(json) {
		read(json);
		announcer = doc.getElementById('xon-announcer') || doc.body.appendChild(doc.createElement('div'));
		announcer.id = 'xon-announcer';
		announcer.setAttribute('aria-live', 'polite');
		announcer.setAttribute('aria-atomic', 'true');
		announcer.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
		var main = doc.querySelector('main[data-wireframe]'), first = main && pageOf(key(main.getAttribute('data-wireframe'))), own = first ? values(key(main.getAttribute('data-wireframe')), first, '') : {};
		KINDS.forEach(function (id) { var e = tagsOf(id)[0]; dflt[id] = e && own[id] == null ? e.getAttribute(id === 'canonical' ? 'href' : 'content') : null; });
		xon.ready().then(start);
	}
	function failed(error) {
		var d = error.message + (/HTTP 404/.test(error.message) ? ' (asked for ' + BASE + 'wireframes.json). A site in a sub-folder needs <meta name="xon-base" content="/folder/"> in the head of index.html.' : ''), m = 'wireframes.json could not be read: ' + d;
		say('request', 940, m);
		if (!doc.querySelector('main[data-wireframe]')) plain(doc.body, m);
	}

	doc.addEventListener('click', function (e) {
		if (!map || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
		if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.closest('[data-wireframe="false"]')) return;
		var u = new win.URL(a.href);
		if (u.origin !== loc.origin || !doc.getElementById('page')) return;
		var k = where(u.pathname), page = pageOf(k);
		if (!page) return; // not in wireframes.json: an ordinary link
		if (k === shown && u.search === loc.search) {
			if (u.hash || a.getAttribute('href').charAt(0) === '#') return; // an #anchor of this page: the browser's own business
			e.preventDefault(); // the page you are on: nothing is loaded again, so what it holds stays
			if (loc.hash) { try { win.history.replaceState(win.history.state, '', loc.pathname + loc.search); } catch (x) { } }
			win.scrollTo(0, 0);
			try { doc.getElementById('page').focus({ preventScroll: true }); } catch (x) { }
			return;
		}
		if (JSON.stringify(page.layout) !== layoutNow) return; // another layout: a normal page load
		e.preventDefault();
		go(k, page, u, true, null);
	});
	win.addEventListener('popstate', function (e) {
		if (!map) return;
		var k = where(loc.pathname), page = pageOf(k), st = e.state;
		if (!swapped) { if (k !== at) loc.reload(); return; } // before the first swap: only an #anchor may differ
		if (k === shown && !(st && st.wf !== undefined && st.wf !== entry)) return; // an #anchor of this page
		if (!page || !st || st.wf === undefined || JSON.stringify(page.layout) !== layoutNow) { loc.reload(); return; }
		scrolls[entry] = [win.pageXOffset, win.pageYOffset];
		entry = st.wf;
		go(k, page, loc, false, scrolls[entry] || [0, 0]);
	});
	// ---- optional: fetch the next page's layers while the pointer rests on its link ("preload": true in wireframes.json, off unless written) ----
	function preload() {
		var cn = win.navigator.connection, mq = win.matchMedia && win.matchMedia('(prefers-reduced-data: reduce)'), timer = 0, busy = 0;
		if ((cn && cn.saveData) || (mq && mq.matches)) return; // the visitor asked for less data
		function warm(a) {
			var u = new win.URL(a.href), page = u.origin === loc.origin && !a.closest('[data-wireframe="false"]') && pageOf(where(u.pathname));
			if (!page || where(u.pathname) === shown || busy > 1 || JSON.stringify(page.layout) !== layoutNow) return;
			var jobs = page.layers.filter(function (x) { return kind(x) === 'html' && !texts[x]; }).map(function (x) { return html(x); });
			if (!jobs.length) return;
			busy++; // two pages at most at a time; html() keeps what it fetched, so a click never asks again
			Promise.all(jobs).then(null, function () { }).then(function () { busy--; });
		}
		function link(e) { return e.target && e.target.closest ? e.target.closest('a[href]') : null; }
		function rest(e) { var a = link(e); win.clearTimeout(timer); if (a) timer = win.setTimeout(warm, 65, a); }
		doc.addEventListener('mouseover', rest);
		doc.addEventListener('focusin', rest);
		doc.addEventListener('mouseout', function () { win.clearTimeout(timer); });
		doc.addEventListener('touchstart', function (e) { var a = link(e); if (a) warm(a); }, { passive: true });
	}

	/** a wireframes page: main[data-wireframe] (levels 1 and 2), or a body of only <noscript>, <script>, white space and comments (level 0) */
	function mine() {
		if (doc.querySelector('main[data-wireframe]')) return true;
		for (var c = doc.body.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 ? !/^(NOSCRIPT|SCRIPT)$/.test(c.nodeName) : c.nodeType === 3 && /\S/.test(c.data)) return false;
		return true;
	}
	function ready(fn) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn); else fn(); }
	// an ordinary page does nothing here: no request, no message (the click and popstate handlers wait for a map)
	ready(function () {
		if (!mine()) return;
		win.fetch(BASE + 'wireframes.json', FETCH).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (t) { return JSON.parse(t); }).then(function (json) {
			map = json; if (json.preload === true) preload();
			begin(json);
		}, failed);
	});
	return { version: xon.version };
});
