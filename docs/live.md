# Live: keep this current

The part **live** keeps a piece of the page, or a `xon.data` store, up to date while the page is open: the server
sends, the page follows. It also keeps a store the same in every open tab of your site.

You write one attribute. The file `parts/xon.live.js` is downloaded the first time a page uses it; pages that do not
use it never ask for it.

## The plain words

| You write | What happens |
| --- | --- |
| `<div data-live="/events/news"></div>` | The element is kept current by a stream from that address (Server-Sent Events). |
| `data-live-into="cart"` | The stream changes the store `cart` (the one you made with `xon.data('cart', …)`) instead of the element. |
| `data-live-swap="inner"` | How HTML from the stream goes in: `inner` (replace the content, the default), `append`, `prepend`, `morph`. |
| `data-live-max="50"` | With `append` / `prepend`: keep only the newest 50 children. With `data-live-into`: lists that grow by `push` keep the newest 50. |
| `data-live-status="news-status"` | The element with that id says "Reconnecting…" while the connection is being restored, and nothing otherwise. |
| `data-live-reconnecting="Trying again…"` | Your own words (your own language) instead of "Reconnecting…". |
| `data-live-ws` | Use a WebSocket instead of Server-Sent Events: `<div data-live="/socket" data-live-ws></div>`. |
| `data-live-stopped="No live news."` | Your own words for the status element when the part has stopped trying (see "Reconnecting"). |
| `data-live-credentials` | Send cookies to **another site the page listed** (`withCredentials`). On your own site cookies always travel. |

The address must be on your own site: `/events/news`, or `events/news` (below the folder of your application). An
address on another site is refused unless the page listed that site with `xon.config({ allowOrigins: ['https://live.example'] })`.

The part writes these for you:

- `data-live-state="connecting"`, `"open"` or `"closed"` on the element - style it with CSS, for example
  `[data-live-state="closed"] { opacity: .6 }`;
- `aria-busy="true"` while the very first connection is being made;
- `aria-live="polite"` on an element that receives HTML, so a screen reader announces the news without interrupting.
  If you wrote an `aria-live` yourself (`aria-live="off"` for a busy feed), yours stays;
- `role="status"` on the status element, unless it has a role or `aria-live` already;
- an event `xon:live` on the element each time the state changes (`event.detail.state`, `event.detail.url`).

### Example: a headline that the server changes

```html xon-example=live-news
<h2 id="news-title">Latest</h2>
<section id="news" data-live="/events/live-news" data-live-status="news-status" aria-labelledby="news-title">
  <p>Loading the latest headline</p>
</section>
<p id="news-status"></p>
```

What the server answers at that address (this short answer ends with `close`, so the page stops listening - a real
stream stays open and keeps sending):

```html xon-server=live-news /events/live-news type=text/event-stream plain
event: fragment
data: <p id="headline">Rain stops at noon</p>

event: close
data: done

```

```text xon-expect=live-news
text #headline = Rain stops at noon
attr #news aria-live = polite
attr #news-status role = status
attr #news data-live-state = closed
```

### Example: a store that the server changes

```html xon-example=live-cart
<p>Items in your cart: <strong id="cart-count" data-text="cart.count"></strong></p>
<p>Last added: <span id="cart-last" data-text="cart.last"></span></p>
<div id="cart-live" data-live="/events/live-cart" data-live-into="cart"></div>
```

```js xon-example=live-cart
xon.data('cart', { count: 0, last: 'nothing yet', items: [] });
```

```html xon-server=live-cart /events/live-cart type=text/event-stream plain
data: {"set": {"count": 2, "last": "green tea"}}

data: {"push": {"items": {"id": 7, "name": "green tea"}}}

event: close
data: done

```

```text xon-expect=live-cart
text #cart-count = 2
text #cart-last = green tea
attr #cart-live data-live-state = closed
```

### Example: a feed that keeps the newest three

```html xon-example=live-feed
<h2 id="feed-title">Activity</h2>
<ul id="feed" data-live="/events/live-feed" data-live-swap="append" data-live-max="3" aria-labelledby="feed-title"></ul>
```

```html xon-server=live-feed /events/live-feed type=text/event-stream plain
event: fragment
data: <li>Ada signed in</li>

event: fragment
data: <li>Grace paid an invoice</li>

event: fragment
data: <li>Linus opened a ticket</li>

event: fragment
data: <li id="newest">Ada signed out</li>

event: close
data: done

```

```text xon-expect=live-feed
count #feed li = 3
text #feed li:first-child = Grace paid an invoice
text #newest = Ada signed out
```

## From your own script

