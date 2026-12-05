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

## Closure (initial batch, superseded by successor record below)

Initial batch: 0/5 accepted, 0/5 fully production verified. Linked trackers: [PINE-TRACKER.md](PINE-TRACKER.md), [V2-TRACKER.md](V2-TRACKER.md). No next phase opened. Full production acceptance requires two dedicated authorized accounts, actual browser access, deployment evidence, and relevant complete regression results. No paid service authorized.

## Successor execution — repository reconciliation acceptance

Evidence revision 53b86eba6cd9a783fd666ec64808fc0850f7d129; main still 2b93e4026b0521ed6c1d05f44ddf188ac95ce46e; PR #80 mergeable, 76 commits ahead, zero behind, 73 listed changed files. Main is the merge base. Direct blob comparisons confirm SQL 520/521, user-app-core-v29.js and dashboard/index.html are byte-identical with main. The changed production surface is only advanced-chart-preview/index.html, preview.js and the new shared biquote-core.js; existing unrelated application and storage code is not overwritten. The other changes are prototype modules, tests, workflows and tracking documents.

- PR #83: attribution was incorporated in merged #84, no separate merge required.
- PR #77: catalogue and live-preview workflows are identical to consolidated versions; their existing probes and assertions are retained and extended by current tests. No blind merge of the stale branch.
- PR #64: its 27 changed paths were reviewed by branch comparison; consolidated successor retains the prototype, drawing modules, tests, migrations and runtime. SQL 521 is byte-identical; SQL 520, private-store and workspace have newer revisions; the stale dashboard integration is intentionally excluded to preserve main. No separate branch merge is required. Full runtime activation remains a separate acceptance gate, not a reconciliation blocker.
- PR #61: actual SQL 519 and its design document reviewed. It stages JavaScript-only indicator definitions and an alternative licensed Advanced Charts library, not the current Pine system; do not apply it or merge the older architecture. Layout preferences are a later V2 requirement. Keep branch as historical evidence, not an active dependency. PR #59 finance is unrelated and untouched.
- Production Pages deployment independently recovered: run 47499815369, build 145611070365 checked out 2b93e4026b0521ed6c1d05f44ddf188ac95ce46e, deploy 145611109605 successful with pages_build_version exactly 2b93e4026b0521ed6c1d05f44ddf188ac95ce46e, artifact 15924490852. Previous known-good release identified. No new deployment in this batch.
- Acceptance on reconciled revision 34796a231b67d75147b76fd3a238d089e8d294c1: quality 47503626151 PASS, security 47503626106 PASS, prototype 47503626104 PASS (69/69, 0 failed/cancelled/skipped), actual live-preview 47503626112 PASS, isolated authenticated browser/API 47503626156 PASS. A queued catalogue run 47503626109 was cancelled; prior catalogue run 47503530595 remains separate. Exhaustive catalogue acceptance remains unclosed. No test was disabled.
- Checkpoint 1.1 accepted in development: branch reconciliation, main preservation and schema compatibility verified; latest implementation tests passed on the reconciled revision. This does not certify runtime activation, complete V2 baseline, all-symbol coverage or production readiness.

## Successor functional and implementation evidence

- Public production smoke 47502945123: actual homepage, drawing/Pine module responses, deployed chart and attribution at 1440/390 widths (Malaysia/Pakistan), guest route isolation passed. Same workflow exercises actual provider history for 6 symbols × 7 intervals, forced WebSocket recovery, provider candle event, HTTP 429 fallback, stale snapshot and mobile symbol switching. Full authenticated website workflows still require two dedicated authorized production sessions; isolated browser is not production CRUD.
- Feature switch acceptance 47502856458: actual isolated Auth, browser and DB logs demonstrate separate script and cloud-drawing flags, session drawing, exact source preservation and restoration. Main runtime remains off. New isolated previous-release rollback test 53b86eba6cd9a783fd666ec64808fc0850f7d129 uses pinned deployed main and current files against the same disposable Supabase schema; new run 47503910335 is not yet accepted at this recording.
- Common protocol commit 08213ce91b3672924a85ef48a2941c84717156c1 extracts production Biquote timestamp, symbol, candle, history deduplication, freshness and aggregation rules into shared biquote-core.js and migrates the internal feed. Quality initially failed because tests extracted old source locations; 34796a231b67d75147b76fd3a238d089e8d294c1 restores the same assertions against the common code. Successor quality, live browser and 69/69 prototype tests passed. Distinct transport/recovery controllers intentionally remain until complete shared architecture assessment, no new provider or runtime activated.
- Exact external authentication dependency: two dedicated approved production sign-in sessions with secure credential delivery or connected interactive browser. Existing production-auth-acceptance.mjs requires interactive sign-in. Isolated workflow only uses disposable local credentials, no approved production accounts found in prior records. Browser connector unavailable from this session; do not bypass auth or create real customer records.

Current official V2: **1/75**, Step 01: **1/5 accepted in development**, 0/5 fully production verified, 4/5 remain. Original Pine **0/9**, unchanged. Fully completed phases 0/15. RM 0 new subscription. No Step 02 opened.
