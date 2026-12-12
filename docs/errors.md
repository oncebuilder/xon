# Error messages

Every message of XON starts with a number, like `XON181`. This page lists them all: the core, every part and
the official components. It is written by `node tools/errors-doc.js --write` from the source, and the test
suite fails when a number is missing here.

## How to read a message

- The readable file `xon.js` (and the readable `parts/`) prints the number and the whole sentence: `XON181: unknown handler "greet" is not available to the page.`
- The small files `dist/xon.min.js` and `dist/parts/*.min.js` leave the sentences of the core formatter out to stay small. They print the number and the values only: `XON181: greet`.
  Find the number below and you have the sentence again. In the tables, ‹0›, ‹1› … are the places where those values go.
- Messages also reach your own function: `xon.onError(function (info) { … })`. See [debugging.md](debugging.md).

The kind says when it happened: **parse** (an attribute is not written correctly), **bind** (XON could not connect an element),
**run** (your function failed or does not exist), **request** (the server did not answer as expected), **security** (XON refused
something to keep the page safe), **warning** (shown in debug mode), **thrown** (a script call got wrong arguments; the error is thrown to your script).

## The core (xon.js)

| Code | Kind | Message |
| --- | --- | --- |
| XON100 | run | not a registered handler: ‹0› |
| XON101 | run | not a registered handler (gave up after ‹0› ms): ‹1› |
| XON102 | warning | No target element for the script tag fallback: ‹0› |
| XON103 | note | Script loaded: ‹0› |
| XON104 | request | script failed to load |
| XON105 | note | Style loaded: ‹0› |
| XON106 | request | style failed to load |
| XON107 | thrown | HTTP ‹0› |
| XON108 | request | request failed |
| XON109 | request | submitForm: the response is not JSON |
| XON110 | run | reactivity: effects keep re-triggering each other (stopped after 100 rounds) |
| XON111 | bind | not a valid store name: ‹0› |
| XON112 | bind | a store must be a plain object or an array: ‹0› |
| XON113 | security | registry: refused to register ‹0› |
| XON114 | note | Source: ‹0› is empty |
| XON115 | warning | Source: ‹0› contains markup in its data; it is read back as text |
| XON116 | note | Source: ‹0› is not JSON format |
| XON117 | warning | Template: value of {$‹0›} is not a plain attribute list; dropped |
| XON118 | warning | Template: value of {$‹0›} is not allowed in a script context; dropped |
| XON119 | warning | Template: value of {$‹0›} is not allowed in a CSS context; dropped |
| XON120 | warning | Template: data element or target not found for ‹0› |
| XON121 | warning | Template: no items for ‹0› |
| XON122 | warning | Template: cannot render ‹0› - missing data, markup or target |
| XON124 | thrown | template data not found: #‹0› |
| XON125 | note | Template loaded #‹0› |
| XON126 | parse | unbalanced quotes or brackets in "‹0›" |
| XON127 | parse | unterminated string: ‹0› |
| XON128 | parse | unbalanced { } in ‹0› |
| XON129 | parse | expected key: value in ‹0› |
| XON130 | parse | key not allowed: ‹0› |
| XON131 | parse | unbalanced [ ] in ‹0› |
| XON132 | parse | not a valid reference: ‹0› |
| XON133 | parse | not a valid path: ‹0› |
| XON134 | parse | not a path or a literal: ‹0› |
| XON135 | parse | one comparison per condition (use && / \|\|): ‹0› |
| XON136 | parse | a value is missing |
| XON137 | parse | unbalanced ( ) in selector |
| XON138 | parse | expected an event name after @ |
| XON139 | parse | expected a modifier name after "." |
| XON140 | parse | unbalanced ( ) after .‹0› |
| XON141 | parse | expected a selector after ~> |
| XON142 | parse | expected a handler or store path after $ |
| XON143 | parse | path not allowed: ‹0› |
| XON144 | parse | unbalanced ( ) after $‹0› |
| XON145 | parse | expected a file name or method:url after # |
| XON146 | parse | expected a template name after % |
| XON147 | parse | unbalanced ( ) after %‹0› |
| XON148 | parse | expected an event name after & |
| XON149 | parse | path not allowed: ‹0› |
| XON150 | parse | expected a selector after ~> |
| XON151 | parse | unknown swap "‹0›" (inner, replace, append, prepend, before, after, morph) |
| XON152 | parse | unexpected "‹0›" |
| XON153 | parse | token longer than ‹0› characters |
| XON154 | parse | not a classic directive |
| XON155 | parse | unbalanced ( ) in ‹0› |
| XON156 | parse | unknown binding (use :text :html :show :model :each :attr :class with (path)) |
| XON157 | parse | :‹0› takes ‹1› argument(s) |
| XON158 | parse | not a valid name: ‹0› |
| XON159 | parse | :‹0› needs a store path |
| XON160 | parse | unknown token (expected @event, $handler, #include, %template, ~/route, :binding or &directive) |
| XON161 | parse | expected a path after ~/ |
| XON162 | parse | a re-dispatch takes no route |
| XON175 | security | component name is reserved by the core: ‹0› |
| XON176 | security | component refused (not on this origin / outside xon.path): ‹0› |
| XON177 | run | component script did not define xon.‹0›.init |
| XON178 | warning | Bad selector: ‹0› |
| XON179 | thrown | not a valid selector: ‹0› |
| XON180 | run | "‹0›" is neither a registered handler nor an existing value of the store "‹1›" (write a new value with $‹2›=value) |
| XON181 | run | unknown handler "‹0›" is not available to the page. Add xon.use(‹0›) in your script. |
| XON182 | run | no store named "‹0›" (create it with xon.store) - cannot write ‹1› |
| XON183 | run | include target not found: ‹0› |
| XON190 | run | unknown handler "‹0›" is not available to the page. Add xon.use(‹0›) in your script. |
| XON191 | run | target not found: ‹0› |
| XON192 | bind | unknown modifier .‹0› (ignored) |
| XON193 | thrown | @every needs a time of at least 250ms, like @every(30s) - got "‹0›" |
| XON194 | thrown | :attr may not set ‹0› |
| XON195 | thrown | :model needs a store path (store.value) |
| XON196 | run | :model - not a store: ‹0› |
| XON197 | bind | computed binding: no computed value for ‹0› |
| XON198 | thrown | a reactive container needs "$state": { ... } |
| XON199 | bind | $computed: nothing named "‹0›" (xon.reactivity.computed(name, fn) or xon.registry.register(name, fn)) |
| XON200 | parse | data-xon ignored: longer than 4000 characters |
| XON201 | parse | a classic & directive must be the whole attribute |
| XON202 | bind | not run: the attribute has a malformed token |
| XON203 | warning | Refused: ‹0› is not a command of the '‹1›' dialog |
| XON204 | warning | Trigger: form #‹0› has no submit handler (another #‹1› in the page got it); not submitted |
| XON205 | warning | Trigger: form #‹0› not found |
| XON206 | warning | Bad selector: ‹0› |
| XON207 | security | data-require refused - not a trusted script location (xon.include.trust): ‹0› |
| XON212 | warning | Bad selector: ‹0› |
| XON213 | note | XON ‹0› initialised in ‹1› ms |
| XON214 | warning | render: element not found: ‹0› |
| XON215 | warning | deprecated: ‹0› -> ‹1› |
| XON216 | security | handler "‹0›" may not run by itself - only on a click or submit (register it with { auto: true } if it only reads) |
| XON219 | security | handler "‹0›" may not run by itself - only on a click, key press, input or submit ON its element (offer it with xon.use.auto(‹0›) if it may also run on its own) |
| XON220 | security | ‹0› request refused: a write needs a real click on a button / link or a form submit - "‹1›" |
| XON221 | security | ‹0› request refused: "‹1›" is not an address the page allowed for writes (xon.http.allowWrites) |
| XON222 | security | handler "‹0›" may not run by itself - only on a click, key press, input or submit ON its element (offer it with xon.use.auto(‹0›) if it may also run on its own) |
| XON223 | security | xon.config() takes a plain object like { debug: true } - this value was ignored |
| XON224 | security | xon.config: the option "‹0›" has the wrong type - it was ignored |
| XON225 | security | xon.config: the parts folder must be on this site - "‹0›" was ignored |
| XON226 | parse | a write (#‹0›:) can not listen on .‹1› - it is sent only for a click or submit on this element itself |
| XON227 | security | Template: the value of {‹0›} was left out of ‹1›="..." - inside an XON attribute a blank may only hold letters, digits, "_", "." and "-" |
| XON228 | security | Template: ‹1›="{‹0›}" was left empty - the function a data-on-* attribute calls is written by the author, never taken from data |
| XON229 | security | $computed: handler "‹0›" runs by itself (when the container is bound) - register it with { auto: true } (xon.use.auto) if it only reads |
| XON230 | thrown | not a part name: ‹0› |
| XON231 | thrown | the part "‹0›" is not on this site: ‹1› |
| XON232 | thrown | xon.‹0›.js loaded but did not register xon.parts.‹1› |
| XON233 | thrown | the optional part ‹0› could not be loaded from ‹1› - copy the parts folder there (next to the xon script), or say where it is with data-parts="/js/parts/" on the xon script tag or xon.config({ parts }) |
| XON234 | parse | unbalanced ( ) after @‹0› |
| XON235 | security | the form is sent the normal way (page reload): "‹0›" is not an address the page allowed for writes. Add xon.http.allowWrites('‹1›') in your script. |
| XON236 | parse | ‹0›="‹1›" - ‹2› |
| XON237 | run | there is no element with id="‹0›" to show or hide |
| XON238 | run | there is no element with id="‹0›" to open |
| XON239 | bind | xon.use() needs a named function - write function showMenu() { } or xon.use('showMenu', fn) |
| XON242 | thrown | leave it empty inside the <dialog>, or write the id to close |
| XON243 | thrown | write the id of the panel this tab shows, like data-tab="prices" |
| XON247 | thrown | write only the name of your function, like ‹0›="showMenu" (and offer it with xon.use(showMenu)) |
| XON248 | parse | an event needs an action ($handler, #include, %template, &event or ~/route) |
| XON251 | thrown | write one key name, like data-key="Enter", "Escape" or "a" |
| XON252 | thrown | Trusted Types policy "xon" could not be created (allow it in the trusted-types directive) |
| XON253 | thrown | this browser is not supported (Proxy / WeakMap / Promise missing) |
| XON254 | thrown | an xon.onError handler failed |
| XON255 | thrown | Trusted Types: the policy "xon" takes only markup and script text that XON itself hands over (its sanitizer and sink) - refused |
| XON256 | thrown | Trusted Types: not a script address of this site (or of the site of the xon script) - refused |
| XON257 | note | ‹0›="‹1›" is not the id of an element - left to other scripts |

## Parts that print like the core

These parts use the core's formatter: their numbers sit in the core's range, and the minified files print
only the number and the values (look the number up here).

### request (parts/xon.request.js)

| Code | Kind | Message |
| --- | --- | --- |
| XON163 | run | unknown handler "‹0›" is not available to the page. Add xon.use(‹0›) in your script. |
| XON164 | request | refused: not a valid include name |
| XON165 | request | target not found: ‹0› |
| XON166 | request | refused: file type .‹0› is not allowed |
| XON167 | request | refused: not on this origin / outside xon.path |
| XON168 | request | refused: a script include needs xon.include.trust() |
| XON169 | request | could not be loaded |
| XON170 | request | needs a target (~>selector) |
| XON171 | request | include "‹0›" could not be loaded‹1› |
| XON172 | request | could not be loaded‹0› |
| XON173 | request | answered JSON: name a handler (~>$handler) to receive it |
| XON174 | request | failed: ‹0› |
| XON217 | security | handler "‹0›" may not run by itself - only on a click or submit (register it with { auto: true } if it only reads) |
| XON218 | security | the answer of "‹0›" is not a marked fragment (text/html + X-Xon-Fragment: 1) - inserted as text |
| XON236 | parse | ‹0›="‹1›" - ‹2› |
| XON244 | thrown | write an address on this site, like data-load="/latest-news" |
| XON245 | thrown | put it on a <form> and write the id of the element that shows the answer |
| XON246 | thrown | the form needs an action on this site and method="get" or "post" |
| XON249 | request | refused: a #component must be sent as text/html with the header X-Xon-Fragment: 1, or come from a folder the script trusted - xon.include.trust('components/', { scripts: false }) |
| XON250 | thrown | write a time, like data-every="30s", "500ms" or "2m" |
| XON258 | note | data-load="‹0›" names a function, not an address - left to other scripts |

### resume (parts/xon.resume.js)

| Code | Kind | Message |
| --- | --- | --- |
| XON301 | thrown | the data-xon-resume note is not valid JSON - the page is wired the usual way |
| XON302 | parse | resume: "‹0›" in "wire" is not a CSS selector - skipped |
| XON303 | thrown | the data-xon-resume note is not version 1 ({"v": 1, "wire": [...]}) - the page is wired the usual way |
| XON304 | thrown | the data-xon-resume note must be a child of <head> or <body> - it was not read, the page is wired the usual way |

### router (parts/xon.router.js)

| Code | Kind | Message |
| --- | --- | --- |
| XON208 | security | router: not a path on this origin: ‹0› |
| XON209 | request | navigation failed‹0› |
| XON210 | request | the answer is not a marked HTML fragment (X-Xon-Fragment: 1) - nothing was swapped |
| XON211 | request | navigation failed (HTTP ‹0›) |

### templates (parts/xon.templates.js)

| Code | Kind | Message |
| --- | --- | --- |
| XON123 | warning | Template: no data to populate the form from ‹0› |
| XON184 | thrown | template data refused (not on this origin / outside xon.path): ‹0› |
| XON185 | thrown | template data could not be loaded: ‹0› |
| XON186 | thrown | template data not found: ‹0› |
| XON187 | run | template target not found: ‹0› |
| XON188 | run | no form to fill for %%‹0› |
| XON189 | bind | no row markup for the template %‹0› (put it into the element, a <template id>, or the target) |

## The parts

Each of these optional parts has its own numbers and prints its whole sentence in every build. In the tables, … is a value that is filled in.

### animate (parts/xon.animate.js)

| Code | Message |
| --- | --- |
| XON701 | …="…" is not a kind of motion. Write …="fade", "slide" or "scale". |
| XON702 | data-move="…" is not known. Write data-move (rows glide to their new place) or data-move="transition". |

### components (parts/xon.components.js)

| Code | Message |
| --- | --- |
| XON400 | "…" can not be a component: the name needs a hyphen and small letters, like xon.component('price-box', { ... }) for the file components/price-box.html<br>xon.component('…', ...) needs an object with the methods of the component, like { toggle: function () { } } |
| XON401 | the components folder "…" is refused: component files are only read from this site. Write a path on this site, like data-components="/components/" |
| XON402 | there is no file for <…>: create … (the server answered …). The file name is the tag name |
| XON403 | the component <…> is refused: … sent the browser to another place (…). Component files are only read from …<br>the component <…> is refused: … was sent as "…". A component file must be sent as text/html |
| XON405 | the <script> written inside ….html is not run: XON never runs script that arrives as text (a page with a Content-Security-Policy forbids it). Move the code to ….js and write <script src="….js"></script> in the file |
| XON406 | a component file may only name its own behaviour file. In ….html write <script src="….js"></script> (found src="…"); load other scripts in the page |
| XON407 | the behaviour file ….js could not be loaded. Create it, or remove the <script src="….js"> line from ….html |
| XON408 | the component <…> uses itself inside ….html - that would never end, so the inner <…> is left out. Remove it from the file<br>components are nested more than … deep at <…> - two components probably use each other. Remove one of them from the other's file |
| XON409 | in ….html the attribute … has a blank. What a component DOES can not come from an attribute of the tag: write the name of a method there and tell the page with this.send('something') |
| XON410 | in ….html a blank stands where an attribute NAME goes (…). A blank can only be text or an attribute value: write disabled="{disabled}" or use data-attr-disabled |
| XON412 | data() of the component <…> must give back an object, like data: function () { return { open: false }; } |
| XON413 | a method of the component <…> can only be called from inside that component |
| XON414 | data-key="…" in <…> is not one key name - write data-key="Enter", "Escape" or "a" |

### devpanel (parts/xon.devpanel.js)

| Code | Message |
| --- | --- |
| XON910 | … reacts to a click (…) but it is not a button, so the keyboard and screen readers cannot use it. |
| XON911 | …="…" on … names an element that is not in the page. |
| XON912 | The new content of … replaced the element that had the keyboard focus (…); the focus is now nowhere, so a keyboard user starts from the top of the page. |
| XON913 | … is part of the dashboard layer only (the full xon.js / xon.dashboard.min.js) - it does not exist in this core build. Use the core API (docs/guide.md), or load the dashboard build. |

### lint (parts/xon.lint.js)

| Code | Message |
| --- | --- |
| XON850 | the checks need markup text or an element, like xon.validate('<button data-toggle="menu">Menu</button>') - got … |
| XON851 | a finding of the check xon/parse (the sentence says what was found and how to fix it) |
| XON852 | a finding of the check xon/unknown-word (the sentence says what was found and how to fix it) |
| XON853 | a finding of the check xon/target-id (the sentence says what was found and how to fix it) |
| XON854 | a finding of the check xon/handler-name (the sentence says what was found and how to fix it) |
| XON855 | a finding of the check xon/write-token (the sentence says what was found and how to fix it) |
| XON856 | a finding of the check xon/form-action (the sentence says what was found and how to fix it) |
| XON857 | a finding of the check xon/each-row (the sentence says what was found and how to fix it) |
| XON858 | a finding of the check xon/component-name (the sentence says what was found and how to fix it) |
| XON859 | a finding of the check xon/value (the sentence says what was found and how to fix it) |
| XON860 | a finding of the check xon/element (the sentence says what was found and how to fix it) |
| XON861 | a finding of the check xon/modifier (the sentence says what was found and how to fix it) |
| XON862 | a finding of the check xon/needs (the sentence says what was found and how to fix it) |
| XON863 | a finding of the check xon/inline-handler (the sentence says what was found and how to fix it) |
| XON864 | a finding of the check xon/parser-missing (the sentence says what was found and how to fix it) |

### live (parts/xon.live.js)

| Code | Message |
| --- | --- |
| XON601 | data-live needs an address on this site, like data-live="/events/news" |
| XON602 | … was refused - a live address must be on this site (start it with "/"), or on a site the page listed in xon.config({ allowOrigins })<br>xon.parts.live.connect("…") was refused - a live address must be on this site (start it with "/"), or on a site the page listed in xon.config({ allowOrigins }) |
| XON603 | data-live-into="…" is not the name of a store - write the name you gave xon.data(), like data-live-into="cart"<br>xon.parts.live.connect(..., { data: "…" }) - data must be the name of a store, like { data: "cart" } |
| XON604 | data-live-swap="…" is not known - write one of inner, append, prepend, morph (inner is used now) |
| XON605 | data-live-max="…" must be a whole number above 0, like data-live-max="50" |
| XON606 | data-live-status="…" must be the id of the element that shows "Reconnecting…", like data-live-status="news-status" |
| XON607 | data-live-swap="morph" needs the part xon.morph.js next to xon.live.js - until it is there the content is replaced (inner) |
| XON620 | a message of the live stream is longer than … characters and was ignored - send smaller messages |
| XON621 | the live stream sent something that is not a JSON object - send data: {"set": {"count": 3}} (for HTML use the event name "fragment": event: fragment) |
| XON622 | the live stream tried something that is not allowed and it was skipped: … - paths are plain names with dots ("user.name", "items.0"), never __proto__ / constructor / prototype |
| XON623 | the live stream sent a message with none of "set", "merge", "push", "remove" - it was ignored |
| XON624 | the live stream sends data but the page did not say where it goes - add data-live-into="cart" (the name of your xon.data store) to the element |
| XON625 | the live stream is not answering - trying again (the wait doubles up to … s). Check that the address answers with Content-Type: text/event-stream |
| XON626 | the WebSocket sent a binary message - send text (JSON) messages |
| XON627 | the live stream did not work after … attempts and the page stopped trying. It tries again when the network comes back, when the tab is shown again, or on xon.parts.live.reconnect() |
| XON630 | xon.parts.live.sync("…") - not the name of a store |
| XON631 | a message from another tab for the store "…" was not what xon.parts.live.sync sends and was ignored |
| XON632 | a live fragment carried XON that runs or asks the server by itself (@load, #requests, data-load ...) - it was taken out. Add data-live-bind to the element if the stream may send such markup |

### offline (parts/xon.offline.js)

| Code | Message |
| --- | --- |
| XON651 | this form was not saved for later because it has a password or card field ("…"). Such forms are only sent while the browser is online. |
| XON652 | this form was not saved for later: its files are larger than … bytes. Send it again when you are back online. |
| XON653 | this form was not saved for later: … changes are already waiting. |
| XON654 | this form could not be saved for later (…). Nothing was sent - send it again when you are back online. |
| XON655 | a stored form was thrown away: it is not a form this page could have saved. |
| XON656 | a saved form is waiting, but this page does not allow writes to "…". It stays saved. Add xon.http.allowWrites('…') in your script. |
| XON657 | a saved form was refused by the server (HTTP …) and was removed from the queue: … … |
| XON658 | the saved forms could not be read (…) |
| XON659 | a saved form was thrown away, not sent: it was made in another session (someone signed in or out since). … … |
| XON660 | the offline worker "…" - write the address of the worker file on this site, like xon.config({ offline: { worker: '/xon.sw.js' } }) |
| XON661 | … has "…" - only addresses on this site can be saved, like …="/, /pricing" |
| XON662 | data-offline-version="…" - use letters, digits, dots or dashes, like data-offline-version="3" |
| XON663 | the offline worker could not be started from "…" for the pages below "…" (…). Copy xon.sw.js to the root of the site (so that it opens at /xon.sw.js) and name it from your script: xon.config({ offline: { worker: '/xon.sw.js' } }), or make the server send the header Service-Worker-Allowed: … with that file.… |
| XON664 | "…" was not saved for offline use (…). Check the address in data-offline-pages / data-offline-fallback and what the server sends for it. |
| XON665 | data-offline is read only on <html> or <body> of the page; it was ignored on <…>. |
| XON666 | data-offline="…" - the worker address is not read from markup (a worker is code that keeps running). Write data-offline alone, and name another file from your script: xon.config({ offline: { worker: '…<br>data-offline-scope is not read from markup. Set it from your script: xon.config({ offline: { scope: '/app/' } }) |

### optimistic (parts/xon.optimistic.js)

| Code | Message |
| --- | --- |
| XON741 | data-optimistic="…" - there is no <template id="…"> to make the waiting row from. |
| XON742 | the waiting row has no place. Write data-optimistic-add="#list" (the list it joins) on the form. |
| XON743 | data-optimistic-class="…" - write one class name, like data-optimistic-class="liked". |

### table (parts/xon.table.js)

| Code | Message |
| --- | --- |
| XON800 | data-table on a <…> is not a XON table (that is <table data-table="orders"> ... </table>) - left to other scripts |
| XON801 | data-table="…" - give the table a name made of letters, like data-table="orders" (the name of your xon.data list) |
| XON802 | two tables are named "…" - every table needs its own name, because the filter box, the pager and the status line find their table by it |
| XON803 | data-table="…" - there is no list with this name yet. Make it before the table is used: xon.data('…', [ ... ]). To load the rows from the server write data-table-src="/address.json" instead. |
| XON804 | the table "…" has no <tbody> - put one row in it, like <tbody><tr><td>{name}</td></tr></tbody> |
| XON805 | data-page-size="…" - write how many rows one page shows, like data-page-size="20" |
| XON806 | data-sort="…" - write the name of one field of a row, like data-sort="total" |
| XON807 | data-type="…" - write data-type="number", data-type="date" or leave it out for text |
| XON808 | data-table-filter belongs on a text field, like <input type="search" data-table-filter="…" aria-label="Filter"> |
| XON809 | data-filter-fields="…" - write field names with commas between them, like data-filter-fields="customer,note" |
| XON810 | the table "…" has no <caption> - people who use a screen reader hear the caption as the name of the table. Add <caption>Orders</caption> as the first thing inside <table> |
| XON811 | the rows of the table "…" could not be loaded from … (…) |
| XON812 | … did not answer with the JSON a table needs. The server must send { "rows": [ { ... }, { ... } ], "total": 137 } with Content-Type: application/json |
| XON813 | … sent no "total" (the number of all rows, a number) - the table can not know how many pages there are. Send { "rows": [...], "total": 137 } |
| XON814 | data-row-key="…" - write the name of the field that is different in every row, like data-row-key="id" |
| XON815 | data-table-src="…" - the rows can only come from an address on this site, like data-table-src="/orders.json" |
| XON816 | the table "…" has no row to fill - write one row with blanks in the <tbody>, like <tr><td>{name}</td></tr> (or put it in a <template> next to rows the server rendered) |
| XON820 | … - there is no table named "…" on this page (the name is the value of data-table) |
| XON821 | xon.table.sort - "…" is not the name of a field |

### validate (parts/xon.validate.js)

| Code | Message |
| --- | --- |
| XON721 | data-rule="…" needs a number, like …:3<br>data-rule="…" is not a rule. The rules are match:#id, required-if:#id, min-words:3, max-words:50 and one-of:a\|b\|c. |
| XON722 | data-rule="…" - there is no field "…" in this form. Write the id of the other field, like …:#password |
| XON723 | data-error-in="…" - there is no element with id="…" to show the message in. |
| XON724 | data-rule, data-error-in and data-step work inside a <form>. Put this element in a form. |

### wireframes (parts/xon.wireframes.js)

| Code | Message |
| --- | --- |
| XON941 | layers/… (…): a name has only letters, digits, - _ and . (no space) |
| XON942 | unknown key "…" in wireframes.json is ignored (the keys are layout, pages, preload and url)<br>unknown key "…" in page … is ignored |
| XON943 | a list must be written in [ ], not as one string - …: nothing of it is shown |
| XON944 | the layout has no "@page", so the page is shown after the layout |
| XON945 | a layer took more than 8 seconds - loading the page the normal way |
| XON946 | a layer is missing or failed: … - loading the page the normal way<br>a layer is missing or failed: … |
| XON947 | layers/…: on...= and a script that is not plain JavaScript are taken out; write data-on-click |
| XON948 | the page name … has the folder in it. wireframes.json stays as it is: write … |
| XON949 | layers/… names …: a layer names only files of this site, an address that starts with … - it is not loaded (a style sheet from another site goes into index.html) |
| XON950 | "url" is the address of the home page, https://example.com - no canonical, og:url or sitemap<br>the page … is not a page address: write it like /about or /a/b (no . or .. part, no \, no control character) - it is left out<br>page …: "…" is text in " ", not a list or number - it is left out<br>page …: "…" holds a control character (a character you cannot see) - it is left out<br>page …: "image" is an address that starts with / or https:// - it is left out |
| XON951 | layers/…: the site's Content-Security-Policy or Trusted Types does not allow a script written in a layer. Move the code into a file and name it: <script src="/layers/name.js" defer></script>, or allow it in the site's policy |

## The official components (components/)

The accessible set of [ui.md](ui.md). Each prints its whole sentence.

| Code | Component | Message |
| --- | --- | --- |
| XON450 | `<xon-combobox>` | src="…" of <xon-combobox> - suggestions only come from this site, like src="/cities" |
| XON451 | `<xon-combobox>` | … must answer a JSON list, like ["Paris", "Rome"] or [{ "value": "FR", "label": "France" }] |
| XON455 | `<xon-table>` | <xon-table> needs a <table data-table="orders"> inside it (docs/table.md) |
| XON460 | `<xon-countdown>` | to="…" of <xon-countdown> is not a date and time - write one like to="2026-12-31T23:59:59Z" |
| XON461 | `<xon-countdown>` | <xon-countdown> needs to="2026-12-31T23:59:59Z" or a duration like duration="10m", "1h30m" or "90" (seconds) - found duration="…" |

## Ranges

| Numbers | Where |
| --- | --- |
| 100 - 257 | the core (and the parts request, resume, router, templates) |
| 400 - 414 | the components part |
| 450 - 461 | the official components |
| 601 - 632 | the live part |
| 651 - 666 | the offline part |
| 701 - 702 | the animate part |
| 721 - 724 | the validate part |
| 741 - 743 | the optimistic part |
| 800 - 821 | the table part |
| 850 - 864 | the lint part |
| 910 - 913 | the devpanel part |
| 941 - 951 | the wireframes part |
