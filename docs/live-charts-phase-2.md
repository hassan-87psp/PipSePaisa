# Live Charts — Phase 2 release gates

The production widget (tv.js) is an embedded cross-origin chart. Its internal drawings cannot be read and saved by PipSePaisa. Do not implement fake drawing persistence with localStorage or expose arbitrary JavaScript via eval/new Function in the website origin.

The staged SQL 519 establishes owner-only storage for layout state and private indicator definitions. It is not yet applied to production and does not itself execute indicator code.

Required before activation:
1. Obtain authorized Advanced Charts library access and a license covering the actual PipSePaisa distribution model, including authenticated features. Keep the licensed assets out of the public repository.
2. Obtain a licensed spot FX/metals and crypto feed with historical and streaming candles, verified symbol mapping, correct UTC timestamps and actual requested resolutions. Do not substitute the existing GC=F endpoint for spot XAUUSD.
3. Connect official chart save/load API and drawing persistence to the authenticated storage. Implement debounced saves, error/retry state, layout restore, logout/account switch cleanup and conflict handling.
4. Provide a per-user indicator editor with explicit language compatibility, size limits, validation, restricted execution outside the website origin, CPU/memory quotas, no ambient credentials/network access, and sanitized plotting results. Never execute arbitrary pasted code in the main app. Pine Script is not natively supported.
5. Test database grants and RLS with two separate authenticated accounts and anon, including attempted cross-account read/write, insert spoofing, ownership change and deletion. Do not use actual customer source code for tests.
6. Test drawing persistence and private indicator plots in real authenticated Chromium on desktop and mobile, reload, logout/login and separate browser context. Retain the embedded chart as a fallback until acceptance.

No licensed library files or user source code belong in this repository.
