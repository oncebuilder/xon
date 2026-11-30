/*! XON 2.1.0 service worker: offline | MIT */
// The worker behind <html data-offline>. It is a standalone file (no imports): copy it to
// the ROOT of the site (https://example.com/xon.sw.js) - a worker only sees the pages of its
// own folder and below. The part parts/xon.offline.js registers it and writes its options
// into the query string of its address, so they survive every restart of the worker:
//
//   /xon.sw.js?v=3&pages=/,/pricing&fallback=/offline.html&max=80&assets=network&save=all
//
// What it does, for GET requests to THIS site only (everything else goes to the network
// untouched):
//   pages (navigations)            network first, the saved copy when there is no network,
//                                  then the fallback page
//   fragments (X-Xon-Fragment)     network first, saved copy as the fallback - kept in a
//                                  cache of their own, so a fragment is never shown as a page
//   other fetches (JSON, text)     network first, saved copy as the fallback (own cache too)
//   scripts, styles, images, fonts saved copy first, refreshed in the background
// WHAT IS SAVED. By default only the addresses the page LISTED (data-offline-pages, the fallback)
// and scripts / styles / images / fonts. Other pages, fragments and data only with save=all
// (data-offline-save="all"), and then only an answer the server marked "Cache-Control: public"
// (or one fetched with credentials: 'omit'): a request of a signed-in visitor carries cookies,
// and the worker cannot see whether an answer belongs to one person.
// It never saves: an answer to POST / PUT / PATCH / DELETE, an answer with
// "Cache-Control: no-store", "Vary: *", a status other than 200, an answer larger than
// 5 MB, and - unless the address is in the page's own list - a personal answer
// ("Cache-Control: private", "Vary: Cookie", a request with an Authorization header).
// Sign-out: the page empties every cache (xon.parts.offline.clear('all') / the "xon:signout" event).
// It takes over a page (skipWaiting / clients.claim) only when a page asks for it.
(function () {
	'use strict';
	var sw = self;
	var ORIGIN = sw.location.origin;
	var Q = new URL(sw.location.href).searchParams;
	var MAX_BYTES = 5 * 1024 * 1024, MAX_LISTED = 50;

	/** an address of this site as "path?query", or null */
	function local(value) {
		if (typeof value !== 'string' || !value || value.length > 2000) return null;
		var u;
		try { u = new URL(value, ORIGIN + '/'); } catch (e) { return null; }
		if (u.origin !== ORIGIN || (u.protocol !== 'http:' && u.protocol !== 'https:')) return null;
		return u.pathname + u.search;
	}
	function listOf(value) {
		var out = [];
		(Array.isArray(value) ? value : String(value || '').split(',')).forEach(function (item) {
			var path = local(typeof item === 'string' ? item.trim() : '');
			if (path && out.indexOf(path) === -1 && out.length < MAX_LISTED) out.push(path);
		});
		return out;
	}

	var VERSION = /^[\w.-]{1,32}$/.test(Q.get('v') || '') ? Q.get('v') : '1';
	var MAX = Math.min(500, Math.max(5, parseInt(Q.get('max'), 10) || 80));
	var FALLBACK = local(Q.get('fallback'));
	var LISTED = listOf(Q.get('pages'));
	if (FALLBACK && LISTED.indexOf(FALLBACK) === -1) LISTED.push(FALLBACK);
	var ASSETS_NETWORK = Q.get('assets') === 'network';
	var SAVE_ALL = Q.get('save') === 'all';

	// cache names: xon-offline|<scope>|<version>|<kind>. "|" cannot appear in the encoded scope or the version.
	var SCOPE = encodeURIComponent(sw.registration ? new URL(sw.registration.scope).pathname : '/');
	var MINE = 'xon-offline|' + SCOPE + '|';
	var NAME = MINE + VERSION + '|';
	var KINDS = { page: 'pages', fragment: 'fragments', data: 'data', asset: 'assets' };
	var ASSET = { script: 1, style: 1, image: 1, font: 1 };
	var precached = null; // result of the last pre-cache run: { saved: [...], skipped: [{ url, reason }] }

	function open(kind) { return caches.open(NAME + kind); }
	function isListed(url) { return LISTED.indexOf(url.pathname + url.search) > -1; }

	/** Why this answer must not be saved, or '' when it may be. */
	function refusal(request, response, listed) {
		if (!response || response.status !== 200) return 'status ' + (response ? response.status : 0);
		if (response.type !== 'basic') return 'not an answer of this site';
		var cc = response.headers.get('cache-control') || '', vary = response.headers.get('vary') || '';
		if (/(^|[\s,])no-store([\s,;=]|$)/i.test(cc)) return 'Cache-Control: no-store';
		if (/(^|[\s,])\*([\s,]|$)/.test(vary)) return 'Vary: *';
		var personal = /(^|[\s,])private([\s,;=]|$)/i.test(cc) || response.headers.has('set-cookie') ||
			/(^|[\s,])(cookie|authorization)([\s,]|$)/i.test(vary) || request.headers.has('authorization');
		if (personal && !listed) return 'a personal answer (Cache-Control: private / Vary: Cookie / Authorization)';
		if (+response.headers.get('content-length') > MAX_BYTES) return 'larger than 5 MB';
		return '';
	}

	/** Keep the newest MAX entries of a cache (the cache lists them oldest first). */
	function trim(cache) {
		return cache.keys().then(function (keys) {
			var jobs = [];
			for (var i = 0; i < keys.length - MAX; i++) jobs.push(cache.delete(keys[i]));
			return Promise.all(jobs);
		});
	}

	/** Save a copy. Listed addresses go to the "kept" cache, which is never trimmed. */
	function store(kind, request, response, listed) {
		var name = listed ? 'kept' : KINDS[kind];
		return open(name).then(function (cache) {
			var put = function (res) {
				// a newer copy replaces the older one AND moves to the end of the list (so trim() drops the least recently saved)
				return cache.delete(request).then(function () { return cache.put(request, res); }).then(function () { return listed ? null : trim(cache); });
			};
			if (response.headers.has('content-length')) return put(response);
			// no length announced: measure before saving
			return response.blob().then(function (blob) {
				if (blob.size > MAX_BYTES) return null;
				return put(new Response(blob, { status: response.status, statusText: response.statusText, headers: response.headers }));
			});
		}).catch(function () { /* storage full or refused: the page still got its answer */ });
	}

	/** The saved copy for this request, marked with "X-Xon-Offline: cache", or undefined. */
	function saved(kind, request) {
		var url = new URL(request.url);
		var first = open(KINDS[kind]).then(function (cache) { return cache.match(request); });
		return first.then(function (hit) {
			if (hit) return hit;
			// the "kept" cache holds what the page listed; it is never asked for a fragment
			if (kind === 'fragment' || !isListed(url)) return undefined;
			return open('kept').then(function (cache) { return cache.match(request, { ignoreVary: true }); });
		}).then(function (hit) {
			if (!hit) return undefined;
			var headers = new Headers(hit.headers);
			headers.set('X-Xon-Offline', 'cache');
			return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: headers });
		});
	}

	/** May an answer the page did not list be saved? Assets: yes (refusal() still applies). The rest: only with save=all and "public". */
	function unlistedAllowed(kind, request, response) {
		if (kind === 'asset') return true;
		if (!SAVE_ALL) return false;
		return request.credentials === 'omit' || /(^|[\s,])public([\s,;=]|$)/i.test(response.headers.get('cache-control') || '');
	}

	function keep(event, kind, request, response) {
		var listed = isListed(new URL(request.url));
		if (!listed && !unlistedAllowed(kind, request, response)) return;
		if (refusal(request, response, listed) !== '') return;
		// a fragment never enters the "kept" cache: that one answers navigations
		event.waitUntil(store(kind, request, response.clone(), listed && kind !== 'fragment'));
	}

	function networkFirst(event, kind, request) {
		return fetch(request).then(function (response) {
			keep(event, kind, request, response);
			return response;
		}, function (error) {
			return saved(kind, request).then(function (hit) {
				if (hit) return hit;
				if (kind !== 'page' || !FALLBACK) throw error;
				return saved('page', new Request(ORIGIN + FALLBACK)).then(function (page) {
					if (!page) throw error;
					return page;
				});
			});
		});
	}

	function cacheFirst(event, request) {
		return saved('asset', request).then(function (hit) {
			var fresh = fetch(request).then(function (response) {
				keep(event, 'asset', request, response);
				return response;
			});
			if (!hit) return fresh;
			event.waitUntil(fresh.catch(function () { }));
			return hit;
		});
	}

	function kindOf(request) {
		if (request.mode === 'navigate') return 'page';
		if (request.headers.has('x-xon-fragment')) return 'fragment';
		return ASSET[request.destination] === 1 ? 'asset' : 'data';
	}

	/** Fetch and keep the listed addresses. Never fails as a whole: what could not be saved is listed with the reason. */
	function precache(urls) {
		var result = { saved: [], skipped: [] };
		return Promise.all(urls.map(function (path) {
			var request = new Request(ORIGIN + path, { credentials: 'same-origin', cache: 'reload' });
			return fetch(request).then(function (response) {
				var why = refusal(request, response, true);
				if (why) { result.skipped.push({ url: path, reason: why }); return null; }
				// an answer that followed a redirect cannot be shown for a navigation: keep a plain copy
				var copy = response.redirected ? response.blob().then(function (blob) { return new Response(blob, { status: 200, statusText: response.statusText, headers: response.headers }); }) : Promise.resolve(response);
				return copy.then(function (res) { return store('page', request, res, true); }).then(function () { result.saved.push(path); });
			}, function () { result.skipped.push({ url: path, reason: 'no answer' }); });
		})).then(function () { precached = result; return result; });
	}

	function dropCaches(all) {
		return caches.keys().then(function (names) {
			return Promise.all(names.filter(function (n) { return n.indexOf(MINE) === 0 && (all || n.indexOf(NAME) !== 0); }).map(function (n) { return caches.delete(n); }));
		});
	}

	sw.addEventListener('install', function (event) {
		event.waitUntil(precache(LISTED));
	});

	sw.addEventListener('activate', function (event) {
		// caches of other versions (of this scope) are removed; nothing is claimed here
		event.waitUntil(dropCaches(false));
	});

	sw.addEventListener('fetch', function (event) {
		var request = event.request;
		if (request.method !== 'GET') return;
		var url;
		try { url = new URL(request.url); } catch (e) { return; }
		if (url.origin !== ORIGIN) return;
		if (url.pathname === sw.location.pathname) return; // this file
		if (request.headers.has('range') || request.cache === 'no-store') return;
		if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
		if (/text\/event-stream/i.test(request.headers.get('accept') || '')) return; // a live stream is never saved
		var kind = kindOf(request);
		event.respondWith(kind === 'asset' && !ASSETS_NETWORK ? cacheFirst(event, request) : networkFirst(event, kind, request));
	});

	// Messages are accepted from windows of this site only; the data is a plain object with a known "type".
	sw.addEventListener('message', function (event) {
		var data = event.data, source = event.source;
		if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
		if (event.origin && event.origin !== ORIGIN) return;
		if (source && source.type && source.type !== 'window') return;
		var port = event.ports && event.ports[0];
		var reply = function (answer) { if (port) { try { port.postMessage(answer); } catch (e) { } } };
		var job = null;
		switch (data.type) {
			case 'xon:skip-waiting': job = sw.skipWaiting().then(function () { reply({ ok: true }); }); break;
			case 'xon:claim': job = sw.clients.claim().then(function () { reply({ ok: true }); }, function () { reply({ ok: false }); }); break;
			case 'xon:status': reply({ ok: true, version: VERSION, scope: sw.registration.scope, listed: LISTED.slice(), fallback: FALLBACK, max: MAX, precache: precached }); break;
			case 'xon:precache': job = precache(data.urls === undefined ? LISTED : listOf(data.urls).filter(function (p) { return LISTED.indexOf(p) > -1; })).then(function (r) { reply({ ok: true, precache: r }); }); break;
			case 'xon:clear': job = dropCaches(true).then(function () { precached = null; reply({ ok: true }); }); break;
			default: return;
		}
		if (job) event.waitUntil(job.catch(function () { reply({ ok: false }); }));
	});
})();
