# Offline: the site keeps working without a network

The part **offline** saves the pages you list and the files (scripts, styles, images, fonts) a visitor has seen,
shows them again when there is no network, and keeps the forms a person sends while offline until the network is
back. You write one attribute on `<html>` (or `<body>`):

```html
<html lang="en" data-offline data-offline-pages="/, /pricing" data-offline-fallback="/offline.html">
```

`data-offline` is read **only on `<html>` or `<body>` of the page**. On any other element (for example in a
fragment loaded later) it is ignored and reported (`XON665`): content a server sends can never start a service
worker.

Two files do the work:

- `parts/xon.offline.js` - the page side. Downloaded the first time a page has `data-offline`; other pages never ask
  for it.
- `xon.sw.js` - the **service worker** (the browser's own helper that answers requests while there is no network).
  The build writes it to **`dist/xon.sw.js`**, next to the core. By default the part starts the `xon.sw.js` that sits
  **next to the core file** (the folder above `parts/`). The simplest setup is the core and `xon.sw.js` at the
  **root of your site** (`https://your.site/xon.sw.js`).

The worker file and its scope are set **from your script only**, never from markup (a worker is code that keeps
running in the browser):

```js
// app.js, loaded with defer after the xon script
xon.config({ offline: { worker: '/xon.sw.js', scope: '/' } });
```

`scope` defaults to `/` (or `xon.path + '/'` when your application has a path). A worker that is not in the
folder of its scope needs the header `Service-Worker-Allowed` (see "A worker in a sub-folder").

Service workers only run on `https://` addresses (and on `http://localhost` while you develop). On a plain `http://`
address the pages are not saved, but the form queue still works.

## The plain words

| You write (on `<html>`) | What happens |
| --- | --- |
| `data-offline` | Starts the worker (`xon.sw.js` next to the core, or the one named in `xon.config({ offline: { worker } })`). A value (`data-offline="/x.js"`) is ignored and reported (`XON666`). |
| `data-offline-pages="/, /pricing"` | These addresses are saved right away, before the visitor opens them. By default they are the **only** pages, fragments and data answers that are saved. |
| `data-offline-save="all"` | Also save the other pages, fragments and data answers a visitor opens - but only those the server marks `Cache-Control: public`. |
| `data-offline-fallback="/offline.html"` | Shown (at the address that was asked for) when a page was never saved and there is no network. Saved when the worker starts. |
| `data-offline-version="3"` | Change the value to throw every saved copy of the old version away. |
| `data-offline-max="80"` | How many entries of each kind are kept (pages, fragments, data, files). The oldest go first. 5 to 500, default 80. |
| `data-offline-assets="network-first"` | Scripts, styles, images and fonts come from the network first. The default is the saved copy first. |
| `data-offline-status` (on any element) | The element says what is going on: "You are offline.", "2 changes are waiting to be sent." … |

The options travel in the address of the worker (`/xon.sw.js?v=3&max=80…`), so they survive every restart of the
worker.

## What is saved, and how it is served

| What | How |
| --- | --- |
| Pages (navigations) | **Network first**: online, the visitor always gets the newest answer, and a listed page is saved again. Without a network: the last saved copy, else the fallback page, else the browser's usual error. The worker never invents a page. |
| Fragments (`X-Xon-Fragment: 1`) | Network first, the saved copy without a network (listed addresses, or `data-offline-save="all"` + `public`). They are kept in a **cache of their own**, so a fragment is never shown as a page, and a page never put in as a fragment. An answer that says `Vary: X-Xon-Fragment` is honoured. |
| Other requests (JSON, text) | Network first, the saved copy without a network (also a cache of their own; same rule as fragments). |
| Scripts, styles, images, fonts | **Saved copy first**, refreshed in the background: the page starts at once, and the next load gets the new file. |

Answers that come from a saved copy carry the header `X-Xon-Offline: cache`.

**What is saved by default**: only the addresses in `data-offline-pages`, the fallback page, and scripts, styles,
images and fonts. A request of a signed-in visitor carries cookies, and a worker cannot tell whether an answer
belongs to one person - so nothing else is kept unless you say so. With `data-offline-save="all"` other pages,
fragments and data answers are saved too, **only** when the server sends `Cache-Control: public` (or the request was
made with `credentials: 'omit'`).

**Never saved** - whatever the page says:

- answers to `POST`, `PUT`, `PATCH` and `DELETE` (only `GET` is ever saved);
- answers with `Cache-Control: no-store` or `Vary: *`;
- errors (any status other than 200) and answers larger than 5 MB;
- requests to other sites (they go to the network untouched);
- **personal answers** - `Cache-Control: private`, `Vary: Cookie`, a request with an `Authorization` header - unless
  the address is in your own `data-offline-pages` list.

Rule of thumb for your server: send `Cache-Control: no-store` with anything that belongs to one person (an account
page, a basket, a message list). Then it is never kept on a shared computer.

## A worker in a sub-folder

A worker only sees the pages of its own folder and below. `/xon.sw.js` sees the whole site; `/assets/xon.sw.js` sees
only `/assets/…`. Name the file from your script (`xon.config({ offline: { worker: '/assets/xon.sw.js' } })`). If you
cannot put the file at the root, make your server send this header **with the worker file**:

```text
Service-Worker-Allowed: /
```

It tells the browser that this file may look after pages above its folder. Without it the part reports `XON663` and
says exactly which of the two fixes to make. Nothing else breaks: the page works as if `data-offline` was not there.

**Trusted Types.** Under `require-trusted-types-for 'script'` the worker address is handed to the browser as a
`TrustedScriptURL`: through the core's `xon` policy when the core offers it to the parts, else through the part's
own policy `xon-offline`. Allow both names: `trusted-types xon xon-offline`.

## Forms sent without a network

A form that XON sends (`data-show-result-in`, an `@submit#post:` token, a boosted form) and that a person submits while
the browser is offline is **stored on the device** instead of being lost:

- the form gets `data-offline-queued`, and every `data-offline-status` element says "You are offline. 1 change will be
  sent when you are back online.";
- when the network is back, the waiting forms are sent **in order, oldest first**. When the server does not answer
  or is in trouble (5xx), the queue stops there and keeps that form and the ones after it for the next try;
- each replay carries `X-Xon-Idempotency-Key: <uuid>` (the same key every time this submission is tried) and
  `X-Xon-Replayed: 1`, with the CSRF token of the page (same session, see below). **Make your server remember the keys it has handled**
  and answer a repeated key with the first result: a form is then never saved twice, even when the network dropped
  after the server got it;
- a form an earlier visit left behind is sent by the next page of the site that allows its address - **in the same
  session only** (next section).

### A saved form belongs to the session it was made in

Each stored form carries the origin of the page and a **hash** of the session it was made in: the `content` of
`<meta name="xon-session" content="…">` in `<head>` when the page has one, else the CSRF token. Before a form is sent
again, the hash is compared with the page's current one. A form made in another session (someone signed out, or
another person signed in on the same computer) is **thrown away and reported (`XON659`), never sent** - so a change
one person made is never sent with the cookies of the next person.

