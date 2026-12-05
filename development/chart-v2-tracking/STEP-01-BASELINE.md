# Step 01 — baseline / reconciliation record, 2026-12-05

- Main at start: 2b93e4026b0521ed6c1d05f44ddf188ac95ce46e (merged PR #88 storage-only). Development start: 0ced7804d8e61b988a09b921d3cee5c0aa7817fd, PR #80, main was exact merge base; 69 ahead, zero behind, 59 changed files.
- Development correction: ce3cf18010e55c9b13f9ac4c83a7c6c1fa93ded4. No forced update, no main integration, no production deployment, no new provider, no runtime activation.
- PR #84 merged c115ee1f4723692373ac938c38d8dcf35c0c5c95, drawing/attribution release. PR #83 is stale/diverged, its attribution work was included in #84; do not merge wholesale. PRs #77, #64, #61 are older conflicting branches; retain, reconcile per-file before closing (no blind merge). PR #59 unrelated finance work not touched.
- Main branch security, quality, permission and sitemap runs: 47499815653, 47499815664, 47499815649, 47499815624 all success. These are not deployment IDs. Latest exact hosting deployment record not retrieved; do not conflate Git commit with deployed revision.
- Actual live public homepage HTML reachable; member/chart paths could not be verified through current web/browser environment. No production authenticated acceptance executed; no credentials or customer records accessed.
- Production migrations confirmed through Supabase migration registry: 20261205052920 psp_private_chart_drawings; 20261205083412 private_pine_storage_520. Both tables RLS=true; anon SELECT/INSERT/UPDATE/DELETE=false; authenticated CRUD grants=true; owner-only ALL policy has USING and WITH CHECK, excludes anonymous JWT sessions. Metadata is not two-account browser acceptance.
- No acceptance artifacts returned for run 47502339358; job logs independently confirmed 67/67 tests, 0 failed/skipped/cancelled. Prototype all five jobs passed: live provider probe, disposable database isolation, chart browser, Docker runtime isolation, prototype. Quality 47502339359 and security 47502339373 pass. Prior Auth API 47500002878 pass; successor 47502339480 in progress when recorded. Scope: fixture DB/browser, actual provider probe, not production Pine.
- Actual defect: internal live-chart-controller previously awaited subscription before REST history, so initial stream failure blocked historical display. Fixed with explicit disconnected status and guarded fallback; tests cover REST available, both fail, and stale symbol response. Production preview already independently starts REST/stream and reconnect/poll, so it was not replaced or needlessly modified.

## Existing functionality matrix

| Feature | Implementation reference | Development evidence | Production evidence / gap |
|---|---|---|---|
| Original Live Charts | user-app-core-v29.js separate menu/page | Prior isolated dashboard navigation test (original chart fixture, not actual TradingView widget) | Authenticated real chart test outstanding |
| Biquote Advanced Charts | advanced-chart-preview/preview.js; internal controller | Actual provider probe, chart-browser and 67/67 unit suite | Public chart route unavailable from this session; live authenticated smoke outstanding |
| Drawings | preview.js; drawing-store/port/frame bridge; SQL 521 | Isolated real auth + desktop/mobile browser at 47500002878 | Production table/policy verified; two-account browser CRUD outstanding |
| Private Pine source | editor, storage-only, private-store; SQL 520; PR #88 | Isolated real auth/browser at 47499444135 and 47500002878 | Production RLS/grants and migration verified; live authenticated CRUD outstanding |
| Pine runtime | Docker, isolated-broker, hosted-runtime, PineTS, workspace | Internal prototype/runtime isolation and real browser fixture 47502339358 | Not activated; licensing/hosting/provider permission and security acceptance outstanding |
| Historical data | history-archive, daily-aggregation, snapshot-loader | Unit and provider probe 47502339358 | Persistent production archive and history limits not verified |
| Feature isolation | storage-only editor, __pspPrivateScriptsEnabled and __pspCloudDrawingsEnabled flags | Prior browser storage-only (no runtime execution controls); new flag rollback tests staged separately | No production toggle executed; client feature flags are UX switches, not authorization |
| Public website | production homepage | Quality and security CI pass | Homepage HTML reachable; actual registration/password recovery/admin/course/member workflows not verified |

## Rollback boundaries

Do not delete private data or reverse migrations in production. Existing client switches can disable only the corresponding UI on a subsequent remount; RLS remains the security boundary. Keep ordinary chart and original Live Charts independent. Use independently authorized hosting rollback to a verified previous release; release ID and isolated full rollback drill outstanding. Database migration compatibility needs explicit tests. Runtime remains off; no approval inferred. Provider permissions and PineTS licensing gates in RELEASE-GATES.md remain binding.

## Shared architecture

Production preview has its own richer REST/SignalR controller and drawing UI; prototype controller is runtime-facing and separate. Preserve both until consumer contracts and regression coverage prove safe consolidation. Reuse existing storage/drawing bridge and normalization interfaces; do not replace production preview with the less capable prototype. Full duplication inventory and consolidation not accepted.

## Closure

Step 01: 0/5 accepted, 0/5 fully production verified at this record. Linked trackers: [PINE-TRACKER.md](PINE-TRACKER.md), [V2-TRACKER.md](V2-TRACKER.md). No next phase opened. Full production acceptance requires two dedicated authorized accounts, actual browser access, deployment evidence, and relevant complete regression results. No paid service authorized.
