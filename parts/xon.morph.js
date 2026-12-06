/*! XON 2.2.0 part: morph | MIT */
// Keyed DOM morphing: make the content of an element equal to new markup while KEEPING every node
// that can stay - so focus, the caret, typed text, scroll positions, <details> state and running media
// survive an update. Used by the swap "morph":
//
//   <div data-load="/cart" data-every="10s" data-swap="morph">      a refresh that keeps the reader's place
//   data-xon="#get:/list~>#list|morph"                               the symbol spelling
//   <body data-instant="main"><main id="main" data-swap="morph">      navigation (part "router")
//   <div data-live="/events/feed" data-live-swap="morph">             live updates (part "live")
//
// API (docs/morph.md):
//   xon.parts.morph.morph(element, fragment | markup[, options])  -> the elements that were added
//     fragment: a DocumentFragment / Node the caller made safe (e.g. xon.security.sanitize(html, 'template'));
//     a string is sanitized here with the 'template' profile (the one sanitizer of the core).
//     options.level: 'strict' sanitizes a string with the strict profile instead.
//
// Matching, per level of children: an element with an id or a data-key is matched to the old element with
// the same key (and tag) wherever it is, and MOVED there when the order changed; other nodes are matched to
// the next old node of the same kind and tag. Matched nodes are patched (attributes, text) and their children
// morphed in turn; old nodes nobody matched are removed; new nodes are inserted and bound (xon.binder.mount).
// What the reader controls is not overwritten: the value / checked state of the field that has focus, the
// open state of <details> and <dialog>. data-morph="keep" leaves an element and everything inside as it is.
(function () {
	'use strict';
	window.xon.part('morph', function (xon) {
		var doc = document;
		var KEEP_ATTR = { 'data-binded': 1, 'data-bindedd': 1, 'data-binded2': 1, 'aria-busy': 1 };

		function keyOf(node) {
			if (node.nodeType !== 1) return null;
			var k = node.getAttribute('data-key');
			if (k === null || k === '') k = node.id ? '#' + node.id : null;
			return k === null ? null : node.localName + '\u0000' + k;
		}
		function same(a, b) {
			return a.nodeType === b.nodeType && (a.nodeType !== 1 || a.localName === b.localName);
		}

		/** attributes and form state of a <- b; true when the data-xon attribute changed (the element is bound again) */
		function attributes(a, b) {
			var i, name, rebind = false, focused = a === doc.activeElement;
			for (i = a.attributes.length - 1; i >= 0; i--) {
				name = a.attributes[i].name;
				if (!b.hasAttribute(name) && !KEEP_ATTR[name] && !(name === 'open' && /^(DETAILS|DIALOG)$/.test(a.tagName))) a.removeAttribute(name);
			}
			for (i = 0; i < b.attributes.length; i++) {
				name = b.attributes[i].name;
				var value = b.attributes[i].value;
				if (name === 'open' && /^(DETAILS|DIALOG)$/.test(a.tagName)) continue;
				if (a.getAttribute(name) === value) continue;
				a.setAttribute(name, value);
				if (name === 'data-xon') rebind = true;
				if (name === 'value' && 'value' in a && !focused) a.value = value;
			}
			if (!focused && (a.type === 'checkbox' || a.type === 'radio')) a.checked = b.hasAttribute('checked');
			if (!focused && a.tagName === 'OPTION') a.selected = b.hasAttribute('selected');
			return rebind;
		}

		function node(a, b, added) {
			if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
			if (a.getAttribute('data-morph') === 'keep') return;
			var rebind = attributes(a, b);
			if (a.tagName === 'TEXTAREA') {
				if (a !== doc.activeElement && a.value !== b.value) a.value = b.value;
				return;
			}
			children(a, b, added);
			if (rebind) xon.binder.parse(a);
		}

		/** morph the children of the live element `parent` into those of `next` (a fragment or an element) */
		function children(parent, next, added) {
			var old = [], keyed = new Map(), i, n, k;
			for (n = parent.firstChild; n; n = n.nextSibling) {
				old.push(n);
				k = keyOf(n);
				if (k !== null && !keyed.has(k)) keyed.set(k, n);
			}
			var used = new Set(), cursor = 0, before = parent.firstChild;
			var fresh = Array.prototype.slice.call(next.childNodes);
			for (i = 0; i < fresh.length; i++) {
				var b = fresh[i], match = null;
				k = keyOf(b);
				if (k !== null) {
					match = keyed.get(k) || null;
					if (match && used.has(match)) match = null;
				} else {
					// the next old node of the same kind that is not keyed (a short look ahead keeps an insert cheap)
					for (var j = cursor, end = Math.min(old.length, cursor + 8); j < end; j++) {
						var o = old[j];
						if (used.has(o) || keyOf(o) !== null) continue;
						if (same(o, b)) { match = o; cursor = j + 1; break; }
					}
				}
				if (match) {
					used.add(match);
					if (match !== before) parent.insertBefore(match, before); // a move: only when the order changed
					else before = before.nextSibling;
					node(match, b, added);
				} else {
					parent.insertBefore(b, before);
					if (b.nodeType === 1) added.push(b);
				}
			}
			for (i = 0; i < old.length; i++) {
				if (used.has(old[i]) || old[i].parentNode !== parent) continue;
				parent.removeChild(old[i]);
			}
		}

		function morph(el, content, options) {
			if (!el || el.nodeType !== 1) return [];
			options = options || {};
			if (typeof content === 'string') content = xon.security.sanitize(content, options.level === 'strict' ? 'strict' : 'template');
			if (!content) return [];
			// a single Node that is not a fragment: its children are the new content of el when it has el's tag, else it is the content
			if (content.nodeType === 1 && content.localName === el.localName && content.nodeName !== '#document-fragment') {
				var box = doc.createDocumentFragment();
				while (content.firstChild) box.appendChild(content.firstChild);
				content = box;
			} else if (content.nodeType !== 11) {
				var one = doc.createDocumentFragment();
				one.appendChild(content);
				content = one;
			}
			var added = [];
			children(el, content, added);
			for (var i = 0; i < added.length; i++) if (added[i].isConnected) xon.binder.mount(added[i]);
			el.dispatchEvent(new window.CustomEvent('xon:morphed', { bubbles: true, detail: { target: el, added: added.length } }));
			return added;
		}

		/**
		 * Make the live node `a` equal to the freshly rendered node `b` WITHOUT replacing it:
		 * text and attributes are patched in place, so the element keeps its identity, its
		 * focus, what the user typed and its scroll position. false = the two are too
		 * different to patch (other tag / other node type). activeEl: document.activeElement (read once per row).
		 * The list engine (data-each rows of the markup form - a row with raw HTML, CSS or an XON attribute with blanks)
		 * uses it for a row whose values changed.
		 */
		function patch(a, b, activeEl) {
			if (a.nodeType !== b.nodeType) return false;
			if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return true; }
			if (a.localName !== b.localName) return false;
			var i, name, rebind = false, focused = a === activeEl, at = a.attributes, bt = b.attributes;
			for (i = 0; i < bt.length; i++) {
				name = bt[i].name;
				var value = bt[i].value;
				if (a.getAttribute(name) === value) continue;
				a.setAttribute(name, value);
				if (name === 'data-xon') rebind = true;
				// a form field shows its property, not its attribute; what the user is typing wins
				if (name === 'value' && 'value' in a && !focused) a.value = value;
			}
			// attributes b does not have: only when a has more than b now
			if (at.length > bt.length) for (i = at.length - 1; i >= 0; i--) {
				name = at[i].name;
				if (!b.hasAttribute(name) && name !== 'data-binded' && name !== 'data-bindedd' && name !== 'data-binded2' && name !== 'aria-busy') a.removeAttribute(name);
			}
			if (a.localName === 'input' && !focused && (a.type === 'checkbox' || a.type === 'radio')) a.checked = b.hasAttribute('checked');
			if (a.childNodes.length !== b.childNodes.length) {
				var bc = [].slice.call(b.childNodes);
				a.textContent = '';
				for (i = 0; i < bc.length; i++) a.appendChild(bc[i]);
				xon.binder.mount(a, false);
			} else {
				for (var x = a.firstChild, y = b.firstChild, nx, ny; x; x = nx, y = ny) {
					nx = x.nextSibling; ny = y.nextSibling;
					if (patch(x, y, activeEl)) continue;
					a.replaceChild(y, x);
					if (y.nodeType === 1) xon.binder.mount(y);
				}
			}
			if (rebind) xon.binder.parse(a);
			return true;
		}

		return { morph: morph, apply: morph, patch: patch };
	});
})();