- Put `<meta name="xon-session" content="…">` on your pages with a value that changes on every sign-in and
  sign-out (for example a hash of the session id - never the session id itself). Then a CSRF token that changes
  within one session does not lose the waiting forms, and the fresh token is used for the replay.
- Without that tag the CSRF token is the session: a new token throws the waiting forms away.
- When the session of a page differs from the one of the last page of this site, the saved copies and the waiting
  forms of the other session are removed before anything is shown from them.

### Sign-out

On sign-out, remove everything this device kept for that person - the waiting forms **and** every saved page,
fragment and file:

```js
// app.js - on your sign-out button, before the sign-out request
document.dispatchEvent(new CustomEvent('xon:signout'));   // or: xon.parts.offline.clear('all')
```

Events (they bubble from the form, or from the document when the form is gone):

| Event | detail |
| --- | --- |
| `xon:offline-queued` | `{ key, url, method, count }` - stored for later |
| `xon:offline-sent` | `{ key, url, method, status, count }` - the server took it |
| `xon:offline-failed` | `{ key, url, method, status, count, kept }` - no answer, or the server is in trouble (5xx, 408, 425, 429): `kept: true`, it stays first in line and the queue stops. Any other refusal (4xx): reported as `XON657` and removed from the queue (the result element says so). |

