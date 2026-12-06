/*! XON 2.2.0 part: animate | MIT */
// Motion in plain words.
//
//   data-enter="fade | slide | scale"   play when the element appears: inserted into the page, or shown
//                                       again (hidden removed, data-if true, data-toggle, <dialog> opened)
//   data-leave="fade | slide | scale"   play when it is hidden or removed. The page state changes at once
//                                       (the real element is hidden / gone immediately); what fades away
//                                       is a short-lived, inert copy in the same place.
//   data-move                           on a list (data-each): rows glide to their new place (FLIP)
//   data-move="transition"              xon.parts.animate.flip(host, fn) uses the View Transitions API
//   data-duration="200"                 milliseconds, 0 - 2000
//
// Web Animations API only: no stylesheet, no style attribute text, nothing to allow in a CSP.
// Only opacity and transform are animated. "prefers-reduced-motion: reduce" = no motion at all.
(function () {
	'use strict';
	window.xon.part('animate', function (xon) {
		var doc = document, win = window;
		var KINDS = { fade: 1, slide: 1, scale: 1 };
		var EASE_ENTER = 'cubic-bezier(0.2, 0, 0, 1)', EASE_LEAVE = 'cubic-bezier(0.4, 0, 1, 1)', EASE_MOVE = 'cubic-bezier(0.2, 0, 0, 1)';
		// attributes of a copy that must not be bound again by the core
		var BINDING = /^data-(?:xon|text|model|each|if|load|every|tabs?|toggle|show|hide|open|close|show-result-in|enter|leave|move|virtual|live|offline|table|rule|step|error-in|optimistic|component)$|^data-(?:attr|class|on|xon|step|optimistic)-/;
		var NO_GHOST = /^(?:TR|TD|TH|TBODY|THEAD|TFOOT|COL|COLGROUP|CAPTION|DIALOG)$/;
		var MAX_GHOSTS = 50;

		var bound = new WeakSet();      // elements seen by bind()
		var state = new WeakMap();      // element with data-enter / data-leave -> is it shown?
		var running = new WeakMap();    // element -> { anim, stop } of the enter / leave that is playing
		var moving = new WeakMap();     // row -> its FLIP animation
		var ghosts = new WeakMap();     // hidden element -> the copy that is fading away
		var watched = new WeakMap();    // node -> MutationObserver options (observe() replaces, so they are merged)
		var rects = new WeakMap();      // data-move host -> { map: row -> {x, y}, ... } measured after the last change
		var skip = new WeakSet();       // hosts whose next records were already animated by flip()
		var reported = new WeakSet();
		var toMeasure = [], measureQueued = false, ready = false, serial = 0;

		var reduce = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
		function motion() { return !(reduce && reduce.matches) && typeof win.Element.prototype.animate === 'function'; }

		// Elements that are in the page when it starts do not "enter": only what arrives later does.
		(function settle() {
			var B = xon.binder;
			if (doc.readyState !== 'loading' && xon.initialized && !(B && typeof B.pending === 'function' && B.pending())) ready = true;
			else win.setTimeout(settle, 50);
		})();
		// the elements that made the part download were on screen before it arrived: they do not flash in
		var first = true;
		win.setTimeout(function () { first = false; }, 0);

		function one(target) {
			if (target && target.nodeType === 1) return target;
			if (typeof target !== 'string' || !target) return null;
			try { return doc.querySelector(target); } catch (e) { return null; }
		}
		function kindOf(el, attr) {
			if (!el.hasAttribute(attr)) return null;
			var v = el.getAttribute(attr).trim().toLowerCase();
			if (v === '') return 'fade';
			if (KINDS[v] === 1) return v;
			if (!reported.has(el)) {
				reported.add(el);
				xon.report('parse', 'XON701: ' + attr + '="' + v + '" is not a kind of motion. Write ' + attr + '="fade", "slide" or "scale".', { element: el, token: attr + '="' + v + '"' });
			}
			return null;
		}
		function durationOf(el) {
			var holder = el.hasAttribute('data-duration') ? el : (el.parentNode && el.parentNode.nodeType === 1 && el.parentNode.hasAttribute('data-duration') ? el.parentNode : null);
			var n = holder ? parseInt(holder.getAttribute('data-duration'), 10) : 200;
			if (!(n >= 0)) n = 200;
			return n > 2000 ? 2000 : n;
		}
		function isShown(el) { return !el.hidden && el.style.display !== 'none' && (el.tagName !== 'DIALOG' || el.open); }
		function frame(kind) {
			var f = { opacity: 0 };
			if (kind === 'slide') f.transform = 'translateY(8px)';
			else if (kind === 'scale') f.transform = 'scale(0.96)';
			return f;
		}

		/** Stop the enter / leave that is playing on el. The caller sets the final state. */
		function stop(el) {
			var r = running.get(el);
			if (!r) return;
			running.delete(el);
			r.stop();
		}
		/**
		 * Play one animation. `after` (optional) runs exactly once, synchronously, when the animation
		 * ends for any reason other than stop(): finished, cancelled from outside, or the safety timer.
		 * Resolves with true when it played, false when there was no motion.
		 */
		function play(el, kind, leaving, after) {
			stop(el);
			var ms = durationOf(el);
			if (!motion() || !ms || !KINDS[kind]) { if (after) after(); return Promise.resolve(false); }
			var keyframe = frame(kind), anim;
			if (leaving) keyframe.offset = 1;
			try {
				// one keyframe: the other end is the element's own style, whatever it is
				anim = el.animate([keyframe], { duration: ms, easing: leaving ? EASE_LEAVE : EASE_ENTER, fill: leaving ? 'forwards' : 'none' });
			} catch (e) { if (after) after(); return Promise.resolve(false); }
			return new Promise(function (resolve) {
				var done = false, timer = 0;
				function end(byStop) {
					if (done) return;
					done = true;
					win.clearTimeout(timer);
					if (running.get(el) === record) running.delete(el);
					if (!byStop && after) after();
					try { anim.cancel(); } catch (e) { /* already gone */ }
					resolve(!byStop);
				}
				var record = { anim: anim, stop: function () { end(true); } };
				anim.onfinish = function () { end(false); };
				anim.oncancel = function () { end(false); };
				timer = win.setTimeout(function () { end(false); }, ms + 150); // never stuck, whatever the browser does
				running.set(el, record);
			});
		}

		function dropGhost(el) {
			var g = ghosts.get(el);
			if (!g) return;
			ghosts.delete(el);
			stop(g);
			if (g.parentNode) g.parentNode.removeChild(g);
		}
		/** An inert, unbound copy of el that can fade away while the real element is already hidden / gone. */
		function copyOf(el) {
			var clone = el.cloneNode(true), all = [clone].concat([].slice.call(clone.querySelectorAll('*')));
			for (var i = 0; i < all.length; i++) {
				var attrs = all[i].attributes;
				for (var a = attrs.length - 1; a >= 0; a--) {
					var name = attrs[a].name;
					// no second form field, no second binding; ids stay (styles), the copy sits after the original
					if (name === 'name' || name === 'form' || name === 'autofocus' || BINDING.test(name)) all[i].removeAttribute(name);
				}
			}
			clone.setAttribute('data-xon-leaving', '');
			clone.setAttribute('aria-hidden', 'true');
			clone.setAttribute('inert', '');
			clone.hidden = false;
			if (clone.style.display === 'none') clone.style.display = '';
			clone.style.pointerEvents = 'none';
			return clone;
		}
		function playGhost(clone, kind, source, owner) {
			// the copy takes its duration from the original
			if (source.hasAttribute('data-duration')) clone.setAttribute('data-duration', source.getAttribute('data-duration'));
			return play(clone, kind, true, function () {
				if (owner && ghosts.get(owner) === clone) ghosts.delete(owner);
				if (clone.parentNode) clone.parentNode.removeChild(clone);
			});
		}
		/** el was hidden just now: a copy in the same place plays the leave. */
		function leaveHidden(el, kind) {
			dropGhost(el);
			if (!motion() || !durationOf(el) || !el.parentNode || NO_GHOST.test(el.tagName)) return;
			var clone = copyOf(el);
			ghosts.set(el, clone);
			el.parentNode.insertBefore(clone, el.nextSibling);
			playGhost(clone, kind, el, el);
		}

		// ---- FLIP: rows of a data-move host glide from where they were to where they are ----
		function measure(host) {
			var hr = host.getBoundingClientRect(), kids = host.children, map = new Map();
			var sx = host.scrollLeft, sy = host.scrollTop;
			for (var i = 0; i < kids.length; i++) {
				if (kids[i].hasAttribute('data-xon-leaving')) continue;
				var r = kids[i].getBoundingClientRect();
				map.set(kids[i], { x: r.left - hr.left + sx, y: r.top - hr.top + sy, w: r.width, h: r.height });
			}
			return { map: map, left: hr.left - sx, top: hr.top - sy };
		}
		function queueMeasure(host) {
			if (toMeasure.indexOf(host) < 0) toMeasure.push(host);
			if (measureQueued) return;
			measureQueued = true;
			win.requestAnimationFrame(function () {
				var list = toMeasure, i;
				toMeasure = [];
				measureQueued = false;
				// reads only: one layout for all hosts
				for (i = 0; i < list.length; i++) if (list[i].isConnected && motion()) rects.set(list[i], measure(list[i]));
			});
		}
		var sizes = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(function (entries) {
			for (var i = 0; i < entries.length; i++) queueMeasure(entries[i].target);
		}) : null;

		/**
		 * hosts: [{ host, removed: [nodes that left] }]. All writes that cancel, then all reads, then all
		 * writes that animate: one layout however many lists changed.
		 */
		function flipAll(jobs) {
			var i, j, on = motion();
			for (i = 0; i < jobs.length; i++) {
				var kids = jobs[i].host.children;
				for (j = 0; j < kids.length; j++) {
					var old = moving.get(kids[j]);
					if (old) { moving.delete(kids[j]); try { old.cancel(); } catch (e) { /* gone */ } }
				}
			}
			if (!on) { for (i = 0; i < jobs.length; i++) rects.delete(jobs[i].host); return; }
			for (i = 0; i < jobs.length; i++) jobs[i].next = jobs[i].host.isConnected ? measure(jobs[i].host) : null;
			for (i = 0; i < jobs.length; i++) {
				var job = jobs[i], host = job.host, prev = rects.get(host), next = job.next;
				if (!next) continue;
				rects.set(host, next);
				if (!prev) continue;
				var ms = durationOf(host);
				if (!ms) continue;
				// rows that left: a fixed copy where the row was, so that the others can close the gap at once
				var removed = job.removed || [];
				for (j = 0; j < removed.length && j < MAX_GHOSTS; j++) {
					var node = removed[j], was = prev.map.get(node), kind = kindOf(node, 'data-leave');
					if (!was || !kind || NO_GHOST.test(node.tagName)) continue;
					var clone = copyOf(node), s = clone.style;
					s.position = 'fixed';
					s.left = (next.left + was.x) + 'px';
					s.top = (next.top + was.y) + 'px';
					s.width = was.w + 'px';
					s.height = was.h + 'px';
					s.margin = '0';
					s.boxSizing = 'border-box';
					host.appendChild(clone);
					playGhost(clone, kind, node.hasAttribute('data-duration') ? node : host, null);
				}
				next.map.forEach(function (now, row) {
					var before = prev.map.get(row);
					if (!before) return;
					var dx = before.x - now.x, dy = before.y - now.y;
					if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
					var anim;
					try { anim = row.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: ms, easing: EASE_MOVE }); } catch (e) { return; }
					moving.set(row, anim);
					anim.onfinish = anim.oncancel = function () { if (moving.get(row) === anim) moving.delete(row); };
				});
			}
		}

		// ---- the one observer: only elements that opted in (and the parents of data-leave elements) ----
		function isGhostOnly(record) {
			var lists = [record.addedNodes, record.removedNodes], any = false;
			for (var l = 0; l < 2; l++) for (var i = 0; i < lists[l].length; i++) {
				var n = lists[l][i];
				if (n.nodeType !== 1) continue;
				any = true;
				if (!n.hasAttribute('data-xon-leaving')) return false;
			}
			return any;
		}
		var observer = new win.MutationObserver(function (records) {
			var changed = [], jobs = [], jobOf = new Map(), gone = [], i, n;
			for (i = 0; i < records.length; i++) {
				var rec = records[i], t = rec.target;
				if (rec.type === 'attributes') { if (changed.indexOf(t) < 0) changed.push(t); continue; }
				if (isGhostOnly(rec)) continue;
				var job = null;
				if (t.hasAttribute('data-move')) {
					job = jobOf.get(t);
					if (!job) { job = { host: t, removed: [], skip: skip.has(t) }; jobOf.set(t, job); if (!job.skip) jobs.push(job); }
				}
				for (n = 0; n < rec.removedNodes.length; n++) {
					var node = rec.removedNodes[n];
					if (node.nodeType !== 1 || !node.hasAttribute('data-leave')) continue;
					gone.push({ node: node, parent: t, prev: rec.previousSibling, next: rec.nextSibling, job: job });
				}
			}
			// rows that left the page (a row that was only moved is connected again)
			var copies = new Map(), made = 0;
			for (i = 0; i < gone.length; i++) {
				var g = gone[i], el = g.node;
				if (el.isConnected) { if (el.parentNode && el.parentNode !== g.parent) watch(el.parentNode, 'childList'); continue; }
				dropGhost(el);
				stop(el);
				if (state.get(el) === false || !g.parent.isConnected) continue;
				if (g.job) { if (!g.job.skip) g.job.removed.push(el); continue; }
				var kind = kindOf(el, 'data-leave');
				if (!kind || !motion() || !durationOf(el) || made >= MAX_GHOSTS || el.tagName === 'DIALOG') continue;
				// in the flow, where the row was: after the previous sibling (or its copy), else before the next one
				var clone = copyOf(el), at = null, found = false;
				var p = g.prev && copies.get(g.prev) ? copies.get(g.prev) : g.prev;
				if (p && p.parentNode === g.parent) { at = p.nextSibling; found = true; }
				else if (g.next && g.next.parentNode === g.parent) { at = g.next; found = true; }
				else if (g.next && copies.get(g.next)) { at = copies.get(g.next); found = true; }
				g.parent.insertBefore(clone, found ? at : null);
				copies.set(el, clone);
				made++;
				playGhost(clone, kind, el, null);
			}
			if (jobs.length) flipAll(jobs);
			// shown / hidden
			for (i = 0; i < changed.length; i++) {
				var c = changed[i];
				if (!c.isConnected || !state.has(c)) continue;
				var now = isShown(c);
				if (now === state.get(c)) continue;
				state.set(c, now);
				if (now) {
					dropGhost(c);
					var enter = kindOf(c, 'data-enter');
					if (enter) play(c, enter, false); else stop(c);
				} else {
					stop(c);
					var leave = kindOf(c, 'data-leave');
					if (leave) leaveHidden(c, leave);
				}
			}
		});
		function watch(node, what) {
			var o = watched.get(node);
			if (!o) watched.set(node, o = {});
			if (o[what]) return;
			o[what] = true;
			if (what === 'attributes') o.attributeFilter = ['hidden', 'style', 'open'];
			observer.observe(node, o);
		}

		var api = {
			bind: function (el) {
				if (!el || el.nodeType !== 1 || bound.has(el) || el.hasAttribute('data-xon-leaving')) return;
				bound.add(el);
				if (el.hasAttribute('data-move')) {
					var mode = el.getAttribute('data-move').trim();
					if (mode && mode !== 'transition') xon.report('parse', 'XON702: data-move="' + mode + '" is not known. Write data-move (rows glide to their new place) or data-move="transition".', { element: el, token: 'data-move="' + mode + '"' });
					watch(el, 'childList');
					queueMeasure(el);
					if (sizes) { sizes.observe(el); xon.binder.onDestroy(el, function () { sizes.unobserve(el); }); }
				}
				var enter = kindOf(el, 'data-enter'), leave = kindOf(el, 'data-leave');
				if (!enter && !leave) return;
				var shown = isShown(el);
				state.set(el, shown);
				watch(el, 'attributes');
				if (leave && el.parentNode && el.parentNode.nodeType === 1) watch(el.parentNode, 'childList');
				if (enter && shown && ready && !first) play(el, enter, false);
			},
			/** Show el (when it is hidden) and play its entrance. kind: 'fade' | 'slide' | 'scale' (default: its data-enter, else fade). */
			enter: function (target, kind) {
				var el = one(target);
				if (!el) return Promise.resolve(false);
				kind = KINDS[kind] === 1 ? kind : (kindOf(el, 'data-enter') || 'fade');
				stop(el);
				dropGhost(el);
				state.set(el, true);
				if (el.hidden) el.hidden = false;
				if (el.style.display === 'none') el.style.display = '';
				return play(el, kind, false);
			},
			/** Play the exit of el, then hide it (hidden). Resolves when it is hidden. With reduced motion it is hidden at once. */
			leave: function (target, kind) {
				var el = one(target);
				if (!el) return Promise.resolve(false);
				kind = KINDS[kind] === 1 ? kind : (kindOf(el, 'data-leave') || 'fade');
				if (el.hidden || el.style.display === 'none') { stop(el); return Promise.resolve(false); }
				return play(el, kind, true, function () {
					state.set(el, false);
					el.hidden = true;
				});
			},
			/**
			 * Change a list and let its rows glide: flip(host, function () { ...change the rows or the data... }).
			 * With data-move="transition" on the host the browser's View Transitions are used when it has them.
			 */
			flip: function (target, fn) {
				var host = one(target);
				var change = function () { if (typeof fn === 'function') fn(); if (typeof xon.flush === 'function') xon.flush(); };
				if (!host || !motion()) { change(); return Promise.resolve(false); }
				skip.add(host);
				Promise.resolve().then(function () { skip.delete(host); });
				if (host.getAttribute('data-move') === 'transition' && typeof doc.startViewTransition === 'function') {
					var named = [].slice.call(host.children), i;
					for (i = 0; i < named.length; i++) named[i].style.viewTransitionName = 'xon-move-' + (++serial);
					var clear = function () {
						for (var k = 0; k < named.length; k++) named[k].style.viewTransitionName = '';
						if (host.isConnected) queueMeasure(host);
					};
					var vt;
					try { vt = doc.startViewTransition(function () { skip.add(host); change(); Promise.resolve().then(function () { skip.delete(host); }); }); }
					catch (e) { clear(); change(); return Promise.resolve(false); }
					return vt.finished.then(function () { clear(); return true; }, function () { clear(); return false; });
				}
				rects.set(host, measure(host));
				change();
				flipAll([{ host: host, removed: [] }]);
				return Promise.resolve(true);
			}
		};
		// the same from markup: @click$xon.animate.leave('#note', 'fade')
		xon.registry.register('xon.animate.enter', function (target, kind) { api.enter(target, kind); }, { auto: true, owner: api });
		xon.registry.register('xon.animate.leave', function (target, kind) { api.leave(target, kind); }, { auto: true, owner: api });
		return api;
	});
})();
