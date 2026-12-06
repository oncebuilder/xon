/*! XON 2.2.0 part: sortable | MIT */
// Reorder a list or the rows of a table by dragging, or with the keyboard (docs/sortable.md). Loaded by the
// first data-sortable (xon.triggers):
//
//   <ul data-sortable data-on-sorted="saveOrder"> <li>Apples</li> <li>Pears</li> <li>Plums</li> </ul>
//   <tbody data-sortable data-each="todo.items" data-each-key="id"> <tr><td>{title}</td></tr> </tbody>
//
//   The items are the element children of the data-sortable element. Mouse, pen, touch: drag an item (or its
//   handle: data-sortable-handle=".grip"). Keyboard: Space (or Enter) picks the focused item up, the arrow keys
//   move it (Home / End: to the start / end), Space or Enter drops it, Esc puts it back. Every step is said in
//   a live region; the instructions are the description of every item.
//   With data-each on the same element the items of the list are moved (the list moves the row): the data
//   stays the truth. Event "sorted" on the element: { from, to, order } - order is the data-each-key values
//   (else data-value / id of each item, else the old positions).
//   Words (any language): data-sortable-help, -grabbed, -moved, -dropped, -cancelled; {item}, {position}, {count}.
//
(function () {
	'use strict';
	window.xon.part('sortable', function (xon) {
		var bound = new WeakSet(), help = null, live = null, drag = null, grab = null;
		var DEFAULT = {
			help: 'Press Space to pick the item up. Move it with the arrow keys, press Space again to drop it, Escape to cancel.',
			grabbed: 'Picked up {item}. Position {position} of {count}.',
			moved: '{item}: position {position} of {count}.',
			dropped: 'Dropped {item} at position {position} of {count}.',
			cancelled: '{item} is back at position {position} of {count}.'
		};
		var CONTROL = 'input,textarea,select,button,a[href],[contenteditable=""],[contenteditable="true"],summary,label';
		function words(box, kind, item) {
			var all = items(box), t = box.getAttribute('data-sortable-' + kind) || DEFAULT[kind];
			var name = (item.getAttribute('data-sortable-label') || item.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
			return t.replace(/\{item\}/g, name).replace(/\{position\}/g, all.indexOf(item) + 1).replace(/\{count\}/g, all.length);
		}
		function say(text) {
			if (!live) return;
			live.textContent = '';
			// (a new text node, so the same words twice are read twice)
			live.appendChild(document.createTextNode(text));
		}
		/** the shared, visually hidden instructions and live region (one of each per page) */
		function regions() {
			if (live && live.isConnected) return;
			var hide = function (el) { el.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'; };
			help = document.createElement('span');
			help.id = 'xon-sortable-help';
			help.hidden = true;
			help.textContent = DEFAULT.help;
			live = document.createElement('span');
			live.id = 'xon-sortable-live';
			live.setAttribute('aria-live', 'assertive');
			live.setAttribute('aria-atomic', 'true');
			hide(live);
			document.body.appendChild(help);
			document.body.appendChild(live);
		}
		function items(box) {
			return [].filter.call(box.children, function (c) { return c.tagName !== 'TEMPLATE' && c.tagName !== 'SCRIPT' && !c.hidden; });
		}
		function itemOf(box, node) {
			while (node && node.parentNode !== box) node = node.parentNode;
			return node && node.nodeType === 1 && node.tagName !== 'TEMPLATE' ? node : null;
		}
		/** focusable, described by the instructions (also every row a data-each adds later) */
		function prepare(box) {
			var handle = box.getAttribute('data-sortable-handle'), desc = box.getAttribute('data-sortable-help') ? box.id + '-sortable-help' : 'xon-sortable-help';
			if (desc !== 'xon-sortable-help' && !document.getElementById(desc)) {
				var own = document.createElement('span');
				own.id = desc;
				own.hidden = true;
				own.textContent = box.getAttribute('data-sortable-help');
				document.body.appendChild(own);
			}
			items(box).forEach(function (item) {
				if (!item.hasAttribute('tabindex')) item.tabIndex = 0;
				var d = (item.getAttribute('aria-describedby') || '').split(' ');
				if (d.indexOf(desc) < 0) item.setAttribute('aria-describedby', (d.join(' ') + ' ' + desc).trim());
				var grip = null;
				if (handle) { try { grip = item.querySelector(handle); } catch (e) { grip = null; } }
				(grip || item).style.touchAction = 'none';
			});
		}
		function horizontal(box) {
			var v = (box.getAttribute('data-sortable') || '').trim();
			if (v === 'horizontal') return true;
			if (v === 'vertical') return false;
			var all = items(box);
			return all.length > 1 && Math.abs(all[0].getBoundingClientRect().top - all[1].getBoundingClientRect().top) < 2;
		}
		/** the list behind a data-each on the same element (a store path), or null */
		function storeList(box) {
			var path = (box.getAttribute('data-each') || '').trim();
			if (!/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(path)) return null;
			var parts = path.split('.'), at = xon.data(parts[0]);
			for (var i = 1; at && i < parts.length; i++) at = at[parts[i]];
			return Array.isArray(at) ? at : null;
		}
		function orderOf(box, before, list) {
			var key = box.getAttribute('data-each-key');
			if (list) return list.map(function (row, i) { return key && row && typeof row === 'object' ? row[key] : i; });
			return items(box).map(function (item) { return item.getAttribute('data-value') || item.id || before.indexOf(item); });
		}
		/** the move is made: in the data when a data-each draws the list (the row goes back, the list moves it) */
		function commit(box, item, before, from) {
			var to = items(box).indexOf(item), list = storeList(box);
			if (to === from || to < 0) return -1;
			if (list) {
				place(box, item, from);
				list.splice(to, 0, list.splice(from, 1)[0]);
				xon.flush();
			}
			box.dispatchEvent(new CustomEvent('sorted', { bubbles: true, detail: { from: from, to: to, order: orderOf(box, before, list) } }));
			return to;
		}
		function place(box, item, index) {
			var others = items(box).filter(function (c) { return c !== item; });
			var ref = others[index] || null;
			if (ref) { if (item.nextElementSibling !== ref) box.insertBefore(item, ref); }
			else if (others.length) { var last = others[others.length - 1]; if (last.nextSibling !== item || item.nextElementSibling) box.insertBefore(item, last.nextSibling); }
		}

		// ---- pointer --------------------------------------------------------------------------------------------
		function down(e) {
			var box = e.currentTarget, item = itemOf(box, e.target);
			if (!item || e.button !== 0 || !e.isPrimary || grab || box.hasAttribute('data-sortable-off')) return;
			var handle = box.getAttribute('data-sortable-handle');
			if (handle) { var h = null; try { h = e.target.closest(handle); } catch (x) { h = null; } if (!h || !item.contains(h)) return; }
			else if (e.target.closest(CONTROL) && item.contains(e.target.closest(CONTROL))) return;
			drag = { box: box, item: item, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, before: items(box), from: items(box).indexOf(item) };
		}
		function move(e) {
			if (!drag || e.pointerId !== drag.id) return;
			var box = drag.box, item = drag.item;
			if (!drag.on) {
				if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 5) return;
				drag.on = true;
				drag.horizontal = horizontal(box);
				// (the box holds the pointer: the item itself moves in the page, and a moved element loses the capture)
				try { box.setPointerCapture(e.pointerId); } catch (x) { }
				item.classList.add('xon-sortable-dragging');
				box.classList.add('xon-sortable-active');
			}
			e.preventDefault();
			var pos = drag.horizontal ? e.clientX : e.clientY, others = items(box).filter(function (c) { return c !== item; }), at = others.length;
			for (var i = 0; i < others.length; i++) {
				var r = others[i].getBoundingClientRect();
				if (pos < (drag.horizontal ? r.left + r.width / 2 : r.top + r.height / 2)) { at = i; break; }
			}
			place(box, item, at);
		}
		function end(e, cancel) {
			if (!drag || (e && e.pointerId !== drag.id)) return;
			var d = drag;
			drag = null;
			if (!d.on) return;
			d.item.classList.remove('xon-sortable-dragging');
			d.box.classList.remove('xon-sortable-active');
			// the click that ends a drag is not a click on the item
			var stop = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
			d.box.addEventListener('click', stop, { capture: true, once: true });
			setTimeout(function () { d.box.removeEventListener('click', stop, { capture: true }); }, 0);
			if (cancel) { place(d.box, d.item, d.from); return; }
			var to = commit(d.box, d.item, d.before, d.from);
			if (to > -1) say(words(d.box, 'dropped', items(d.box)[to] || d.item));
		}

		// ---- keyboard -------------------------------------------------------------------------------------------
		function key(e) {
			var box = e.currentTarget, item = itemOf(box, e.target), k = e.key;
			if (!item || e.target !== item || e.altKey || e.ctrlKey || e.metaKey || box.hasAttribute('data-sortable-off')) return;
			var all = items(box), at = all.indexOf(item), back = k === 'ArrowUp' || k === 'ArrowLeft', fwd = k === 'ArrowDown' || k === 'ArrowRight';
			if (!grab || grab.item !== item) {
				if (k === ' ' || k === 'Enter') {
					e.preventDefault();
					grab = { box: box, item: item, before: all, from: at };
					item.classList.add('xon-sortable-grabbed');
					say(words(box, 'grabbed', item));
				} else if (back || fwd || k === 'Home' || k === 'End') {
					// (not picked up: the arrow keys go from item to item)
					e.preventDefault();
					var next = all[k === 'Home' ? 0 : k === 'End' ? all.length - 1 : at + (back ? -1 : 1)];
					if (next) next.focus();
				}
				return;
			}
			if (back || fwd || k === 'Home' || k === 'End') {
				e.preventDefault();
				var to = k === 'Home' ? 0 : k === 'End' ? all.length - 1 : Math.max(0, Math.min(all.length - 1, at + (back ? -1 : 1)));
				if (to === at) return;
				grab.moving = true;
				place(box, item, to);
				item.focus();
				grab.moving = false;
				say(words(box, 'moved', item));
			} else if (k === ' ' || k === 'Enter') {
				e.preventDefault();
				drop(false);
			} else if (k === 'Escape') {
				e.preventDefault();
				drop(true);
			} else if (k === 'Tab') drop(true);
		}
		function drop(cancel) {
			var g = grab;
			if (!g) return;
			grab = null;
			g.item.classList.remove('xon-sortable-grabbed');
			if (cancel) {
				place(g.box, g.item, g.from);
				if (g.item.isConnected) g.item.focus();
				say(words(g.box, 'cancelled', g.item));
				return;
			}
			var to = commit(g.box, g.item, g.before, g.from), now = to > -1 ? items(g.box)[to] || g.item : g.item;
			// (a list without a key shows the moved item in the row at its new place: the focus goes there)
			if (now.isConnected) now.focus();
			say(words(g.box, to > -1 ? 'dropped' : 'cancelled', now));
		}
		function blur(e) {
			// a move takes the item out and puts it back (its focus goes for a moment): only a real leave drops it
			if (grab && grab.item === e.target && !grab.moving) drop(true);
		}

		function bind(box) {
			if (!box || box.nodeType !== 1 || bound.has(box)) return;
			bound.add(box);
			regions();
			prepare(box);
			box.addEventListener('pointerdown', down);
			box.addEventListener('pointermove', move);
			box.addEventListener('pointerup', function (e) { end(e, false); });
			box.addEventListener('pointercancel', function (e) { end(e, true); });
			box.addEventListener('lostpointercapture', function (e) { if (drag && drag.on && e.pointerId === drag.id) end(e, false); });
			box.addEventListener('keydown', key);
			box.addEventListener('focusout', blur);
			box.addEventListener('dragstart', function (e) { if (drag) e.preventDefault(); });
			// rows added later (a data-each, a request) are made ready too
			if (window.MutationObserver) {
				var mo = new MutationObserver(function () { prepare(box); });
				mo.observe(box, { childList: true });
				if (xon.binder && typeof xon.binder.onDestroy === 'function') xon.binder.onDestroy(box, function () { mo.disconnect(); bound.delete(box); });
			}
		}
		document.addEventListener('keydown', function (e) { if (drag && drag.on && e.key === 'Escape') { e.preventDefault(); end(null, true); } }, true);
		return { bind: bind, words: DEFAULT };
	});
})();