**Never stored** (secure by default):

- a form with a password field, or a field with `autocomplete="current-password"`, `new-password`, `one-time-code`,
  `cc-number` or `cc-csc` (`XON651`) - such a form is only sent while online;
- a form to an address the page did not allow with `xon.http.allowWrites('/save')`;
- a submit no person made: `form.requestSubmit()` from a script, a dispatched `submit` event;
- a form whose files are larger than `xon.parts.offline.maxFileBytes` (1 MB, `XON652`), or more than 100 waiting
  forms (`XON653`).

A stored record is checked again before it is sent (shape, origin, session, and a checksum of its content): a record
that something else put into the storage, or that was changed there, is thrown away and reported (`XON655`), never
sent. **A script of your own site is trusted**: it could write a record with the right checksum - or simply send the
request itself. The checks are there against damaged records, records of another application and replay into
another session, not against code running on your site (that is what the CSP and the sanitizer are for). A page that does not allow the
address of a waiting form sends nothing and says what is missing (`XON656`).

## Status texts in your own words

```html
<p data-offline-status
   data-offline-text-offline="Brak sieci ({count})"
   data-offline-text-pending="Czeka: {count}"></p>
```

The texts are `data-offline-text-offline`, `-pending` and `-online`; `{count}` is the number of waiting forms. Put
them on the status element, or once on `<html>` for every status element. The element gets `role="status"` (unless
it has a role or `aria-live`), `data-state="online | offline | pending"` and `data-offline-count`. `<html>` gets
`data-offline-state` for your CSS.

## From your own script

| Call | Does |
| --- | --- |
| `xon.parts.offline.ready` | A promise of the worker registration once the worker controls the page (`null`: no worker). |
| `xon.parts.offline.queue()` | Promise of the waiting submissions, oldest first: `[{ key, url, method, at, fields }]`. |
| `xon.parts.offline.flush()` | Send what is waiting now. Promise of `true` when the queue is empty afterwards. |
| `xon.parts.offline.clear()` | Forget the waiting submissions. `clear('cache')` empties the saved pages and files; `clear('all')` both - call it (or dispatch `xon:signout`) on sign-out. |
| `xon.parts.offline.update()` | Look for a new worker file now and let it take over. |
| `xon.parts.offline.canInstall()` | `true` when the browser offered to install the site as an app. |
| `xon.parts.offline.installPrompt()` | Shows the browser's install question. Promise of `'accepted'`, `'dismissed'` or `'unavailable'`. Call it from a click. |

`xon:offline-installable` fires on the document when the browser offers the install question - show your own
"Install" button then.

## An installable site (manifest)

The browser offers to install a site only when it has a worker (this part) **and** a web app manifest. Add one file
and one line:

```html
<link rel="manifest" href="/site.webmanifest">
```

```json
{
  "name": "My Shop",
  "short_name": "Shop",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#1d4ed8",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icon-maskable.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

- Serve it as `application/manifest+json` from your own site; list `start_url` in `data-offline-pages` so the app
  opens without a network.
- `theme_color` should match `<meta name="theme-color">`; pick a contrast of at least 4.5:1 for the text you put on it.
- Ask with `installPrompt()` only after a person clicked your own button - never on page load.

## Limits

- The browser may delete saved copies when the device runs out of space. Treat them as a convenience, not storage.
- `Set-Cookie` is hidden from every worker, so the worker cannot see it; mark personal answers with
  `Cache-Control: private` or `no-store`.
- "A person made this submit" is checked with `event.isTrusted` and the browser's user activation. A script that
  runs within a few seconds of a real click still counts as that click.
- The install question (`beforeinstallprompt`) exists in Chromium browsers only; elsewhere `installPrompt()` answers
  `'unavailable'` and people install from the browser menu.
- Tested in Chrome. Eviction under storage pressure is not tested.
