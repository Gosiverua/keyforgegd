# Security

KeyForge is a fully client-side password/passphrase/PIN generator: no
backend, no accounts, no analytics. This document summarizes the security
posture so it's auditable rather than just asserted.

## Threat model

KeyForge's job is to produce secrets that are (a) genuinely
unpredictable and (b) not exposed to anything beyond the person who asked
for them. In scope: the RNG, the generated value's exposure surface
(DOM, clipboard), and the page's own resistance to being tampered with
or framed. Out of scope: attacks on the user's device, browser, or OS —
KeyForge can't protect against a compromised endpoint.

## Randomness

- All generation uses `crypto.getRandomValues()` (CSPRNG), never
  `Math.random()`, for every character, word, digit, and shuffle
  decision that ends up in a generated secret.
- Raw 32-bit output is reduced to a bounded range via **rejection
  sampling**, not `% max`. A naive modulo introduces a small bias
  toward low values whenever the range doesn't evenly divide 2^32; at
  the pool sizes this app uses, that bias was small but real. See
  `pasgen.js` → `cryptoRand()`.
- Character-class minimums and any user-forced "must include"
  characters are honored even in the rare fallback path where
  anti-pattern guards (no-repeat / no-sequential / no-weak-fragment)
  can't all be satisfied within the attempt budget — the UI discloses
  when this happens rather than silently generating something that
  doesn't match the stated settings.
- Decorative-only randomness (the entropy-bar cell-height jitter) is
  intentionally left on `Math.random()` — it has no bearing on any
  generated secret.

## Transport / headers

Deployed on Vercel; `vercel.json` sets real HTTP response headers
(not just meta tags, which can't carry all of these):

- `Content-Security-Policy` — `default-src 'self'` with no
  `'unsafe-inline'` anywhere. There is no inline `<script>` or
  `<style>` left in the app (the JSON-LD structured-data block is the
  only inline `<script>`, and it's inert, non-executable data).
- `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` — the app
  cannot be iframed, closing the clickjacking surface.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`,
  and HSTS with `preload`.
- `sw.js` is served `no-cache` so service-worker updates aren't held
  back by CDN/browser HTTP caching independent of the SW's own
  versioned cache.

An equivalent CSP meta tag also ships in each HTML page as a
defense-in-depth fallback (`frame-ancestors` is excluded there since
meta-delivered CSP doesn't support it — that protection comes from the
real header instead).

## Clipboard

Copying a generated value clears the clipboard 25 seconds later
(overwrites it with an empty string). This is disclosed in the copy
toast and the privacy policy. Known, accepted limitation shared with
other clipboard-clearing tools: if you copy something else in that
window, it's cleared too — there's no reliable, permission-free way
for a web page to check whether the clipboard still holds what it put
there.

## Third-party footprint

Zero runtime dependencies, zero third-party requests. Earlier versions
loaded Google Fonts on every page load (leaking IP + user-agent to
Google on each visit); current versions use only system font stacks,
so the app makes no request to any origin other than wherever it's
hosted.

## Reporting a vulnerability

Please open a GitHub issue on
[Gosiverua/keyforgegd](https://github.com/Gosiverua/keyforgegd), or
 this line with a preferred contact (gosiverdev@gmail.com)
if you'd rather route reports privately before they're public.