```js
xon.part('live').then(function (live) {
  var handle = live.connect('/events/cart', {
    data: 'cart',                              // the store to keep current
    max: 50,                                   // lists that grow by "push" keep the newest 50
    message: function (message) { },           // every data message, already parsed (optional)
    state: function (state) { }                // 'connecting' | 'open' | 'closed' (optional)
  });
  // handle.state, handle.url, handle.close()
});
```

| Function | What it does |
| --- | --- |
| `xon.parts.live.connect(address, options)` | Opens (or joins) the stream. Options: `data`, `max`, `ws: true`, `message`, `state`. Returns `{ url, state, close() }`, or `null` when the address was refused. |
| `xon.parts.live.close(element)` | That element stops using its stream. |
| `xon.parts.live.close('/events/news')` | Closes that stream for everybody on the page. |
| `xon.parts.live.state('/events/news')` | `'connecting'`, `'open'` or `'closed'`. |
| `xon.parts.live.bind(element)` | Binds one element by hand (the page does this for you). |
| `xon.parts.live.sync(name)` / `unsync(name)` | Start / stop the cross-tab sync of a store (see below). |
| `xon.parts.live.options` | `backoff` (1000 ms), `cap` (30000 ms), `pause` (30000 ms), `maxMessage` (1048576 characters). |

## Level 3: the symbol form

| Plain word | Symbol form |
| --- | --- |
| `data-live`, `data-live-into`, `data-live-ws`, `data-live-swap`, `data-live-max`, `data-live-status` | none yet |

There is **no symbol form yet**: the `data-xon` language has no trigger that opens a stream, and a part cannot add
one. What works today in `data-xon` is reacting to the state: `data-xon="@xon:live$showState($event)"` on the element
(or any parent) runs your function `showState` when the stream opens, closes or reconnects.

## What the server must send

### Server-Sent Events (the default)

Answer the address with `Content-Type: text/event-stream` and keep the answer open. Each message is a few lines of
text followed by an empty line.

**1. Data for a store** - a message without an event name (or with `event: message`). The `data:` line is one JSON
object with any of these four keys. They are applied in this order: `set`, `merge`, `push`, `remove`.

| Message | What it does to the store the page named |
| --- | --- |
| `{ "set": { "count": 3, "user.name": "Ada" } }` | Sets each path to its value. Missing objects on the way are created. |
| `{ "merge": { "user": { "role": "admin" } } }` | Merges into the store: objects are merged key by key, everything else is replaced. |
| `{ "push": { "items": { "id": 7 } } }` | Adds the value to the end of the list at that path (the list is created when there is none). |
| `{ "remove": { "items": 0 } }` | Removes position 0 of the list at that path. |
| `{ "remove": { "items": { "id": 7 } } }` | Removes every item of the list whose fields equal the ones given. |
| `{ "remove": { "flags": "beta" } }` | Removes the key `beta` of the object at that path. |

A path is plain names joined by dots: `user.name`, `items.0.name`. When the store itself is a list
(`xon.data('todos', [])`), use the empty path: `{ "push": { "": "buy milk" } }`.

**2. HTML for the element** - a message with `event: fragment`. The `data:` lines are the HTML.

```text
event: fragment
data: <li>Ada signed in</li>

```

The event name `fragment` is the marker that says "this is a piece of HTML for this page". For a stream it means the
same as the answer header `X-Xon-Fragment: 1` means for an ordinary request - but by default it gets LESS trust:

- the HTML goes through the sanitizer (`<script>`, `onclick=` and `javascript:` addresses are removed);
- XON in it is bound only where a person then acts: `data-xon` tokens with an event of the person
  (`@click$pick()`, `@input$search($this.value)`) and the plain words that do not load or send
  (`data-text`, `data-if`, `data-toggle`, `data-on-click` ...). They can only call functions the page offered
  with `xon.use`, and a non-auto function only on a real click / key press / input on its own element;
- everything that would run or ask the server **by itself** is taken out before binding (reported once, XON632):
  tokens without an event, `@load` `@init` `@visible` `@every` `@destroy`, every `#request`, `%template` and
  `~/route`, the classic `&` forms, and `data-load`, `data-every`, `data-show-result-in`, `data-instant`,
  `data-load-into`, `data-live*`, `data-offline*`, `data-require` ...

