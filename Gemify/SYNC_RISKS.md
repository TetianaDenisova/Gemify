# Sync risk register

What can still go wrong with cloud sync. Fixed items are removed, so the
numbers have gaps; they stay the same because older notes refer to them. The
full audit from 2026-09-12 is in git history. Last reviewed 2026-12-30.

| | Meaning |
|---|---|
| 🔴 | Sync or sign-in stops working until someone steps in |
| 🟠 | Data is lost, silently overwritten, or never arrives |
| 🟡 | Slow, noisy or confusing, but nothing is lost |

| # | Risk | Sev | Status |
|---|---|---|---|
| 13 | The sign-in email never sends, or has no code in it | 🔴 | check before launch |
| 2 | Web needs cross-origin isolation headers from the host | 🔴 | open |
| 3 | The service worker can keep a bad asset until the next deploy | 🟡 | open |
| 8 | An old app version erases columns it does not know | 🟠 | open |
| 11 | A wrong device clock wins every conflict | 🟠 | open |
| 10 | One failed photo upload stops the whole sync | 🟡 | open |
| 14 | The sign-in email is rate-limited | 🟡 | open |
| 19 | A nullable foreign key would stop a row syncing | 🟠 | cannot happen yet |
| 20 | Two dreams with the same `seed_key` would clash | 🟠 | cannot happen yet |
| 12, 15, 17 | Behaviour that is intended but can surprise | | by design |

## Check before launch

### 13. The sign-in email

Sign in with an address that is not on the Supabase team. A code must arrive
and work. None of this is visible from the repo; it is all dashboard state.

- **`500 Error sending confirmation email`:** open Supabase → Logs → Auth Logs
  first. The real SMTP error is there; the 500 hides it.
- **`525 Unauthorized IP address`** (the last cause seen, September 2026):
  Brevo's SMTP IP allowlist blocks Supabase. Keep the allowlist off, because
  Supabase does not promise a fixed address.
- **`535 Authentication failed`:** the username must be Brevo's SMTP login and
  the password an SMTP key, not an API key. The sender must be verified.
- **The email arrives without a code (13a):** the Magic Link template must
  contain `{{ .Token }}`. The default template does not.
- Brevo's `Last used on` only counts successful sends. `--` does not mean it
  was never contacted.

### After the next web deploy

`/assets/vendor/expo-sqlite/web/wa-sqlite/wa-sqlite.<hash>.wasm` must return
`200` with `content-type: application/wasm`, and `crossOriginIsolated` must be
`true` in the browser console. Without both, the web app has no database.

## Open

### 2. Cross-origin isolation headers

The web database needs `SharedArrayBuffer`, which browsers allow only with the
headers in `public/_headers`. A host or proxy that drops them breaks the whole
web app. Dev uses `credentialless` (`metro.config.js`) and production uses
`require-corp`, so a web build can work locally and fail in Safari.
`require-corp` also blocks any third-party font, script or image without CORP.

### 3. The service worker can keep a bad asset

`public/sw.js` caches any `200` response, and Cloudflare Pages answers a
missing asset with `200 text/html`. The HTML then stays cached under the
asset's URL. Every deploy starts a new cache, so it lasts until the next one.

### 8. An old app version erases columns it does not know

`toRemoteRow` sends only the columns this version has, and the server replaces
the whole `data` object. An old device editing a row removes the newer columns
of that row for everyone. Fix: merge `data` on the server.

### 10. One failed photo upload stops the whole sync

`uploadRowPhotos` throws inside the push loop, so rows without photos wait
too. It retries every sync, and Home shows a warning after two failures.

### 11. A wrong device clock wins every conflict

Conflicts compare the authoring device's clock. A clock that runs fast wins
until real time catches up; a slow one loses valid edits. Nothing compares it
with `server_updated_at`.

### 14. The sign-in email is rate-limited

"Send a new code" has no cooldown. Too many requests return `429
over_email_send_rate_limit`, shown to the user as raw text.

## Cannot happen yet

- **19:** `toRemoteRow` skips a row whose foreign key is null, with no error.
  Every synced foreign key is `NOT NULL` today; check this before adding one
  that is not.
- **20:** `dreams.seed_key` is UNIQUE and nothing resolves a clash. Nothing
  writes it today. A clash would leave that dream waiting in `sync_parked`.

## By design

- **12:** signing into a second account uploads this device's journey into it.
- **15:** restoring a backup counts as the newest edit, so it overwrites the
  same rows on other devices.
- **17:** rows from a table this version does not know hold the cursor back, so
  an outdated app re-reads more on every sync.
- Photos orphaned in the bucket before 2026-12-29 are not cleaned up.
