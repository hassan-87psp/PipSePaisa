# Private Pine workspace — storage-only production boundary and internal runtime prototype

As of 2026-12-05, main 2b93e402 contains the separately merged storage-only release (PR #88). Production SQL 520 and 521 are applied; both tables have owner-only RLS and deny anonymous CRUD grants. Actual isolated Supabase Auth/PostgREST and browser tests passed, while two-account authenticated production acceptance remains outstanding. Do not conflate repository merge, database migration and browser verification.

- The original Live Charts tab remains separate. The existing Biquote Advanced Charts preview is not replaced by this prototype.
- Production storage-only editor supports private source CRUD; runtime controls remain absent and no customer Pine code runs.
- `storage-only.mjs` uses the private store and account guard. Source never enters the sandboxed market-data iframe.
- Internal PR #80 contains generic runtime, historical archive, independent indicator state, refresh scheduler and Pine output/chart adapters. PineTS 0.13.1 is internal only; 67/67 unit tests plus disposable Docker/browser/provider acceptance passed in run 47502339358.
- `window.__pspPrivateScriptsEnabled=false` and `window.__pspCloudDrawingsEnabled=false` are independent UI rollback switches on remount, not authorization controls. Database RLS stays authoritative. Do not delete records to roll back.
- See [release gates](RELEASE-GATES.md), [baseline](../chart-v2-tracking/STEP-01-BASELINE.md), and the linked 9/75 trackers. No customer runtime activation or new provider activation until exact licensing, provider permissions, isolated hosting/security and real authenticated production acceptance pass. No paid service approved.
