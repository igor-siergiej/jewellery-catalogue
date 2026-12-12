# Analytics

The web app reports to a self-hosted Umami v3 instance (same-origin `/pulse`; the host and website id come from `/config.json`). This is an internal tool with one user, so it captures everything: there is no consent banner and no redaction apart from passwords. Nothing is sent when `analytics.enabled` is `false`, the host is missing, or the visitor has `localStorage['umami.disabled']` set.

Code: `packages/web/src/utils/analytics/`.

| File | What |
|---|---|
| `index.ts` | The wrapper: `track`, `identify`, `startReplay`, `setSuperProperties`. Loads `<host>/p.js`, holds up to 200 events (and the latest identity) until it has loaded, then loads `<host>/recorder.js` and starts session replay. |
| `autoCapture.ts` | Installed from `index.tsx` after `loadTracker()`. Everything below that no component asks for. |
| `payload.ts` | Event data is flattened to dotted keys, strings are cut to 500 characters (Umami's limit), only strings, numbers and booleans are kept, at most 50 properties. |
| `urlPattern.ts`, `selector.ts`, `fields.ts`, `clickDetector.ts`, `eventDetails.ts` | The pure parts (path and route patterns, CSS paths, field values, rage/dead clicks, error and shortcut helpers), each with unit tests. |
| `components/AnalyticsIdentity` | Calls `identify(userId, claims)` after login, on a login switch and on every token refresh. |

## On every event (super-properties)

`route` (pattern, e.g. `/designs/:id`), `pathname`, `search`, `viewport`, `screen`, `dpr`, `colorScheme`, `language`, `timezone`, `online`, `connection.{effectiveType,downlink,rtt,saveData}`, `appVersion`, `standalone` (installed PWA), `visibility`. An event's own data wins when a key clashes.

## Automatic events

| Event | Fields |
|---|---|
| `click` | `tag`, `role`, `aria-label`, `text`, `id`, `name`, `data-testid`, `href`, `selector`, `x`, `y` |
| `rage_click`, `dead_click` | as `click`. Rage: three clicks on one element within 700 ms. Dead: a button or link click with no DOM change and no route change within 1 s |
| `field_focused`, `field_blurred`, `input_changed` | `field_name`, `field_type`, `field_label`, `form_id`, `form_name`, `value` (full text, checkbox state, chosen option), `time_in_field_ms` (blur), `input_events` (change). Text input is debounced to 800 ms per field |
| `form_submitted` | `form_id`, `form_name`, `action`, `method`, `field_count`, `values.<field>` |
| `scroll_depth` | `depth` (25, 50, 75 or 100, once per route view), `milestones`, `percent` |
| `time_on_page`, `tab_hidden`, `tab_visible`, `page_unload` | active milliseconds per route view (on tab hide, page hide and route change), `hidden_ms`, `session_ms` |
| `route_changed` | `from`, `to`, `from_route`, `to_route`, `trigger`, `navigation_duration_ms` (until the new view has painted) |
| `js_error`, `unhandled_rejection`, `console_error`, `resource_error` | `message`, `name`, `stack` (top 5 frames), `source`, `line`, `col`; `tag` and `url` for resources |
| `api_request` | `method`, `path` (ids as `:id`), `url`, `status`, `ok`, `duration_ms`, `request_size`, `response_size`, `error_message` on failure. Only the app's own `/api/*` calls, never `/api/logs` or the analytics host |
| `web_vital` | `metric` (LCP, CLS, INP, FCP, TTFB), `value`, `rating`, `delta`, `navigation_type` |
| `copy`, `cut`, `paste`, `contextmenu`, `keyboard_shortcut`, `beforeprint`, `online`, `offline`, `pwa_installed`, `sw_update_available`, `window_resized` | clipboard text and length, the shortcut as `Ctrl+K` (modifier combinations only, never plain typing), old and new window size |

Feature events fired by components (`design_viewed`, `search_performed` with the search term, `favourite_added`, the Etsy push events, ...) go through the same `track()`.

## Passwords

A password field's value is never sent: it appears as `[password]` in `input_changed`, `field_blurred`, `form_submitted` and clipboard events, and keystrokes in it are not reported as shortcuts.

## Session replay

`startReplay()` runs once the tracker has loaded. Whether the recorder records is decided by the Umami website settings, which the operator controls.

## Sending on page hide

Umami's tracker posts with a keepalive `fetch`, so `time_on_page` and `page_unload` fired from `visibilitychange` and `pagehide` survive the page going away.

## Content-Security-Policy

The app sets none. If one is added, it must allow scripts and `connect-src` from the `/pulse` host only.
