/*! XON 2.1.2 part: lint | MIT */
// The checks behind xon.validate(), tools/lint.js and the test helpers: HTML validity (a strict,
// documented SUBSET - this is not the W3C validator), static accessibility checks (no rendering:
// colour contrast is out of scope) and the XON rules. ONE dependency-free file:
//   - browser: a part.  xon.validate(markupOrElement)  ->  xon.part('lint')  ->  lint.check(...)
//   - node:    const checks = require('./parts/xon.lint.js')   (the command line: node tools/lint.js page.html)
// A markup STRING is read by the tolerant tokenizer below. It is never handed to the browser's
// HTML parser and never inserted anywhere, so nothing in it can load or run.
// Every finding: { rule, level: 'error' | 'warning', message, fix, where } - where is
// { line, column, snippet } for a string and the element itself for a live element.
// A deliberate counter-example is skipped with a comment right before its element:
//   <!-- xon-lint-ignore -->                    every finding of the next element and what is inside it
//   <!-- xon-lint-ignore xon/write-token -->    only these rules (a rule, or a group: html, a11y, xon)
(function (factory) {
	'use strict';
	var lib = factory();
	if (typeof module === 'object' && module && module.exports) module.exports = lib;
	if (typeof window !== 'undefined' && window.xon && typeof window.xon.part === 'function') {
		window.xon.part('lint', function (xon) { lib.core = xon; return lib; });
	}
})(function () {
	'use strict';
	var lib = { core: null };
	var words = function (s) { var o = Object.create(null); s.split(' ').forEach(function (w) { if (w) o[w] = 1; }); return o; };

	// ------------------------------------------------------------------ tables: HTML
	var VOID = words('area base br col embed hr img input link meta source track wbr');
	var RAW = words('script style textarea title');
	var OPTIONAL_END = words('li dt dd p option optgroup tr td th thead tbody tfoot colgroup caption html head body rt rp');
	var P_CLOSERS = words('address article aside blockquote details dialog div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr main menu nav ol p pre search section table ul');
	var ROWS = 'tr td th', SECTIONS = 'thead tbody tfoot ' + ROWS + ' caption colgroup';
	// a start tag closes these elements when one of them is the open element
	var IMPLIED = {
		li: 'li p', dt: 'dt dd p', dd: 'dt dd p', tr: ROWS + ' p caption colgroup', td: 'td th p', th: 'td th p',
		thead: SECTIONS + ' p', tbody: SECTIONS + ' p', tfoot: SECTIONS + ' p', caption: 'caption colgroup', colgroup: 'caption colgroup',
		option: 'option', optgroup: 'option optgroup', rt: 'rt rp', rp: 'rt rp', body: 'head'
	};
	Object.keys(IMPLIED).forEach(function (k) { IMPLIED[k] = words(IMPLIED[k]); });
	var GLOBAL = words('accesskey autocapitalize autocorrect autofocus class contenteditable dir draggable enterkeyhint hidden id inert inputmode is itemid itemprop itemref itemscope itemtype lang nonce part popover role slot spellcheck style tabindex title translate writingsuggestions xmlns');
	var FORM_ATTRS = ' disabled form name', SUBMIT_ATTRS = ' formaction formenctype formmethod formnovalidate formtarget popovertarget popovertargetaction', LINK_ATTRS = 'href target download ping rel referrerpolicy', SIZE = ' width height', MEDIA = 'src crossorigin preload autoplay loop muted controls';
	// element -> its own attributes ('' = global attributes only)
	var ELEMENTS = {
		a: LINK_ATTRS + ' hreflang type', area: LINK_ATTRS + ' alt coords shape', audio: MEDIA, base: 'href target', blockquote: 'cite', q: 'cite',
		button: 'type value command commandfor' + FORM_ATTRS + SUBMIT_ATTRS, canvas: SIZE, col: 'span', colgroup: 'span', data: 'value', del: 'cite datetime', ins: 'cite datetime',
		details: 'open name', dialog: 'open closedby', embed: 'src type' + SIZE, fieldset: FORM_ATTRS, form: 'accept-charset action autocomplete enctype method name novalidate target rel',
		iframe: 'src srcdoc name sandbox allow allowfullscreen referrerpolicy loading' + SIZE, img: 'alt src srcset sizes crossorigin usemap ismap referrerpolicy decoding loading fetchpriority' + SIZE,
		input: 'accept alt autocomplete capture checked dirname list max maxlength min minlength multiple pattern placeholder readonly required size src step type value' + SIZE + FORM_ATTRS + SUBMIT_ATTRS,
		label: 'for', li: 'value', link: 'href crossorigin rel media integrity hreflang type referrerpolicy sizes imagesrcset imagesizes as blocking color disabled fetchpriority', map: 'name',
		meta: 'name http-equiv content charset media property', meter: 'value min max low high optimum', object: 'data type name form' + SIZE, ol: 'reversed start type', optgroup: 'disabled label',
		option: 'disabled label selected value', output: 'for form name', progress: 'value max', script: 'src type nomodule async defer crossorigin integrity referrerpolicy blocking fetchpriority',
		select: 'autocomplete multiple required size' + FORM_ATTRS, slot: 'name', source: 'type src srcset sizes media' + SIZE, style: 'media blocking', td: 'colspan rowspan headers', th: 'colspan rowspan headers scope abbr',
		template: 'shadowrootmode shadowrootdelegatesfocus shadowrootclonable shadowrootserializable', textarea: 'autocomplete cols dirname maxlength minlength placeholder readonly required rows wrap' + FORM_ATTRS,
		time: 'datetime', track: 'kind src srclang label default', video: MEDIA + ' poster playsinline' + SIZE
	};
	'abbr address article aside b bdi bdo body br caption cite code datalist dd dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 head header hgroup hr html i kbd legend main mark math menu nav noscript p picture pre rp rt ruby s samp search section small span strong sub summary sup svg table tbody tfoot thead title tr u ul var wbr'
		.split(' ').forEach(function (t) { ELEMENTS[t] = ''; });
	Object.keys(ELEMENTS).forEach(function (t) { ELEMENTS[t] = words(ELEMENTS[t]); });
	var OBSOLETE = words('acronym applet basefont bgsound big blink center dir font frame frameset isindex keygen listing marquee menuitem multicol nextid nobr noembed noframes plaintext rb rtc spacer strike tt xmp');
	var OBSOLETE_FIX = { acronym: '<abbr>', big: 'CSS font-size', center: 'CSS text-align: center', font: 'CSS', strike: '<s> or <del>', tt: '<code> or <kbd>', marquee: 'CSS (and nothing that moves on its own)', blink: 'CSS (and nothing that blinks)', frame: '<iframe> or a normal page', frameset: 'a normal page', dir: '<ul>', nobr: 'CSS white-space: nowrap' };
	// obsolete attribute -> elements ('*' = wherever it appears)
	var OBSOLETE_ATTRS = {
		align: '*', bgcolor: '*', background: '*', valign: '*', cellpadding: '*', cellspacing: '*', border: '*', hspace: '*', vspace: '*', nowrap: '*', frameborder: '*', scrolling: '*', marginwidth: '*', marginheight: '*',
		noshade: '*', compact: '*', language: '*', summary: '*', rev: '*', charset: 'a link script', name: 'a img', clear: 'br', text: 'body', link: 'body', vlink: 'body', alink: 'body', width: 'table td th tr col colgroup hr pre', height: 'table td th tr', size: 'hr', type: 'li ul'
	};
	var BOOLEAN = words('allowfullscreen async autofocus autoplay checked controls default defer disabled formnovalidate inert ismap itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected');
	var ENUMS = {
		'input type': 'button checkbox color date datetime-local email file hidden image month number password radio range reset search submit tel text time url week', 'button type': 'button submit reset',
		'form method': 'get post dialog', '* dir': 'ltr rtl auto', '* loading': 'lazy eager', 'th scope': 'row col rowgroup colgroup', 'textarea wrap': 'soft hard', '* decoding': 'sync async auto',
		'* preload': 'none metadata auto', '* contenteditable': 'true false plaintext-only', '* draggable': 'true false', '* spellcheck': 'true false', '* translate': 'yes no',
		'* inputmode': 'none text decimal numeric tel search email url', '* enterkeyhint': 'enter done go next previous search send', '* popover': 'auto manual hint'
	};
	var INTEGER = words('tabindex colspan rowspan maxlength minlength rows cols span start size');
	var PHRASING_ONLY = words('p span b i em strong small label button h1 h2 h3 h4 h5 h6 code abbr cite q sub sup mark time kbd samp var u s pre legend summary dfn bdi bdo data output');
	var TRANSPARENT = words('a ins del map object video audio canvas noscript slot');
	var BLOCK = words('address article aside blockquote details dialog div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr li main menu nav ol p pre search section table ul');
	// child -> the only parents it may have
	var PARENTS = {
		li: 'ul ol menu', dt: 'dl div', dd: 'dl div', tr: 'table thead tbody tfoot', td: 'tr', th: 'tr', thead: 'table', tbody: 'table', tfoot: 'table', caption: 'table', colgroup: 'table', col: 'colgroup',
		option: 'select datalist optgroup', optgroup: 'select', figcaption: 'figure', legend: 'fieldset', summary: 'details', source: 'picture audio video', track: 'audio video', area: 'map'
	};
	// parent -> the only element children it may have
	var CHILDREN = { ul: 'li', ol: 'li', menu: 'li', table: 'caption colgroup thead tbody tfoot tr', thead: 'tr', tbody: 'tr', tfoot: 'tr', tr: 'td th', select: 'option optgroup hr', dl: 'dt dd div' };
	[PARENTS, CHILDREN, ENUMS].forEach(function (t) { Object.keys(t).forEach(function (k) { t[k] = words(t[k]); }); });
	var LABELABLE = words('button input meter output progress select textarea');
	var ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', times: '×', euro: '€', pound: '£', rarr: '→', larr: '←' };

	// ------------------------------------------------------------------ tables: ARIA 1.2
	var ARIA = words('activedescendant atomic autocomplete busy checked colcount colindex colspan controls current describedby details disabled dropeffect errormessage expanded flowto grabbed haspopup hidden invalid keyshortcuts label labelledby level live modal multiline multiselectable orientation owns placeholder posinset pressed readonly relevant required roledescription rowcount rowindex rowspan selected setsize sort valuemax valuemin valuenow valuetext');
	var ARIA_REFS = words('activedescendant controls describedby details errormessage flowto labelledby owns');
	var TF = 'true false', ARIA_VALUES = {
		atomic: TF, busy: TF, disabled: TF, hidden: TF + ' undefined', modal: TF, multiline: TF, multiselectable: TF, readonly: TF, required: TF, expanded: TF + ' undefined', selected: TF + ' undefined', grabbed: TF + ' undefined',
		checked: TF + ' mixed undefined', pressed: TF + ' mixed undefined', current: TF + ' page step location date time', live: 'off polite assertive', haspopup: TF + ' menu listbox tree grid dialog',
		invalid: TF + ' grammar spelling', orientation: 'horizontal vertical undefined', autocomplete: 'inline list both none', sort: 'ascending descending none other'
	};
	Object.keys(ARIA_VALUES).forEach(function (k) { ARIA_VALUES[k] = words(ARIA_VALUES[k]); });
	var ROLES = words('alert alertdialog application article banner blockquote button caption cell checkbox code columnheader combobox complementary contentinfo definition deletion dialog directory document emphasis feed figure form generic grid gridcell group heading img insertion link list listbox listitem log main marquee math menu menubar menuitem menuitemcheckbox menuitemradio meter navigation none note option paragraph presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton status strong subscript superscript switch tab table tablist tabpanel term textbox time timer toolbar tooltip tree treegrid treeitem');
	var ABSTRACT_ROLES = words('command composite input landmark range roletype section sectionhead select structure widget window');
	var INTERACTIVE_ROLES = words('button link checkbox menuitem menuitemcheckbox menuitemradio option radio switch tab treeitem combobox slider spinbutton textbox searchbox gridcell');
	var ROLE_PARENT = { tab: 'tablist', option: 'listbox group', menuitem: 'menu menubar group', menuitemcheckbox: 'menu menubar group', menuitemradio: 'menu menubar group', listitem: 'list group', row: 'table grid treegrid rowgroup', treeitem: 'tree group' };
	var ROLE_CHILD = { tablist: 'tab', listbox: 'option group', menu: 'menuitem menuitemcheckbox menuitemradio group', menubar: 'menuitem menuitemcheckbox menuitemradio group', list: 'listitem', tree: 'treeitem group' };
	[ROLE_PARENT, ROLE_CHILD].forEach(function (t) { Object.keys(t).forEach(function (k) { t[k] = words(t[k]); }); });
	var LANDMARKS = { nav: 'navigation', aside: 'complementary', main: 'main', search: 'search' };

	// ------------------------------------------------------------------ tables: XON
	// the plain words of the core: name=kind[@elements]. docs/vocabulary/core.json is the full description
	// (tests/unit/tools.test.js keeps the two in step); a vocabulary passed to checkXon() adds to this list.
	var CORE_WORDS = 'toggle=id show=id hide=id open=id close=id tabs=none tab=id load=url every=time when-visible=none load-into=id instant=none show-result-in=id@form text=condition model=store-path@input,select,textarea each=store-path each-key=name if=condition wait=number once=none key=text confirm=text ' +
		// attributes of the optional parts (xon.triggers) and of the core's own machinery
		'virtual live offline table enter leave move rule step error-in optimistic sortable xon xon-boost xon-key xon-route xon-layout xon-words';
	// known, but never offered as "did you mean": what the core writes itself and the settings of its own <script> tag
	var QUIET_WORDS = words('xon-state xon-status path allow trust debug parts autoinit tablist binded bindedd command commands query queries require');
	var COMMON_DATA = words('id ids test testid name value type index url src href target action role state theme label title item items list row col tag date time size mode lang kind sort page user count total price');
	var EVENTS = words('click dblclick input change submit reset keydown keyup keypress focus blur focusin focusout mouseenter mouseleave mouseover mouseout mousedown mouseup mousemove pointerdown pointerup pointermove scroll wheel touchstart touchend touchmove load error toggle invalid contextmenu drop dragstart dragend dragover paste copy cut select');
	var BOOTSTRAP = words('tab pill collapse dropdown modal tooltip popover button buttons offcanvas list');
	var CLICK_WORDS = ['data-on-click', 'data-toggle', 'data-show', 'data-hide', 'data-open', 'data-close', 'data-tab', 'onclick'];
	var MODIFIERS = words('prevent stop once self passive capture outside window document confirm debounce throttle ctrl alt shift meta');
	var KEY_MODIFIERS = words('enter esc escape space tab up down left right delete backspace');
	var XON_ID = /^[A-Za-z][\w:.-]*$/, XON_NAME = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/, XON_URL = /^[\w\/.-]+(?:\?[\w\-.%=&+,;:@\/]*)?$/, XON_WORD = /^[A-Za-z_:][\w:.-]*$/, XON_TIME = /^(\d+(?:\.\d+)?)(ms|s|m)?$/;
	var CODES = { parse: 851, 'unknown-word': 852, 'target-id': 853, 'handler-name': 854, 'write-token': 855, 'form-action': 856, 'each-row': 857, 'component-name': 858, value: 859, element: 860, modifier: 861, needs: 862, 'inline-handler': 863, 'parser-missing': 864 };

	// ------------------------------------------------------------------ the tolerant HTML reader
	function decode(text) {
		if (text.indexOf('&') < 0) return text;
		return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, function (all, name) {
			if (name.charAt(0) === '#') {
				var n = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
				try { return String.fromCodePoint(n); } catch (e) { return all; }
			}
			return ENTITIES[name] || ENTITIES[name.toLowerCase()] || all;
		});
	}
	/** "xon-lint-ignore [rules]" in a comment -> the list of rules ([] = all), else what was pending */
	function ignoreRules(comment, pending) {
		var m = /^\s*xon-lint-ignore(?:\s+([\s\S]*?))?\s*$/.exec(String(comment));
		return m ? (m[1] ? m[1].split(/[\s,]+/).filter(Boolean) : []) : pending;
	}
	/** is this finding switched off by a <!-- xon-lint-ignore --> on its element or one around it? */
	function ignored(node, rule) {
		for (var p = node; p && p.tag !== '#root'; p = p.parent) {
			if (!p.ignore) continue;
			if (!p.ignore.length) return true;
			for (var i = 0; i < p.ignore.length; i++) if (rule === p.ignore[i] || rule.indexOf(p.ignore[i] + '/') === 0) return true;
		}
		return false;
	}
	function makeNode(tag, parent) {
		var node = { tag: tag, attrs: Object.create(null), list: [], kids: [], parent: parent || null, foreign: false, tpl: false };
		if (parent) {
			parent.kids.push(node);
			node.tpl = parent.tpl || parent.tag === 'template';
			node.foreign = tag === 'svg' || tag === 'math' || (parent.foreign && parent.tag !== 'foreignobject');
		}
		return node;
	}
	function addText(parent, text) { if (text) parent.kids.push({ tag: '#text', text: text, parent: parent }); }

	/**
	 * Markup text -> { root, problems: [finding], doctype, src, at(offset) }. Tolerant: it never throws and
	 * never gives up; what it cannot make sense of becomes a finding (html/syntax, html/unclosed, ...).
	 */
	function parseHTML(src) {
		src = String(src);
		var root = makeNode('#root'), cur = root, out = { root: root, problems: [], doctype: false, src: src }, n = src.length, pos = 0, starts = [0], i;
		for (i = src.indexOf('\n'); i > -1; i = src.indexOf('\n', i + 1)) starts.push(i + 1);
		var at = out.at = function (offset) {
			var lo = 0, hi = starts.length - 1;
			while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
			return { line: lo + 1, column: offset - starts[lo] + 1 };
		};
		var problem = function (rule, offset, message, fix, node) {
			var p = at(offset);
			out.problems.push({ rule: 'html/' + rule, level: rule === 'self-closing' ? 'warning' : 'error', message: message, fix: fix, where: { line: p.line, column: p.column, snippet: snip(src, offset) }, order: offset, node: node || (cur !== root ? cur : null) });
		};
		var pop = function () { cur = cur.parent || root; };
		var ignoreNext = null; // the rules of a <!-- xon-lint-ignore --> comment, for the next element
		var lineOf = function (node) { return at(node.start).line; };

		while (pos < n) {
			var lt = src.indexOf('<', pos);
			if (lt < 0) { addText(cur, decode(src.slice(pos))); break; }
			if (lt > pos) addText(cur, decode(src.slice(pos, lt)));
			pos = lt;
			var next = src.charAt(lt + 1), end;
			if (src.substr(lt, 4) === '<!--') {
				end = src.indexOf('-->', lt + 4);
				if (end < 0) { problem('syntax', lt, 'this comment is never closed', 'end the comment with -->'); break; }
				ignoreNext = ignoreRules(src.slice(lt + 4, end), ignoreNext);
				pos = end + 3;
				continue;
			}
			if (src.substr(lt, 9) === '<![CDATA[') {
				end = src.indexOf(']]>', lt + 9);
				if (end < 0) end = n;
				if (cur.foreign) addText(cur, src.slice(lt + 9, end));      // real CDATA only inside <svg> / <math>; elsewhere HTML reads it as a comment
				pos = Math.min(n, end + 3);
				continue;
			}
			if (next === '!' || next === '?') {
				end = src.indexOf('>', lt);
				if (/^<!doctype/i.test(src.substr(lt, 9))) out.doctype = true;
				pos = end < 0 ? n : end + 1;
				continue;
			}
			if (next === '/') {
				end = src.indexOf('>', lt);
				var name = (end < 0 ? src.slice(lt + 2) : src.slice(lt + 2, end)).trim().split(/\s/)[0].toLowerCase();
				pos = end < 0 ? n : end + 1;
				if (!/^[a-z]/.test(name)) continue;
				closeTag(name, lt);
				continue;
			}
			if (!/[A-Za-z]/.test(next)) { addText(cur, '<'); pos = lt + 1; continue; }
			startTag(lt);
		}
		for (; cur !== root; pop()) {
			if (!OPTIONAL_END[cur.tag]) problem('unclosed', cur.start, '<' + cur.tag + '> is never closed', 'add </' + cur.tag + '> where the element ends', cur);
		}
		return out;

		function closeTag(name, offset) {
			if (VOID[name] && !cur.foreign) { problem('stray-end-tag', offset, '</' + name + '> - <' + name + '> has no end tag', 'remove </' + name + '>'); return; }
			var open = cur;
			while (open !== root && open.tag !== name) open = open.parent;
			if (open === root) {
				var by = name === 'p' && cur.closedP;
				problem('stray-end-tag', offset, by ? '</p> has no open <p>: the <p> ended where the <' + by.tag + '> on line ' + lineOf(by) + ' started, because a <p> cannot contain a <' + by.tag + '>' : '</' + name + '> closes nothing: there is no open <' + name + '> here',
					by ? 'use a <div> instead of the <p>, or move the <' + by.tag + '> out of it' : 'remove </' + name + '>, or add the missing <' + name + '> before it');
				return;
			}
			for (; cur !== open; pop()) {
				if (!OPTIONAL_END[cur.tag]) problem('unclosed', cur.start, '<' + cur.tag + '> is not closed before </' + name + '> on line ' + at(offset).line, 'add </' + cur.tag + '> before </' + name + '> (tags must close in the opposite order they opened)', cur);
			}
			pop();
		}

		function startTag(lt) {
			var m = /^<([A-Za-z][^\s\/>]*)/.exec(src.slice(lt, lt + 80)), tag = m[1].toLowerCase(), p = lt + m[0].length, selfClosing = false, closed = false;
			var foreign = cur.foreign && cur.tag !== 'foreignobject';
			if (!foreign) {
				var implied = IMPLIED[tag], closesP = P_CLOSERS[tag];
				while (cur !== root && ((implied && implied[cur.tag]) || (closesP && cur.tag === 'p'))) {
					var wasP = cur.tag === 'p' && tag !== 'p';
					pop();
					if (wasP) cur.closedP = { tag: tag, start: lt };
				}
			}
			var node = makeNode(tag, cur);
			node.start = lt;
			if (ignoreNext) { node.ignore = ignoreNext; ignoreNext = null; }
			if (cur.closedP && cur.closedP.start === lt) cur.closedP = node;
			while (p < n) {
				while (p < n && /\s/.test(src.charAt(p))) p++;
				var c = src.charAt(p);
				if (c === '>') { closed = true; p++; break; }
				if (c === '/') { selfClosing = src.charAt(p + 1) === '>'; p++; continue; }
				if (c === '<') break;                                           // "<div <p>": the tag was never finished
				var s = p;
				while (p < n && !/[\s\/>=]/.test(src.charAt(p))) p++;
				if (p === s) { p++; continue; }
				var attr = src.slice(s, p).toLowerCase(), value = '', q = p;
				while (q < n && /\s/.test(src.charAt(q))) q++;
				if (src.charAt(q) === '=') {
					q++;
					while (q < n && /\s/.test(src.charAt(q))) q++;
					var quote = src.charAt(q);
					if (quote === '"' || quote === "'") {
						var e = src.indexOf(quote, q + 1);
						if (e < 0) { problem('syntax', s, 'the value of ' + attr + ' starts with ' + quote + ' and never ends', 'add the closing ' + quote); e = n; }
						value = src.slice(q + 1, e);
						p = Math.min(n, e + 1);
					} else {
						var v = q;
						while (q < n && !/[\s>]/.test(src.charAt(q))) q++;
						value = src.slice(v, q);
						p = q;
					}
				}
				if (attr in node.attrs) problem('duplicate-attribute', s, 'the attribute ' + attr + ' is written twice on this <' + tag + '> (the browser keeps only the first)', 'keep one ' + attr, node);
				else { node.attrs[attr] = decode(value); node.list.push({ name: attr, value: node.attrs[attr], offset: s }); }
			}
			node.end = p;
			if (!closed) problem('syntax', lt, '<' + tag + ' is never finished', 'end the tag with >', node);
			if (foreign || node.foreign) { if (!selfClosing) cur = node; pos = p; return; }
			if (VOID[tag]) { pos = p; return; }
			if (selfClosing) problem('self-closing', lt, '<' + tag + '/> does not close the element in HTML: everything after it lands inside it', 'write <' + tag + '></' + tag + '>', node);
			if (RAW[tag]) {
				var re = new RegExp('</' + tag + '[\\s/>]', 'i'), found = re.exec(src.slice(p));
				if (!found) { problem('unclosed', lt, '<' + tag + '> is never closed', 'add </' + tag + '>', node); addText(node, src.slice(p)); pos = n; return; }
				addText(node, tag === 'script' || tag === 'style' ? src.slice(p, p + found.index) : decode(src.slice(p, p + found.index)));
				var gt = src.indexOf('>', p + found.index);
				pos = gt < 0 ? n : gt + 1;
				return;
			}
			cur = node;
			pos = p;
		}
	}
	function snip(src, offset) {
		var end = src.indexOf('>', offset), text = src.slice(offset, end < 0 || end - offset > 140 ? offset + 140 : end + 1);
		return text.replace(/\s+/g, ' ');
	}

	/** A live element (or document) -> the same tree, each node keeping its element in .el. Nothing is changed. */
	function fromDOM(top) {
		var root = makeNode('#root');
		var copy = function (el, parent) {
			var node = makeNode(String(el.localName || el.nodeName).toLowerCase(), parent), i;
			node.el = el;
			node.foreign = !!el.namespaceURI && el.namespaceURI !== 'http://www.w3.org/1999/xhtml';
			for (i = 0; i < el.attributes.length; i++) { node.attrs[el.attributes[i].name] = el.attributes[i].value; node.list.push({ name: el.attributes[i].name, value: el.attributes[i].value }); }
			var kids = (node.tag === 'template' && el.content ? el.content : el).childNodes, pending = null;
			for (i = 0; i < kids.length; i++) {
				if (kids[i].nodeType === 1) { var k = copy(kids[i], node); if (pending) { k.ignore = pending; pending = null; } }
				else if (kids[i].nodeType === 3) addText(node, kids[i].nodeValue);
				else if (kids[i].nodeType === 8) pending = ignoreRules(kids[i].nodeValue, pending);
			}
			return node;
		};
		copy(top.nodeType === 9 ? top.documentElement : top, root);
		return { root: root, problems: [], doctype: top.nodeType === 9 ? !!top.doctype : !!(top.ownerDocument && top.ownerDocument.doctype), src: null, live: true, doc: top.nodeType === 9 ? top : (top.isConnected ? top.ownerDocument : null) };
	}

	// ------------------------------------------------------------------ the prepared input all checks share
	function prepare(input, options) {
		if (input && input.prepared === lib) return input;
		options = options || {};
		var isNode = !!input && typeof input === 'object' && (input.nodeType === 1 || input.nodeType === 9);
		if (typeof input !== 'string' && !isNode) throw new Error('XON850: the checks need markup text or an element, like xon.validate(\'<button data-toggle="menu">Menu</button>\') - got ' + (input === null ? 'null' : typeof input));
		var c = isNode ? fromDOM(input) : parseHTML(input);
		c.prepared = lib;
		c.all = [];
		c.ids = Object.create(null);
		c.labels = Object.create(null);
		var visit = function (node) {
			for (var i = 0; i < node.kids.length; i++) {
				var k = node.kids[i];
				if (k.tag === '#text') continue;
				k.order = c.all.length;
				c.all.push(k);
				if (k.attrs.id) (c.ids[k.attrs.id] || (c.ids[k.attrs.id] = [])).push(k);
				if (k.tag === 'label' && k.attrs['for']) (c.labels[k.attrs['for']] || (c.labels[k.attrs['for']] = [])).push(k);
				visit(k);
			}
		};
		visit(c.root);
		var first = c.all[0];
		c.full = options.fragment === true ? false : (options.fragment === false ? true : (c.doctype && !c.live) || (!!first && first.tag === 'html' && (!c.live || input.nodeType === 9 || input === input.ownerDocument.documentElement)));
		c.html = first && first.tag === 'html' ? first : null;
		// an id outside the checked part of a live page still exists
		c.hasId = function (id) { return !!c.ids[id] || (!!c.doc && !!c.doc.getElementById(id)); };
		return c;
	}
	function finding(c, out, rule, level, node, message, fix, attr, dup) {
		var f = { rule: rule, level: level, message: message, fix: fix, where: null };
		if (rule.indexOf('xon/') === 0 && CODES[rule.slice(4)]) f.code = 'XON' + CODES[rule.slice(4)];
		if (node && node.el) { f.where = node.el; f.element = node.el; }
		else if (node && c.src !== null) {
			var offset = node.start, i;
			if (attr) for (i = 0; i < node.list.length; i++) if (node.list[i].name === attr) offset = node.list[i].offset;
			var p = c.at(offset);
			f.where = { line: p.line, column: p.column, snippet: snip(c.src, node.start) };
		} else f.where = c.live ? (c.all[0] ? c.all[0].el : null) : { line: 1, column: 1, snippet: '' };
		Object.defineProperty(f, 'key', { value: (node ? node.order : -1) + ':' + (dup || rule + ':' + (attr || '') + ':' + message) });
		Object.defineProperty(f, 'node', { value: node || null });
		Object.defineProperty(f, 'order', { value: node ? (c.src !== null ? node.start + (attr ? 0.5 : 0) : node.order) : -1 });
		out.push(f);
		return f;
	}
	function finish(c, list, syntax) {
		if (syntax) c.problems.forEach(function (p) {
			var f = { rule: p.rule, level: p.level, message: p.message, fix: p.fix, where: p.where };
			Object.defineProperty(f, 'key', { value: 's' + p.order + p.rule });
			Object.defineProperty(f, 'order', { value: p.order });
			Object.defineProperty(f, 'node', { value: p.node || null });
			list.push(f);
		});
		var seen = Object.create(null);
		return list.filter(function (f) { if (seen[f.key] || (f.node && ignored(f.node, f.rule))) return false; seen[f.key] = 1; return true; })
			.map(function (f, i) { return [f, i]; }).sort(function (a, b) { return a[0].order - b[0].order || a[1] - b[1]; }).map(function (x) { return x[0]; });
	}

	// ------------------------------------------------------------------ small helpers on the tree
	var dynamic = function (v) { return typeof v === 'string' && v.indexOf('{') > -1; };
	var has = function (node, name) { return name in node.attrs; };
	var custom = function (tag) { return tag.indexOf('-') > 0; };
	function up(node, test) { for (var p = node.parent; p && p.tag !== '#root'; p = p.parent) if (test(p)) return p; return null; }
	function inside(node, tags) { return up(node, function (p) { return !!tags[p.tag]; }); }
	function elements(node) { return node.kids.filter(function (k) { return k.tag !== '#text'; }); }
	function some(node, test) {
		for (var i = 0; i < node.kids.length; i++) { var k = node.kids[i]; if (k.tag !== '#text' && (test(k) || some(k, test))) return true; }
		return false;
	}
	function roleOf(node) { return String(node.attrs.role || '').trim().split(/\s+/)[0].toLowerCase(); }
	/** content XON fills in later counts as content (an EMPTY container with a role is filled by a script: not reported) */
	function filled(node) {
		var a = node.attrs;
		return has(node, 'data-text') || has(node, 'data-each') || has(node, 'data-load') || has(node, 'data-live') || /(^|\s):(text|html|each)\(|(^|\s)[#%]|~>\(this\)/.test(a['data-xon'] || '');
	}
	/** the text a screen reader would get out of the content (static: what XON fills in later reads as "{...}") */
	function textOf(node, c) {
		if (node.tag === '#text') return node.text;
		var a = node.attrs;
		if (a['aria-hidden'] === 'true' || node.tag === 'script' || node.tag === 'style' || node.tag === 'template') return '';
		if (a['aria-label'] && a['aria-label'].trim()) return a['aria-label'];
		if (node.tag === 'img' || (node.tag === 'input' && a.type === 'image')) return a.alt || '';
		if (filled(node) || custom(node.tag)) return '{...}';
		var text = '';
		for (var i = 0; i < node.kids.length; i++) text += textOf(node.kids[i], c) + ' ';
		if (!text.trim() && a.title && node.tag !== 'html') text = a.title;
		return text;
	}
	function refText(node, c, attr) {
		var text = '';
		String(node.attrs[attr] || '').split(/\s+/).forEach(function (id) {
			if (!id) return;
			if (c.ids[id]) text += textOf(c.ids[id][0], c) + ' ';
			else if (c.doc && c.doc.getElementById(id)) text += c.doc.getElementById(id).textContent + ' ';
		});
		return text;
	}
	/** the accessible name, as far as markup alone can tell ('' = none) */
	function nameOf(node, c, content) {
		var a = node.attrs, text = '';
		if (dynamic(a['aria-label']) || dynamic(a['aria-labelledby']) || dynamic(a.title) || has(node, 'data-attr-aria-label') || has(node, 'data-attr-title') || /:attr\((aria-label|title)\b/.test(a['data-xon'] || '')) return '{...}';
		if (a['aria-labelledby']) text = refText(node, c, 'aria-labelledby');
		if (!text.trim() && a['aria-label']) text = a['aria-label'];
		if (!text.trim() && LABELABLE[node.tag]) {
			if (node.el && node.el.labels && node.el.labels.length) text = node.el.labels[0].textContent + ' ';
			if (a.id && c.labels[a.id]) text += textOf(c.labels[a.id][0], c);
			var wrap = up(node, function (p) { return p.tag === 'label'; });
			if (wrap) text += textOf(wrap, c);
			if (node.tag === 'input' && /^(submit|reset)$/i.test(a.type || '')) text += a.value === undefined ? a.type : a.value;
			if (node.tag === 'input' && /^button$/i.test(a.type || '')) text += a.value || '';
			if (node.tag === 'input' && /^image$/i.test(a.type || '')) text += a.alt || '';
		}
		if (!text.trim() && content) for (var i = 0; i < node.kids.length; i++) text += textOf(node.kids[i], c) + ' ';
		if (!text.trim() && content && filled(node)) text = '{...}';
		if (!text.trim() && a.title) text = a.title;
		return text.replace(/\s+/g, ' ').trim();
	}
	/** edit distance where swapping two neighbours counts as one step; gives up above max */
	function distance(a, b, max) {
		if (Math.abs(a.length - b.length) > max) return max + 1;
		var prev2 = null, prev = [], row, i, j;
		for (j = 0; j <= b.length; j++) prev[j] = j;
		for (i = 1; i <= a.length; i++) {
			row = [i];
			for (j = 1; j <= b.length; j++) {
				var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
				row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
				if (prev2 && i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) row[j] = Math.min(row[j], prev2[j - 2] + 1);
			}
			prev2 = prev; prev = row;
		}
		return prev[b.length];
	}
	function nearest(word, table, max) {
		var best = null, bestD = max + 1;
		for (var k in table) { var d = distance(word, k, max); if (d < bestD) { bestD = d; best = k; } }
		return best;
	}
	/** does a click on this element do something? -> the attribute that says so, or null */
	function clickBehaviour(node) {
		for (var i = 0; i < CLICK_WORDS.length; i++) if (has(node, CLICK_WORDS[i])) return CLICK_WORDS[i];
		var m = /(?:^|\s)@(?:click|dblclick)(?:\.[\w-]+(?:\([^)]*\))?)*(.?.?)/.exec(node.attrs['data-xon'] || '');
		return m && m[1] !== '~>' ? 'data-xon="@click..."' : null;
	}
	function nativeInteractive(node) {
		var t = node.tag, a = node.attrs;
		return t === 'button' || t === 'select' || t === 'textarea' || t === 'summary' || (t === 'input' && a.type !== 'hidden') || ((t === 'a' || t === 'area') && has(node, 'href')) || ((t === 'audio' || t === 'video') && has(node, 'controls')) || t === 'iframe' || t === 'embed' || (t === 'details');
	}

	// ------------------------------------------------------------------ 1. HTML validity (a subset)
	function checkHTML(input, options) {
		var c = prepare(input, options), out = [];
		var add = function (rule, node, message, fix, attr, dup, level) { return finding(c, out, 'html/' + rule, level || 'error', node, message, fix, attr, dup); };

		c.all.forEach(function (node) {
			var tag = node.tag, a = node.attrs, parent = node.parent, ptag = parent.tag, known = ELEMENTS[tag], i;
			if (node.foreign) return;                          // inside <svg> / <math>: names and attributes are not checked
			if (!known && !custom(tag)) {
				if (OBSOLETE[tag]) add('obsolete', node, '<' + tag + '> is obsolete: browsers may drop it', 'use ' + (OBSOLETE_FIX[tag] || 'a current element and CSS') + ' instead');
				else {
					var guess = nearest(tag, ELEMENTS, tag.length > 4 ? 2 : 1);
					add('unknown-element', node, '<' + tag + '> is not an HTML element', (guess ? 'did you mean <' + guess + '>? ' : '') + 'A tag of your own needs a hyphen in its name, like <' + tag + '-box>', null, 'component');
				}
			} else if (custom(tag) && !/^[a-z][a-z0-9._-]*$/.test(tag)) add('unknown-element', node, '<' + tag + '> is not a valid name for a tag of your own', 'start with a letter and use only lower-case letters, digits and hyphens, like <user-card>', null, 'component');

			// attributes
			for (i = 0; i < node.list.length; i++) {
				var name = node.list[i].name, value = node.list[i].value;
				if (name === 'id') {
					if (!value || /\s/.test(value)) add('id', node, value ? 'id="' + value + '" contains a space' : 'the id is empty', 'an id is one word without spaces, like id="main-menu"', 'id');
					else if (!node.tpl && !dynamic(value) && c.ids[value].length > 1 && c.ids[value].filter(function (x) { return !x.tpl; }).indexOf(node) > 0) add('duplicate-id', node, 'id="' + value + '" is used more than once (first on ' + place(c, c.ids[value][0]) + ')', 'give every element its own id; use a class for things that repeat', 'id');
				}
				if (BOOLEAN[name] && (known ? known[name] || GLOBAL[name] : false) && value !== '' && value.toLowerCase() !== name && !dynamic(value)) {
					add('boolean', node, name + '="' + value + '": ' + name + ' is on whenever the attribute is there, whatever its value' + (/^(false|0|no|off)$/i.test(value) ? ' - so this does NOT switch it off' : ''), /^(false|0|no|off)$/i.test(value) ? 'remove the attribute to switch it off' : 'write just ' + name, name);
				}
				if (!known || name.indexOf('data-') === 0 || name.indexOf('aria-') === 0 || /^on[a-z]+$/.test(name) || GLOBAL[name] || known[name]) {
					if (known && INTEGER[name] && !dynamic(value) && !/^-?\d+$/.test(value.trim())) add('attribute-value', node, name + '="' + value + '" is not a whole number', 'write a number, like ' + name + '="' + (name === 'tabindex' ? '0' : '2') + '"', name);
					continue;
				}
				var where = OBSOLETE_ATTRS[name];
				if (where && (where === '*' || (' ' + where + ' ').indexOf(' ' + tag + ' ') > -1)) add('obsolete', node, 'the attribute ' + name + ' on <' + tag + '> is obsolete', name === 'summary' ? 'describe the table in a <caption>' : (name === 'name' ? 'use id instead' : 'use CSS instead'), name);
				else {
					var near = nearest(name, known, 2) || nearest(name, GLOBAL, 2);
					add('unknown-attribute', node, name + ' is not an attribute of <' + tag + '>', (near ? 'did you mean ' + near + '? ' : '') + 'Attributes of your own start with data-, like data-' + name.replace(/[^a-z0-9-]/g, ''), name);
				}
			}
			for (var key in ENUMS) {
				var el = key.split(' ')[0], en = key.split(' ')[1];
				if ((el !== '*' && el !== tag) || !has(node, en) || (el === '*' && !GLOBAL[en] && !(known && known[en]))) continue;
				var ev = a[en].trim().toLowerCase();
				if (dynamic(ev) || ENUMS[key][ev] || (ev === '' && /^(contenteditable|popover|draggable|spellcheck)$/.test(en))) continue;
				add('attribute-value', node, en + '="' + a[en] + '" is not a value ' + en + ' knows on <' + tag + '>', 'use one of: ' + Object.keys(ENUMS[key]).join(', '), en);
			}

			// where an element may stand
			if (tag === 'option' && custom(ptag)) {
				add('parent', node, '<option> is inside <' + ptag + '>: an <option> is only valid inside <select>, <datalist> or <optgroup>', 'put the options in a <datalist> inside the <' + ptag + '>: <' + ptag + '><datalist><option>Paris</option></datalist></' + ptag + '>');
			} else if (PARENTS[tag] && ptag !== 'template' && ptag !== '#root' && !PARENTS[tag][ptag] && !custom(ptag)) {
				add('parent', node, '<' + tag + '> is inside <' + ptag + '>, but it belongs directly inside <' + Object.keys(PARENTS[tag]).join('> or <') + '>', tag === 'li' ? 'wrap the <li> elements in a <ul> (or <ol>)' : 'move it into a <' + Object.keys(PARENTS[tag])[0] + '>');
			} else if (CHILDREN[ptag] && !CHILDREN[ptag][tag] && tag !== 'script' && tag !== 'template' && !PARENTS[tag]) {
				add('children', node, '<' + ptag + '> may only contain <' + Object.keys(CHILDREN[ptag]).join('>, <') + '> directly - not <' + tag + '>', 'put the <' + tag + '> inside a <' + Object.keys(CHILDREN[ptag]).pop() + '>');
			}
			if (BLOCK[tag] || tag === 'li') {
				var holder = parent;
				while (holder && TRANSPARENT[holder.tag]) holder = holder.parent;
				if (holder && PHRASING_ONLY[holder.tag] && !(/^h[1-6]$/.test(tag) && (holder.tag === 'legend' || holder.tag === 'summary'))) {
					add('nesting', node, '<' + tag + '> cannot be inside <' + holder.tag + '>: <' + holder.tag + '> only holds text and inline elements', holder.tag === 'button' || holder.tag === 'label' ? 'use <span> elements inside the <' + holder.tag + '>' : 'use a <div> instead of the <' + holder.tag + '>, or a <span> instead of the <' + tag + '>');
				}
			}
			if (nativeInteractive(node) || tag === 'label') {
				var outer = up(node, function (p) { return p.tag === 'button' || (p.tag === 'a' && has(p, 'href')) || (tag === 'label' && p.tag === 'label'); });
				if (outer && !(tag === 'label' && outer.tag !== 'label')) add('interactive-nesting', node, '<' + tag + '> is inside <' + outer.tag + '>: a control inside a ' + (outer.tag === 'a' ? 'link' : outer.tag) + ' cannot be reached or clicked reliably', 'put them next to each other instead of one inside the other');
			}
			if (tag === 'a' && !has(node, 'href') && up(node, function (p) { return p.tag === 'a'; })) add('interactive-nesting', node, '<a> is inside another <a>', 'put the links next to each other', null, 'a-in-a');

			// required attributes
			if ((tag === 'img' || tag === 'area' && has(node, 'href') || tag === 'input' && String(a.type).toLowerCase() === 'image') && !has(node, 'alt')) add('required-attribute', node, '<' + tag + '> has no alt text', 'add an alt text: alt="what the picture shows" (alt="" if it is only decoration)', null, 'alt');
			if (tag === 'img' && !has(node, 'src') && !has(node, 'srcset') && !has(node, 'data-attr-src') && !/:attr\(src\b/.test(a['data-xon'] || '')) add('required-attribute', node, '<img> has no src', 'add src="/path/to/picture.jpg"');
			if (tag === 'a' && !has(node, 'href')) {
				var extra = ['target', 'download', 'rel', 'hreflang', 'type', 'ping', 'referrerpolicy'].filter(function (x) { return has(node, x); })[0];
				if (extra) add('required-attribute', node, '<a> has ' + extra + ' but no href, so it is not a link', 'add href="/where/it/goes" (or use a <button> when it does something on this page)', extra);
				else if (!has(node, 'data-attr-href') && !/:attr\(href\b/.test(a['data-xon'] || '') && !clickBehaviour(node) && !has(node, 'role')) add('required-attribute', node, '<a> has no href: it is not a link and the keyboard cannot reach it', 'add href="/where/it/goes", or use a <button> when it does something on this page', null, null, 'warning');
			}
			if (tag === 'label') {
				var target = a['for'];
				if (has(node, 'for') && !dynamic(target)) {
					var hit = c.ids[target] ? c.ids[target][0] : null;
					if (!hit && !c.hasId(target)) add('label', node, 'this label points to id="' + target + '", but no element has that id', 'give the field id="' + target + '", or correct the for attribute', 'for');
					else if (hit && !LABELABLE[hit.tag] && !custom(hit.tag)) add('label', node, 'this label points to a <' + hit.tag + '>: a label can only name a form field', 'point for="…" at the <input>, <select> or <textarea>', 'for');
				} else if (!has(node, 'for') && !some(node, function (k) { return !!LABELABLE[k.tag] || custom(k.tag); })) add('label', node, 'this label is not connected to a field', 'add for="the id of the field", or put the field inside the <label>', null, null, 'warning');
			}
			if (tag === 'optgroup' && !has(node, 'label')) add('required-attribute', node, '<optgroup> has no label', 'add label="name of the group"');
		});

		if (c.full) {
			var top = c.html || c.all[0] || null, titles = c.all.filter(function (x) { return x.tag === 'title' && !x.foreign; });
			if (!c.doctype) add('doctype', top, 'the page does not start with <!doctype html>', 'put <!doctype html> on the first line (without it browsers use an old layout mode)', null, null, 'warning');
			if (!c.html || !(c.html.attrs.lang || '').trim()) add('required-attribute', c.html || top, c.html ? '<html> has no lang attribute' : 'the page has no <html lang="…"> element', 'say which language the page is in: <html lang="en">', null, 'lang');
			if (!titles.length || !textOf(titles[0], c).trim()) add('required-attribute', titles[0] || top, 'the page has no <title>', 'add <title>Name of the page</title> inside <head>');
			else if (!inside(titles[0], { head: 1 }) && c.all.some(function (x) { return x.tag === 'head'; })) add('parent', titles[0], '<title> is outside <head>', 'move <title> into <head>');
		}
		return finish(c, out, true);
	}
	function place(c, node) {
		if (c.src === null) return 'an earlier element';
		return 'line ' + c.at(node.start).line;
	}

	// ------------------------------------------------------------------ 2. accessibility (static)
	function checkA11y(input, options) {
		var c = prepare(input, options), out = [];
		var add = function (rule, node, message, fix, attr, dup, level) { return finding(c, out, 'a11y/' + rule, level || 'error', node, message, fix, attr, dup); };
		var lastHeading = 0, landmarks = Object.create(null), mains = [], h1 = false;

		c.all.forEach(function (node) {
			var tag = node.tag, a = node.attrs, role = roleOf(node), i, name;
			if (node.foreign && tag !== 'svg') return;
			var hiddenTree = a['aria-hidden'] === 'true' || !!up(node, function (p) { return p.attrs['aria-hidden'] === 'true'; });

			// names
			if ((tag === 'img' || (tag === 'area' && has(node, 'href')) || (tag === 'input' && String(a.type).toLowerCase() === 'image')) && !has(node, 'alt') && !a['aria-label'] && !a['aria-labelledby']) {
				add('img-alt', node, 'this ' + (tag === 'img' ? 'image' : '<' + tag + '>') + ' has no alt text: a screen reader reads the file name instead', 'add an alt text: alt="what the picture shows" (alt="" if it is only decoration)', null, 'alt');
			}
			if (role === 'img' && tag !== 'img' && !nameOf(node, c, false)) add('img-alt', node, 'this role="img" element has no name', 'add aria-label="what the picture shows"');
			if (!hiddenTree && (tag === 'select' || tag === 'textarea' || (tag === 'input' && !/^(hidden|submit|reset|button|image)$/i.test(a.type || ''))) && !nameOf(node, c, false)) {
				add('control-name', node, 'this <' + tag + '> has no label' + (a.placeholder ? ' (a placeholder is not a label: it disappears when you type)' : ''), 'add <label for="' + (a.id || 'the-id') + '">What to type</label>' + (a.id ? '' : ' and id="the-id" on the field') + ', or aria-label="…"');
			}
			if (!hiddenTree && (tag === 'button' || role === 'button' || (tag === 'input' && /^button$/i.test(a.type || '')) || tag === 'summary') && !nameOf(node, c, true)) {
				add('button-name', node, 'this ' + (tag === 'button' ? 'button' : '<' + tag + '>') + ' has no text a screen reader can read', tag === 'input' ? 'add value="What it does"' : 'put text inside it, or add aria-label="What it does" when it only shows an icon');
			}
			if (!hiddenTree && ((tag === 'a' && has(node, 'href')) || role === 'link') && !nameOf(node, c, true)) add('link-name', node, 'this link has no text a screen reader can read', 'put text inside the link, or add aria-label="Where it goes" when it only shows an icon');
			if (tag === 'iframe' && !nameOf(node, c, false)) add('frame-title', node, 'this <iframe> has no title', 'add title="What the frame shows"');
			if ((tag === 'dialog' || role === 'dialog' || role === 'alertdialog') && !a['aria-label'] && !a['aria-labelledby'] && !a.title) {
				add('dialog-name', node, 'this ' + (tag === 'dialog' ? '<dialog>' : 'role="' + role + '" element') + ' has no name: a screen reader only says "dialog" when it opens', 'give its heading an id and point to it: <' + tag + ' aria-labelledby="the-heading-id"> (or add aria-label="What the dialog is for")', null, null, role === 'alertdialog' ? 'error' : 'warning');
			}
			if (/^h[1-6]$/.test(tag) || role === 'heading') {
				var level = /^h[1-6]$/.test(tag) ? +tag.charAt(1) : parseInt(a['aria-level'], 10) || 2;
				if (!node.tpl && !hiddenTree) {
					if (level === 1) h1 = true;
					if (lastHeading && level > lastHeading + 1) add('heading-order', node, 'the heading level jumps from ' + lastHeading + ' to ' + level, 'use <h' + (lastHeading + 1) + '> here: headings are the outline of the page, pick the size with CSS', null, null, 'warning');
					lastHeading = level;
				}
				if (!hiddenTree && !nameOf(node, c, true)) add('heading-empty', node, 'this heading is empty', 'put the heading text inside it, or remove it', null, null, 'warning');
			}

			// things a click does on something the keyboard cannot reach
			var click = clickBehaviour(node);
			if (click && !nativeInteractive(node) && !(INTERACTIVE_ROLES[role] && has(node, 'tabindex')) && !/^(html|body|dialog)$/.test(tag)) {
				add('click-non-interactive', node, click + ' is on a <' + tag + '>: a mouse can click it, but the keyboard cannot reach it and a screen reader does not announce it as a control',
					tag === 'a' ? 'add href="…" when it goes somewhere, or use a <button> when it does something on this page' : 'use a <button>' + (click === 'data-xon="@click..."' ? '' : ': <button ' + click + (a[click] ? '="' + a[click] + '"' : '') + '>…</button>'), click.split('=')[0], null, custom(tag) ? 'warning' : 'error');
			}

			// aria-* and role
			for (i = 0; i < node.list.length; i++) {
				name = node.list[i].name;
				if (name.indexOf('aria-') !== 0) continue;
				var key = name.slice(5), value = node.list[i].value;
				if (!ARIA[key]) {
					var guess = nearest(key, ARIA, 2);
					add('aria-valid', node, name + ' is not an ARIA attribute' + (guess ? '' : ' (ARIA 1.2)'), guess ? 'did you mean aria-' + guess + '?' : 'remove it, or check the spelling in the ARIA 1.2 list of states and properties', name);
				} else if (ARIA_VALUES[key] && !dynamic(value) && !ARIA_VALUES[key][value.trim().toLowerCase()]) {
					add('aria-value', node, name + '="' + value + '" is not a value ' + name + ' knows', 'use one of: ' + Object.keys(ARIA_VALUES[key]).join(', '), name);
				} else if (ARIA_REFS[key] && !dynamic(value)) {
					value.trim().split(/\s+/).forEach(function (id) {
						if (!id) add('aria-ref', node, name + ' is empty', 'write the id of the element it points to, or remove the attribute', name);
						else if (!c.hasId(id)) add('aria-ref', node, name + ' points to id="' + id + '", but no element has that id', 'give the element id="' + id + '", or correct ' + name, name);
					});
				}
			}
			if (has(node, 'role') && !dynamic(a.role)) {
				a.role.trim().split(/\s+/).forEach(function (r) {
					r = r.toLowerCase();
					if (!r) add('role-valid', node, 'the role is empty', 'remove role="" or write a role', 'role');
					else if (ABSTRACT_ROLES[r]) add('role-valid', node, 'role="' + r + '" is an abstract role: it is not for use in pages', 'use a concrete role, or better the HTML element that already has it', 'role');
					else if (!ROLES[r] && !/^(doc|graphics)-[a-z]+$/.test(r)) { var g = nearest(r, ROLES, 2); add('role-valid', node, 'role="' + r + '" is not an ARIA role', g ? 'did you mean role="' + g + '"?' : 'remove it, or check the spelling in the ARIA 1.2 list of roles', 'role'); }
				});
				if (ROLE_PARENT[role] && node.parent.tag !== '#root' && node.parent.tag !== 'template' && !up(node, function (p) { return !!ROLE_PARENT[role][roleOf(p)] || (role === 'option' && (p.tag === 'select' || p.tag === 'datalist')) || (role === 'listitem' && /^(ul|ol|menu)$/.test(p.tag)) || (role === 'row' && p.tag === 'table'); }) &&
					!(node.el && node.el.closest && node.el.closest(Object.keys(ROLE_PARENT[role]).map(function (r) { return '[role~="' + r + '"]'; }).join(',')))) {
					add('aria-structure', node, 'role="' + role + '" must be inside an element with role="' + Object.keys(ROLE_PARENT[role])[0] + '"', 'put it inside <div role="' + Object.keys(ROLE_PARENT[role])[0] + '">' + (role === 'tab' ? ' - or use data-tabs / data-tab, which set all the roles for you' : ''), 'role');
				}
				if (ROLE_CHILD[role] && !filled(node) && !has(node, 'aria-busy') && !has(node, 'aria-owns') && elements(node).length && !some(node, function (k) { return !!ROLE_CHILD[role][roleOf(k)] || (role === 'list' && k.tag === 'li') || custom(k.tag) || k.tag === 'slot' || k.tag === 'template' || filled(k); })) {
					add('aria-structure', node, 'role="' + role + '" has no role="' + Object.keys(ROLE_CHILD[role])[0] + '" inside', 'give its items role="' + Object.keys(ROLE_CHILD[role])[0] + '"', 'role');
				}
				if (role === 'tabpanel' && !nameOf(node, c, false)) add('aria-structure', node, 'this tab panel has no name', 'add aria-labelledby="the id of its tab"', 'role', null, 'warning');
			}
			if (a['aria-hidden'] === 'true' && (nativeInteractive(node) || has(node, 'tabindex') && a.tabindex !== '-1') && !has(node, 'disabled') && a.tabindex !== '-1') add('aria-hidden-focus', node, 'this <' + tag + '> is hidden from screen readers (aria-hidden) but the keyboard still stops on it', 'remove aria-hidden, or take it out of the tab order with tabindex="-1" (or the hidden attribute)', 'aria-hidden');

			// keyboard
			if (has(node, 'tabindex') && parseInt(a.tabindex, 10) > 0) add('tabindex', node, 'tabindex="' + a.tabindex + '" pulls this element out of the natural Tab order', 'use tabindex="0" and put the element where it belongs in the page', 'tabindex');
			if (has(node, 'autofocus') && !inside(node, { dialog: 1 }) && !up(node, function (p) { return has(p, 'popover'); })) add('autofocus', node, 'autofocus moves the keyboard and the screen reader away from the top of the page as soon as it opens', 'remove autofocus (inside a <dialog> it is fine)', 'autofocus', null, 'warning');

			// page structure
			var landmark = LANDMARKS[tag] || (/^(navigation|complementary|main|search|region|form|banner|contentinfo)$/.test(role) ? role : '') || ((tag === 'section' || tag === 'form') && (a['aria-label'] || a['aria-labelledby']) ? (tag === 'form' ? 'form' : 'region') : '');
			if (landmark && !node.tpl && !has(node, 'hidden')) {
				if (landmark === 'main') mains.push(node);
				else (landmarks[landmark] || (landmarks[landmark] = [])).push(node);
			}
			if (tag === 'table' && role !== 'presentation' && role !== 'none' && !filled(node)) {
				var cells = some(node, function (k) { return k.tag === 'td' || k.tag === 'th'; });
				if (!some(node, function (k) { return k.tag === 'caption'; }) && !nameOf(node, c, false)) add('table-caption', node, 'this table has no caption: a screen reader user cannot tell what it is about before reading it', 'add <caption>What the table shows</caption> as its first child (or aria-label)', null, null, 'warning');
				if (cells && !some(node, function (k) { return k.tag === 'th' || /^(columnheader|rowheader)$/.test(roleOf(k)); })) add('table-headers', node, 'this table has no header cells', 'use <th scope="col"> for the column titles (and <th scope="row"> for row titles)', null, null, 'warning');
			}
			if ((tag === 'audio' || tag === 'video') && has(node, 'autoplay') && !has(node, 'muted')) add('autoplay', node, 'this <' + tag + '> starts playing sound by itself', 'remove autoplay (or add muted) and let people press play', 'autoplay');
			if (tag === 'meta' && String(a.name).toLowerCase() === 'viewport') {
				var content = String(a.content || '').toLowerCase(), max = /maximum-scale\s*=\s*([\d.]+)/.exec(content);
				if (/user-scalable\s*=\s*(no|0)/.test(content) || (max && parseFloat(max[1]) < 2)) add('viewport-zoom', node, 'this viewport setting stops people from zooming the page', 'use content="width=device-width, initial-scale=1"', 'content');
			}
			if (has(node, 'lang') && !dynamic(a.lang) && a.lang !== '' && !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(a.lang.trim())) add('lang', node, 'lang="' + a.lang + '" is not a language code', 'use a code like "en", "pl" or "en-GB"', 'lang', null, 'warning');
		});

		Object.keys(landmarks).forEach(function (kind) {
			var list = landmarks[kind], names = Object.create(null);
			if (list.length < 2) return;
			list.forEach(function (node) {
				var name = nameOf(node, c, false).toLowerCase();
				if (name === '{...}') return;
				if (!names[name]) { names[name] = 1; return; }
				add('landmark-label', node, name ? 'two ' + kind + ' areas are both called "' + name + '"' : 'the page has ' + list.length + ' ' + kind + ' areas and more than one has no name to tell them apart', 'give each one its own aria-label, like <' + (node.tag === 'div' ? 'nav' : node.tag) + ' aria-label="' + (kind === 'navigation' ? 'Main menu' : 'Related links') + '">', null, null, 'warning');
			});
		});
		if (mains.length > 1) add('page-main', mains[1], 'the page has more than one <main>', 'keep one <main>; mark the others hidden while they are not shown');
		if (c.full) {
			var top = c.html || c.all[0] || null;
			if (!c.html || !(c.html.attrs.lang || '').trim()) add('lang', c.html || top, 'the page does not say which language it is in, so a screen reader may read it with the wrong voice', 'say which language the page is in: <html lang="en">', null, 'lang');
			if (!h1) add('page-h1', top, 'the page has no <h1>', 'add one <h1> with the title of the page', null, null, 'warning');
			if (!mains.length) add('page-main', top, 'the page has no <main>', 'wrap the main content in <main> so that keyboard and screen reader users can jump to it', null, null, 'warning');
		}
		return finish(c, out, false);
	}

	// ------------------------------------------------------------------ 3. the XON rules
	var coreParser;
	function parserOf(options) {
		if (options && options.parser) return options.parser;
		if (lib.core && lib.core.parser) return lib.core.parser;
		if (coreParser === undefined) {
			coreParser = null;
			if (typeof module === 'object' && typeof require === 'function') {
				['../xon.js', '../../xon.js'].some(function (file) { try { coreParser = require(file).parser || null; } catch (e) { coreParser = null; } return !!coreParser; });
			}
		}
		return coreParser;
	}
	/** the known plain words: { 'data-toggle': { kind, elements } } from the built-in list + a vocabulary (file content or fragment) */
	var KINDS = words('id url time number condition store-path');
	function wordList(vocabulary) {
		var known = Object.create(null);
		CORE_WORDS.split(' ').forEach(function (w) {
			var m = /^([\w-]+)(?:=([\w-]+))?(?:@(.+))?$/.exec(w);
			known['data-' + m[1]] = { kind: m[2] || null, elements: m[3] ? m[3].split(',') : null };
		});
		if (lib.core && lib.core.triggers) Object.keys(lib.core.triggers).forEach(function (k) { if (!known[k]) known[k] = { kind: null, elements: null }; });
		var take = function (list) {
			(list || []).forEach(function (x) {
				if (!x || typeof x.name !== 'string' || x.name.indexOf('data-') !== 0 || /[<*{]/.test(x.name)) return;
				var el = Array.isArray(x.elements) && x.elements.length && x.elements.indexOf('any') < 0 && x.elements.every(function (e) { return /^[a-z][a-z0-9-]*$/.test(e); }) ? x.elements : null;
				if (!known[x.name]) known[x.name] = { kind: KINDS[x.kind] ? x.kind : null, elements: el };
			});
		};
		if (vocabulary) {
			take(vocabulary.attributes);
			if (vocabulary.parts) Object.keys(vocabulary.parts).forEach(function (p) { take(vocabulary.parts[p].attributes); });
			if (Array.isArray(vocabulary)) vocabulary.forEach(function (v) { take(v && v.attributes); });
		}
		return known;
	}

	function checkXon(input, vocabulary, options) {
		var c = prepare(input, options), out = [], parser = parserOf(options), known = wordList(vocabulary), bare = Object.create(null);
		Object.keys(known).forEach(function (k) { bare[k.slice(5)] = 1; });
		var isKnown = function (name) { return known[name] || (QUIET_WORDS[name.slice(5)] ? { kind: null, elements: null } : null); };
		var add = function (rule, node, message, fix, attr, dup, level) { return finding(c, out, 'xon/' + rule, level || 'error', node, message, fix, attr, dup); };
		var tryParse = function (token) {
			if (!parser) return null;
			try { parser.parse(token); return null; } catch (e) { return String(e && e.message || e).replace(/^XON\d+:\s*/, ''); }
		};
		var needsParser = false;

		c.all.forEach(function (node) {
			var tag = node.tag, a = node.attrs, i;
			if (node.foreign) return;
			// inside data-xon-words="off" the plain-word names are another library's: only data-xon is checked
			var mark = a['data-xon-words'] !== undefined ? node : up(node, function (p) { return p.attrs && p.attrs['data-xon-words'] !== undefined; }), wordsOff = !!mark && mark.attrs['data-xon-words'] === 'off';
			if (!ELEMENTS[tag] && !custom(tag) && !OBSOLETE[tag]) add('component-name', node, '<' + tag + '> is not an HTML element, and XON only loads a component for a tag with a hyphen', 'name it with a hyphen, like <' + tag + '-box>', null, 'component');

			for (i = 0; i < node.list.length; i++) {
				var name = node.list[i].name, value = node.list[i].value.trim();
				if (/^on[a-z]+$/.test(name) && ELEMENTS[tag]) {
					add('inline-handler', node, name + '="…" is inline script: it does not run on a page with a Content-Security-Policy, and XON is built for such pages', 'offer the function with xon.use(myFunction) and write data-on-' + name.slice(2) + '="myFunction"', name, null, 'warning');
					continue;
				}
				if (name.indexOf('data-') !== 0) continue;
				var word = name.slice(5), info = isKnown(name);
				if (name === 'data-xon') { xonAttribute(node, value); continue; }
				if (wordsOff) continue;
				if (!info) {
					if (word.indexOf('on-') === 0 && XON_WORD.test(word.slice(3))) {
						if (!XON_NAME.test(value)) add('handler-name', node, name + '="' + value + '" - the value must be only the name of your function', 'write ' + name + '="' + (/^([A-Za-z_$][\w$]*)/.exec(value) || [0, 'showMenu'])[1] + '" and offer the function with xon.use(' + (/^([A-Za-z_$][\w$]*)/.exec(value) || [0, 'showMenu'])[1] + ')', name);
						var ev = word.slice(3), evGuess = !EVENTS[ev] && ev.length > 3 ? nearest(ev, EVENTS, 1) : null;
						if (evGuess) add('unknown-word', node, name + ': "' + ev + '" is not an event browsers send', 'did you mean data-on-' + evGuess + '? (ignore this when "' + ev + '" is an event of your own)', name, null, 'warning');
						continue;
					}
					if (word.indexOf('attr-') === 0 && XON_WORD.test(word.slice(5))) {
						if (/^on|^srcdoc$|^style$|^data-xon$/.test(word.slice(5))) add('value', node, name + ': XON does not set the attribute ' + word.slice(5) + ' from data (it could run script)', 'use data-class-<name> for looks and data-on-<event> for actions', name);
						else valueProblem(node, name, ':attr(' + word.slice(5) + ', ' + value + ')', value, 'a condition or a value from your data, like ' + name + '="user.url"');
						continue;
					}
					if (word.indexOf('class-') === 0 && XON_WORD.test(word.slice(6))) { valueProblem(node, name, ':class(' + word.slice(6) + ', ' + value + ')', value, 'a condition, like ' + name + '="menu.open"'); continue; }
					typo(node, name, word);
					continue;
				}
				if (info.elements && info.elements.indexOf(tag) < 0 && name !== 'data-show-result-in') add('element', node, name + ' does nothing on a <' + tag + '>', 'put it on ' + info.elements.map(function (e) { return '<' + e + '>'; }).join(', '), name, null, 'warning');
				switch (info.kind) {
					case 'id':
						if (name === 'data-close' && value === '') break;
						if (name === 'data-load-into') { value = value.replace(/^#/, ''); if (!XON_ID.test(value)) break; }
						if (name === 'data-show-result-in' && tag !== 'form') { add('form-action', node, 'data-show-result-in is on a <' + tag + '>: it belongs on the <form> whose answer is shown', 'move it to the <form>', name); break; }
						if (dynamic(value)) break;
						// a value XON leaves to other scripts (not an id; a Bootstrap word no element has as its id): a warning
						if (/^(toggle|show|hide|open)$/.test(word) && (!XON_ID.test(value) || (BOOTSTRAP[value] && !c.hasId(value)))) { add('target-id', node, name + '="' + value + '" is not the id of an element, so XON leaves it to other scripts', 'for XON write the id of an element, like ' + name + '="menu"; for another library mark the area with data-xon-words="off"', name, null, 'warning'); break; }
						if (!XON_ID.test(value)) add('target-id', node, name + '="' + value + '" - the value must be the id of an element', 'write the id without # or spaces, like ' + name + '="menu"', name);
						else if (!c.hasId(value)) add('target-id', node, name + '="' + value + '", but no element has id="' + value + '"', 'add id="' + value + '" to the element to ' + (word === 'show-result-in' ? 'show the answer in' : word.replace('-into', ' into')) + (nearest(value, c.ids, 2) ? ' - or did you mean "' + nearest(value, c.ids, 2) + '"?' : ''), name);
						break;
					case 'url': if (!XON_URL.test(value)) add('value', node, name + '="' + value + '" is not an address on this site', 'write a path on this site, like ' + name + '="/latest-news"', name); break;
					case 'time':
						var t = XON_TIME.exec(value);
						if (!t || parseFloat(t[1]) * (t[2] === 'ms' ? 1 : (t[2] === 'm' ? 60000 : 1000)) < 250) add('value', node, name + '="' + value + '" is not a time XON accepts', 'write a time of at least 250ms, like ' + name + '="30s" (ms, s or m)', name);
						break;
					case 'number': if (value !== '' && !/^\d+$/.test(value)) add('value', node, name + '="' + value + '" is not a number of milliseconds', 'write a whole number, like ' + name + '="300"', name); break;
					case 'condition': valueProblem(node, name, (word === 'if' ? ':show(' : ':text(') + value + ')', value, word === 'if' ? 'a condition on your data, like data-if="cart.count > 0"' : 'the name of a value in your data, like data-text="user.name"'); break;
					case 'store-path':
						if (word === 'model' && /^[\w$]+$/.test(value)) { add('value', node, 'data-model="' + value + '" - the value must live inside named data', 'write it like data-model="' + value + '.value" (with xon.data(\'' + value + '\', { value: \'\' }) in your script)', name); break; }
						valueProblem(node, name, ':' + word + '(' + value + ')', value, word === 'model' ? 'where the value is kept in your data, like data-model="user.name"' : 'the list in your data, like data-each="todos"'); break;
				}
			}

			// attributes that only work together
			var on = node.list.some(function (x) { return x.name.indexOf('data-on-') === 0; }), xonValue = a['data-xon'] || '';
			if ((has(node, 'data-every') || has(node, 'data-when-visible')) && !has(node, 'data-load')) add('needs', node, (has(node, 'data-every') ? 'data-every' : 'data-when-visible') + ' does nothing without data-load', 'add data-load="/address" on the same element', has(node, 'data-every') ? 'data-every' : 'data-when-visible', null, 'warning');
			['data-wait', 'data-once', 'data-key'].forEach(function (helper) {
				if (has(node, helper) && !on && !(helper === 'data-wait' && has(node, 'data-table-filter'))) add('needs', node, helper + ' does nothing without a data-on-… attribute on the same element', 'add data-on-' + (helper === 'data-key' ? 'keydown' : 'input') + '="yourFunction"', helper, null, 'warning');
			});
			if (has(node, 'data-key') && on && !node.list.some(function (x) { return /^data-on-key/.test(x.name); })) add('needs', node, 'data-key only filters keyboard events', 'use it with data-on-keydown (or data-on-keyup)', 'data-key', null, 'warning');
			if (has(node, 'data-each-key') && !has(node, 'data-each') && !/:each\(/.test(xonValue)) add('needs', node, 'data-each-key does nothing without data-each', 'add data-each="yourList" on the same element', 'data-each-key', null, 'warning');
			if (has(node, 'data-tab') && !up(node, function (p) { return has(p, 'data-tabs'); })) add('needs', node, 'data-tab is not inside an element with data-tabs, so XON cannot tell which tabs belong together', 'wrap the tab buttons and their panels in <div data-tabs>', 'data-tab');
			if (has(node, 'data-show-result-in') && tag === 'form') {
				var action = a.action, method = String(a.method || 'get').toLowerCase(), outside = action !== undefined && /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(action.trim());
				if (outside && c.doc) { try { outside = new URL(action, c.doc.baseURI).origin !== new URL(c.doc.baseURI).origin; } catch (e) { outside = true; } }
				if (action === undefined || action.trim() === '') add('form-action', node, 'this form has data-show-result-in but no action', 'add action="/where/the/form/is/sent" (the form then also works when JavaScript is off)', null, null, 'warning');
				else if (outside) add('form-action', node, 'action="' + action + '" is on another site: XON only sends forms to this site', 'use an address on this site, like action="/subscribe"', 'action');
				else if (!dynamic(action) && !XON_URL.test(action.replace(/#.*$/, '')) && !c.doc) add('form-action', node, 'action="' + action + '" is not an address XON can send the form to', 'use a plain path on this site, like action="/subscribe"', 'action');
				if (!/^(get|post|put|patch|delete)$/.test(method)) add('form-action', node, 'method="' + a.method + '" is not a way to send this form', 'use method="post" (or method="get" for a search)', 'method');
			}
			if ((has(node, 'data-each') || /(^|\s):each\(/.test(xonValue)) && !(c.live && node.el.isConnected)) {
				var rows = elements(node), loose = node.kids.some(function (k) { return k.tag === '#text' && k.text.trim() !== ''; });
				if (rows.length !== 1 || loose) add('each-row', node, 'a data-each element needs exactly one element inside it - the row that is repeated - and this one has ' + (loose && rows.length === 1 ? 'text next to its row' : (rows.length ? rows.length + ' elements' : 'none')), 'write one row, like <ul data-each="todos"><li>{title}</li></ul>' + (rows.length > 1 ? ' (wrap the ' + rows.length + ' elements in one)' : ''), has(node, 'data-each') ? 'data-each' : 'data-xon');
			}
		});
		if (needsParser) add('parser-missing', c.all[0] || null, 'the data-xon values were not checked: the XON core (xon.js) was not found next to the checks', 'keep parts/xon.lint.js next to xon.js, or pass { parser: require("xon").parser }', null, 'parser-missing', 'warning');
		return finish(c, out, false);

		function valueProblem(node, name, token, value, want) {
			if (dynamic(value)) return;
			if (value === '') { add('value', node, name + ' is empty', 'write ' + want, name); return; }
			var error = tryParse(token);
			if (error) add('value', node, name + '="' + value + '" - ' + error, 'write ' + want, name);
		}
		function typo(node, name, word) {
			if (/^on[a-z]+$/.test(word) && EVENTS[word.slice(2)]) { add('unknown-word', node, name + ' is not a XON attribute', 'did you mean data-on-' + word.slice(2) + '?', name, null, 'warning'); return; }
			if (COMMON_DATA[word] || word.length < 5) return;
			var guess = nearest(word, bare, word.length >= 8 ? 2 : 1);
			if (guess) add('unknown-word', node, name + ' is not a XON attribute, but it is very close to one', 'did you mean data-' + guess + '? (ignore this when ' + name + ' is a data attribute of your own)', name, null, 'warning');
		}
		function xonAttribute(node, value) {
			if (value === '' || value.charAt(0) === '{' || dynamic(value) && /\{\$?[\w.]+\}/.test(value)) return;
			if (!parser) { needsParser = true; return; }
			var parsed = parser.parseAttribute(value), tag = node.tag;
			parsed.errors.forEach(function (error) {
				var text = String(error.message || error).replace(/^XON\d+:\s*/, ''), token = error.token || value, swap = /\|([a-z]+)$/.exec(token);
				add('parse', node, 'data-xon: "' + token + '" - ' + text, swap && /unknown swap/.test(text) ? 'use one of |inner |replace |append |prepend |before |after' : (/^[a-z]/i.test(token) ? 'a token starts with a symbol: @event, $function(), #file, %template, :binding(...) or ~/path - or use the plain words (data-on-click="' + token.replace(/\W.*$/, '') + '")' : 'check the brackets and quotes of this token; the plain words (data-on-click, data-toggle, data-load ...) do the same without symbols'), 'data-xon');
			});
			parsed.nodes.forEach(function (n) {
				var t = n.trigger, action = n.action;
				if (t) {
					t.modifiers.forEach(function (m) {
						if (MODIFIERS[m.name] || (/^key/.test(t.event) && (KEY_MODIFIERS[m.name] || m.name.length === 1 || /^f\d\d?$/.test(m.name)))) return;
						var all = Object.assign(Object.create(null), MODIFIERS, KEY_MODIFIERS), guess = nearest(m.name, all, 2);
						add('modifier', node, 'data-xon: "' + n.source + '" - .' + m.name + ' is not a modifier' + (KEY_MODIFIERS[m.name] ? ' of @' + t.event + ' (key names work on @keydown / @keyup)' : '') + ', so XON ignores it', guess && !KEY_MODIFIERS[m.name] ? 'did you mean .' + guess + '?' : 'use one of: ' + Object.keys(MODIFIERS).join(' ') + ' - and key names on @keydown', 'data-xon', null, 'warning');
					});
					if (t.event === 'every') {
						var time = XON_TIME.exec(String(t.args[0] || ''));
						if (!time || parseFloat(time[1]) * (time[2] === 'ms' ? 1 : (time[2] === 'm' ? 60000 : 1000)) < 250) add('modifier', node, 'data-xon: "' + n.source + '" - @every needs a time of at least 250ms', 'write it like @every(30s)', 'data-xon');
					}
				}
				if (action && action.kind === 'include' && action.method && action.method !== 'GET') {
					var ev = t ? t.event : null, type = String(node.attrs.type || '').toLowerCase();
					var ok = t && ((ev === 'submit' && (tag === 'form' || t.delegate)) || (ev === 'click' && (tag === 'button' || tag === 'a' || (tag === 'input' && type === 'submit') || t.delegate)));
					if (!ok) add('write-token', node, 'data-xon: "' + n.source + '" sends a ' + action.method + ' request ' + (t ? 'on @' + ev + ' of a <' + tag + '>' : 'as soon as the element appears') + ': XON only lets markup write when a person submits a form or clicks a button or link',
						tag === 'form' ? 'write it as @submit#' + action.method.toLowerCase() + ':' + action.file : 'put it on @click of a <button>, or on @submit of the <form> - and allow the address with xon.http.allowWrites(\'' + action.file.split('?')[0] + '\')', 'data-xon');
				}
				if (n.type === 'binding' && n.kind === 'attr' && /^on|^srcdoc$|^style$|^data-xon$/i.test(n.name)) add('value', node, 'data-xon: "' + n.source + '" - XON does not set the attribute ' + n.name + ' from data (it could run script)', 'use :class(name, condition) for looks and @event$function() for actions', 'data-xon');
				if (n.type === 'binding' && n.kind === 'model' && n.path.t === 'path' && n.path.parts.length < 2) add('value', node, 'data-xon: "' + n.source + '" - :model needs a value inside named data', 'write it like :model(user.name)', 'data-xon');
			});
		}
	}

	// ------------------------------------------------------------------ all three at once
	/** every check on one input; a problem two checks see (a missing alt) is listed once */
	function check(input, options) {
		options = options || {};
		var c = prepare(input, options), seen = Object.create(null);
		var all = checkA11y(c).concat(checkHTML(c), checkXon(c, options.vocabulary, options));
		all = all.filter(function (f) { if (seen[f.key]) return false; seen[f.key] = 1; return true; });
		return all.map(function (f, i) { return [f, i]; }).sort(function (a, b) { return a[0].order - b[0].order || a[1] - b[1]; }).map(function (x) { return x[0]; });
	}

	lib.parseHTML = parseHTML;
	lib.checkHTML = checkHTML;
	lib.checkA11y = checkA11y;
	lib.checkXon = checkXon;
	lib.check = check;
	lib.words = function (vocabulary) { return Object.keys(wordList(vocabulary)).sort(); };
	lib.tables = { elements: ELEMENTS, global: GLOBAL, aria: ARIA, roles: ROLES };
	lib.version = '2.1.2';
	return lib;
});