`data-live-bind` on the element is the explicit opt-in: then a fragment is bound like a marked fragment of an ordinary
request (it may also load, poll and submit - writes still need a person's click and `xon.http.allowWrites`).
Use it only for a stream whose HTML your own server writes completely.

```html
<ul data-live="/events/feed" data-live-swap="append"></ul>                 <!-- default: passive + clickable -->
<section data-live="/events/board" data-live-bind></section>                <!-- opt-in: fully bound -->
```

HTML sent without that event name is never treated as HTML.

**3. Stop** - a message with `event: close` (it needs a `data:` line, any text) tells the page to stop listening and
not to come back. Without it, the page reconnects when the connection ends.

Useful extras of Server-Sent Events, all handled by the browser:

- `id: 42` - the page remembers the last id. When it reconnects, the browser sends the header `Last-Event-ID: 42`, so
  you can send what was missed. When the part itself has to open a new connection (after an error answer, or when a
  hidden tab is shown again), the id comes as the address parameter `?last-event-id=42` instead - read both.
- `retry: 5000` - how long the browser waits before its own reconnect.
- a line that starts with `:` is a comment - send one every 20 seconds or so to keep proxies from closing the line.

Element or store? An element **with** `data-live-into` takes the data messages (and ignores fragments). An element
**without** it takes the fragments. Both may share one address: the page opens one connection per address.

#### A PHP endpoint

```php
<?php
// events/cart.php - one message every time the cart changes
header('Content-Type: text/event-stream');
header('Cache-Control: no-store');
header('X-Accel-Buffering: no');              // nginx: do not hold the answer back
while (ob_get_level() > 0) { ob_end_flush(); }
session_write_close();                        // do not block the visitor's other requests

$last = $_SERVER['HTTP_LAST_EVENT_ID'] ?? ($_GET['last-event-id'] ?? '0');
$last = (int) $last;
echo "retry: 3000\n\n";

while (!connection_aborted()) {
    foreach (cart_changes_since($last) as $change) {          // your own function
        $last = $change['id'];
        echo 'id: ' . $last . "\n";
        echo 'data: ' . json_encode(['set' => ['count' => $change['count']]]) . "\n\n";
    }
    echo ": still here\n\n";                  // a comment keeps the connection alive
    flush();
    sleep(2);
}
```

To send HTML from PHP, write every line of it after its own `data: `:

```php
<?php
function send_fragment(string $html, string $id = ''): void {
    echo "event: fragment\n";
    if ($id !== '') { echo 'id: ' . $id . "\n"; }
    foreach (explode("\n", $html) as $line) { echo 'data: ' . $line . "\n"; }
    echo "\n";
    flush();
}
send_fragment('<li>' . htmlspecialchars($user) . ' signed in</li>', '43');
```

#### A Node endpoint

```js
const http = require('http');
const clients = new Set();

http.createServer(function (req, res) {
  if (req.url.split('?')[0] !== '/events/news') { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  res.write('retry: 3000\n\n');
  clients.add(res);
  req.on('close', function () { clients.delete(res); });
}).listen(8080);

function send(event, id, text) {
  const lines = String(text).split('\n').map(function (line) { return 'data: ' + line; }).join('\n');
  const message = (event ? 'event: ' + event + '\n' : '') + (id ? 'id: ' + id + '\n' : '') + lines + '\n\n';
  clients.forEach(function (res) { res.write(message); });
}

// data for a store:   send(null, '42', JSON.stringify({ set: { count: 3 } }));
// HTML for an element: send('fragment', '43', '<li>Ada signed in</li>');
setInterval(function () { clients.forEach(function (res) { res.write(': still here\n\n'); }); }, 20000);
```

### WebSocket (`data-live-ws`)

```html
<div data-live="/socket" data-live-ws data-live-into="cart"></div>
```

The address is turned into `ws://` or `wss://` **of the page's own site** (`https` pages use `wss`). Another host is
only used when the page listed it in `allowOrigins` (as `https://host`).

A WebSocket has no event names, so everything travels in one JSON object per **text** message:

| Key | Meaning |
| --- | --- |
| `set`, `merge`, `push`, `remove` | Exactly as above. |
| `"fragment": "<li>…</li>"` | HTML for the elements without `data-live-into` (sanitized, exactly as above). |
| `"id": "42"` | Remembered; sent as `?last-event-id=42` when the page reconnects. |
| `"close": true` | Stop and do not reconnect. |

The page **never sends** anything on the socket. To send something to the server, use a form or a request as usual.

`data-live-ws="/socket"` without `data-live` is also understood, but only on pages that already have the part
(a `<script src="…/parts/xon.live.js"></script>` after the core): the attribute that downloads the part by itself is
`data-live`. Prefer `data-live="/socket" data-live-ws`.

## Reconnecting

- When a stream ends, the browser reconnects by itself (after its `retry` time) and resumes with `Last-Event-ID`.
- When that fails too, or the server answers with an error, the part retries: after about 1 second, then 2, 4, 8 …
  up to 30 seconds, each wait shortened by a random amount so that many pages do not come back at the same moment.
  WebSockets always reconnect this way.
- A tab that stays hidden for more than 30 seconds closes its streams; they are reopened the moment the tab is shown.
- When the last element that uses an address leaves the page, the connection is closed.
- While reconnecting, the element has `data-live-state="connecting"` and the status element says "Reconnecting…".
- When the network comes back (the browser's `online` event), a stream that is waiting for its next attempt tries
  again at once instead of sitting out the rest of a long wait. A stream that is open is left alone.

### An address that keeps failing: slow down, then stop

- A stream counts as working again only when it stayed open for `options.stable` (5 seconds). A server that accepts
  the connection and drops it at once therefore does **not** reset the wait: the waits keep doubling, as for a
  server that does not answer at all.
- After `options.giveUp` (12) attempts in a row without a working stream, the part **stops trying**: the element gets
  `data-live-state="closed"`, the status element says "Live updates stopped. Reload the page to try again." (or the
  words of `data-live-stopped`), and `XON627` is reported once. With the default waits that is after about four
  minutes. `options.giveUp = 0` never stops.
- A stopped stream gets a fresh round of attempts when the network comes back (`online`), when the tab is shown again
  after being hidden, or when your script calls `xon.parts.live.reconnect('/events/news')` (or `reconnect()` for every
  stream) - for example from a "Try again" button.

## Cookies to another site (`withCredentials`)

A stream on your own site always carries the visitor's cookies. A stream to another site the page listed in
`xon.config({ allowOrigins })` carries **no** cookies unless you ask:

```html
<div data-live="https://live.example/events/me" data-live-credentials data-live-into="me"></div>
```

```js
xon.parts.live.connect('https://live.example/events/me', { data: 'me', credentials: true });
```

That server must answer with `Access-Control-Allow-Origin: https://your.site` (your exact origin, not `*`) and
`Access-Control-Allow-Credentials: true`, or the browser refuses the stream. Only ask for this when the other site
really needs to know who is watching. It has no effect on a WebSocket (the browser decides about cookies there).

## The same store in every tab

```js
xon.data('cart', { count: 0 }, { sync: true });
```

Every open tab of your site that runs this line keeps the same `cart`: change it in one tab and the others follow.
A tab opened later asks the others for the current state. Only stores made with `{ sync: true }` are shared.

```html xon-example=live-sync
<p>Clicks in all tabs: <strong id="clicks" data-text="counter.clicks"></strong></p>
<button id="more" data-on-click="addClick">Count a click</button>
```

```js xon-example=live-sync
xon.data('counter', { clicks: 0 }, { sync: true });
xon.use(function addClick() { xon.data('counter').clicks++; });
```

```text xon-expect=live-sync
text #clicks = 0
click #more
click #more
text #clicks = 2
```

How it works: the browser's `BroadcastChannel('xon:' + name)` (or the `storage` event in a browser without it)
carries the whole store as JSON with a counter. The message with the higher counter wins (the last writer wins); the
store's own objects are updated in place, so everything bound to them keeps working.

## What a message can never do

- choose the store: only the store named by `data-live-into` / `{ data }` is changed. A path like `other.name` is a
  path *inside* that store;
- reach a prototype: any path or key named `__proto__`, `constructor` or `prototype` is refused and reported;
- run code: data is parsed as strict JSON; HTML is sanitized; nothing is ever evaluated;
- call a function by itself, navigate, or make the page send a request: a fragment's XON waits for a person's
  click or key press, and markup that loads or sends by itself is taken out (unless the element has `data-live-bind`).

Anything that does not fit is ignored and reported once per stream through `xon.onError` (codes XON601 - XON631).

## Limits

- Other event names than `message`, `fragment` and `close` are not seen at all (the browser only hands over the
  names a page listens for).
- Browsers allow about six open HTTP/1.1 connections per site, shared by all tabs. Serve streams over HTTP/2, and
  prefer one stream with several kinds of messages over many streams.
- A page with a `Content-Security-Policy` needs `connect-src 'self'` (the default when `connect-src` is not set).
- Cookies are sent to your own site only. A stream on another listed site gets no cookies and must allow your site
  with `Access-Control-Allow-Origin`.
- `inner` replaces the content: keyboard focus inside the element is lost. Use `append`, or `morph` (needs the part
  `xon.morph.js`), for regions people type in.
- The attributes are read once, when the element is bound. To change the address, replace the element.
- Create the store (`xon.data('cart', …)`) before the stream writes to it; a store that does not exist yet is created
  empty, and a later `xon.data('cart', { … })` would replace it.
- Cross-tab sync sends the whole store on every change: keep synced stores small (a message above 1 MB is ignored).
  Two tabs changing different keys at the very same moment: one whole store wins.
- Messages longer than `xon.parts.live.options.maxMessage` characters are ignored.
