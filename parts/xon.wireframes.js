/*! XON 2.2.0 part: wireframes | MIT */
// Reads /wireframes.json and shows each page as a list of layer files from /layers/ (docs/wireframes.md).
// It has no trigger: the page has no markup yet. Load it with a plain script tag after the core (or use the one joined
// file dist/xon.site.min.js = xon.min.js + this part); it starts when it registers. Layers are inserted by
// xon.dom.setHTML at the level "template" (a site's own markup: scripts, on... handlers and script URLs are removed);
// listed .js and .css files are loaded by xon.requireScript / xon.loadStyle (same site only, so script-src 'self'
// and Trusted Types need no exception). Its messages are XON940 to XON947 (docs/errors.md).
window.xon.part('wireframes', function (xon) {
	'use strict';
	var win = window, doc = document, loc = win.location;
	var NAME = /^(?:[A-Za-z0-9][\w-]*\/)*[A-Za-z0-9][\w.-]*\.(html|php|css|js)$/;
	var bad = [], map, pages = Object.create(null), layout0 = [], texts = {}, links = {}, els = {}, jsDone = {};
	var shown = null, at = '', layoutNow = '', baseTitle = doc.title, baseDesc = '', announcer = null;
	var n = Date.now(), entry = 0, scrolls = {}, swapped = false, turn = 0;
	var FETCH = { cache: 'no-cache', credentials: 'same-origin' };
	// a site in a sub-folder (example.com/mysite/) says so once: <meta name="xon-base" content="/mysite/"> in the head
	var bm = doc.querySelector('meta[name="xon-base"]'), bs = (bm ? bm.content : '').replace(/^\/+|\/+$/g, ''), BASE = bs ? '/' + bs + '/' : '/';

	/** "/about.html", "/about/", "about" -> "/about"; "/index.html" -> "/" */
	function key(path) { return '/' + path.replace(/\/index\.html$|\.html$|\/+$/g, '').replace(/^\//, ''); }
	/** "/layers/hero.html", "layers/hero.html", "hero.html" -> "hero.html" */
	/** an address as the browser has it ("/mysite/about.html") -> the key of the page ("/about") */
	function where(p) { return key(p.indexOf(BASE) === 0 ? p.slice(BASE.length - 1) : p + '/' === BASE ? '/' : p); }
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
		Object.keys(json).forEach(function (k) { if (k !== 'layout' && k !== 'pages' && k !== 'preload') say('parse', 942, 'unknown key "' + k + '" in wireframes.json is ignored (the keys are layout, pages and preload)'); });
		var notList = function (v, what) { if (v !== undefined && !Array.isArray(v)) say('parse', 943, 'a list must be written in [ ], not as one string - ' + what + ': nothing of it is shown'); };
		notList(json.layout, 'layout');
		Object.keys(json.pages || {}).forEach(function (k) { var p = json.pages[k]; if (p && typeof p === 'object' && !Array.isArray(p)) { notList(p.layers, 'the layers of ' + k); notList(p.layout, 'the layout of ' + k); } });
		layout0 = list(json.layout, 'layout');
		if (layout0.length && layout0.indexOf('@page') < 0) say('parse', 944, 'the layout has no "@page", so the page is shown after the layout');
		var carry = '';
		Object.keys(json.pages || {}).forEach(function (address) {
			var p = json.pages[address];
			if (Array.isArray(p)) p = { layers: p };
			else if (p && typeof p === 'object') Object.keys(p).forEach(function (f) { if (['title', 'description', 'layers', 'layout'].indexOf(f) < 0) say('parse', 942, 'unknown key "' + f + '" in page ' + address + ' is ignored'); });
			else p = {};
			if (!carry && BASE !== '/' && key(address).indexOf(BASE) === 0) carry = key(address);
			pages[key(address)] = { title: p.title, description: p.description, layers: list(p.layers, address), layout: p.layout ? list(p.layout, address) : layout0 };
		});
		if (carry) say('parse', 948, 'the page name ' + carry + ' has the folder in it. wireframes.json stays as it is: write ' + carry.slice(BASE.length - 1));
	}
	function pageOf(k) { return pages[k] || null; }

	// ---- asking for files: one rule for every listed file ----
	function ask(name, search) {
		var php = kind(name) === 'php', url = BASE + 'layers/' + name + (php && search ? search : '');
		return win.fetch(url, FETCH).then(function (r) {
			if (!r.ok) throw new Error('layers/' + name + ' (HTTP ' + r.status + ')');
			return r.text();
		}).then(function (t) {
			if (/^\s*<(!doctype|html)/i.test(t)) throw new Error('layers/' + name + ' (a whole page came back, not that file)');
			if (php && /^\s*<\?(php|=)/i.test(t)) { var e = new Error('layers/' + name + ' (PHP source came back)'); e.fix = 'layers/' + name + ' is PHP and this host does not run PHP. Use a .html layer, or a host with Xonry.'; throw e; }
			if (!php && /<script[\s>]|\son[a-z]+\s*=\s*["']/i.test(t)) say('security', 947, 'layers/' + name + ': a <script> or on...= in a layer is taken out; list a .js file and write data-on-click');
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
	function css(name) {
		if (!links[name]) links[name] = new Promise(function (done, fail) {
			var timer = win.setTimeout(done, 3000); // a slow style sheet never holds the page for long
			var link = els[name] = xon.loadStyle(BASE + 'layers/' + name, function (e) {
				win.clearTimeout(timer);
				if (e && e.type === 'error') { if (link && link.parentNode) link.parentNode.removeChild(link); delete els[name]; delete links[name]; fail(new Error('layers/' + name + ' (not found)')); } else done();
			});
			link.setAttribute('data-wireframe-style', name);
		});
		return links[name];
	}
	function js(name) {
		if (!jsDone[name]) jsDone[name] = xon.requireScript(BASE + 'layers/' + name).then(function () { }, function (e) {
			delete jsDone[name];
			throw new Error(/^layers/.test(e && e.message) ? e.message : 'layers/' + name + ' (the script did not run)');
		});
		return jsDone[name];
	}
	/** everything a page needs: { before, page, after, styles } as text. Rejects naming the first missing file. */
	function prepare(page, search, withLayout) {
		var top = withLayout ? page.layout : [], names = top.concat(page.layers), out = { before: '', page: '', after: '', styles: [] };
		var at = page.layout.indexOf('@page');
		if (at < 0) at = page.layout.length;
		var texts = function (list) {
			return Promise.all(list.filter(function (x) { return kind(x) === 'html' || kind(x) === 'php'; }).map(function (x) { return html(x, search); })).then(function (p) { return p.join('\n'); });
		};
		page.layout.concat(page.layers).forEach(function (x) { if (kind(x) === 'css') out.styles.push(x); });
		var jobs = out.styles.map(css), chain = Promise.resolve();
		names.forEach(function (x) { if (kind(x) === 'js') chain = chain.then(function () { return js(x); }); });
		jobs.push(chain, texts(page.layers).then(function (t) { out.page = t; }));
		if (withLayout) jobs.push(texts(page.layout.slice(0, at)).then(function (t) { out.before = t; }), texts(page.layout.slice(at + 1)).then(function (t) { out.after = t; }));
		return Promise.all(jobs).then(function () { return out; });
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
	function announce(message) { if (announcer) announcer.textContent = message; }
	function settle(k, page, parts) {
		shown = k; at = k;
		layoutNow = JSON.stringify(page.layout);
		if (parts) {
			doc.title = titleOf(page, parts.page);
			var meta = doc.querySelector('meta[name="description"]'), text = page.description !== undefined ? page.description : baseDesc;
			if (meta || text) {
				meta = meta || doc.head.appendChild(doc.createElement('meta'));
				meta.name = 'description';
				meta.content = text || '';
			}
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
			main.removeAttribute('aria-busy');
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
			var anchor = url.hash ? doc.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
			if (scroll) win.scrollTo(scroll[0], scroll[1]); else if (anchor) anchor.scrollIntoView(); else win.scrollTo(0, 0);
			try { main.focus({ preventScroll: true }); } catch (e) { }
			announce(doc.title);
			changed(k);
		}, function (error) {
			win.clearTimeout(slow);
			if (mine !== turn) return;
			main.removeAttribute('aria-busy');
			say('request', 946, 'a layer is missing or failed: ' + error.message + ' - loading the page the normal way');
			if (push) loc.assign(url.href); else loc.reload();
		});
	}

	// ---- the first time ----
	function adopt() { // a complete page already links its own files: they count as loaded, and switch off when left
		Array.prototype.forEach.call(doc.querySelectorAll('link[rel="stylesheet"][href], script[src]'), function (el) {
			var u = new win.URL(el.href || el.src), f = u.origin === loc.origin && u.pathname.indexOf(BASE + 'layers/') === 0 ? u.pathname.slice(BASE.length + 7) : '';
			if (!kind(f)) return;
			if (el.localName === 'link') { links[f] = Promise.resolve(); els[f] = el; } else jsDone[f] = Promise.resolve();
		});
	}
	function start() {
		var main = doc.querySelector('main[data-wireframe]'), k = main ? key(main.getAttribute('data-wireframe')) : where(loc.pathname), page = pageOf(k);
		if (main) {
			var here = pageOf(where(loc.pathname)) ? where(loc.pathname) : '/404';
			adopt();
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
			var anchor = loc.hash ? doc.getElementById(decodeURIComponent(loc.hash.slice(1))) : null;
			if (anchor) anchor.scrollIntoView();
			changed(k, true);
		}, function (error) {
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
		var meta = doc.querySelector('meta[name="description"]');
		baseDesc = meta && meta.getAttribute('content');
		xon.ready().then(start);
	}
	function failed(error) {
		var d = error.message + (/HTTP 404/.test(error.message) ? ' (asked for ' + BASE + 'wireframes.json). A site in a sub-folder needs <meta name="xon-base" content="/folder/"> in the head of index.html.' : ''), m = 'wireframes.json could not be read: ' + d;
		say('request', 940, 'wireframes.json could not be read: ' + d);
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

	function ready(fn) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn); else fn(); }
	win.fetch(BASE + 'wireframes.json', FETCH).then(function (r) {
		if (!r.ok) throw new Error('HTTP ' + r.status);
		return r.text();
	}).then(function (t) { return JSON.parse(t); }).then(function (json) {
		map = json;
		if (json.preload === true) preload();
		ready(function () { begin(json); });
	}, function (error) { ready(function () { failed(error); }); });
	return { version: xon.version };
});
