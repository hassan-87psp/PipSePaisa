# Private Pine workspace — internal prototype only

The current live TradingView widget remains unchanged. The prototype is not linked to production pages. Do not deploy, expose to customers or run customer scripts before release acceptance.

- SQL 520 stages owner-only Pine v5/v6 storage with authenticated CRUD and RLS. It is not applied.
- Private store checks session identity and scopes requests to the signed-in owner.
- Editor provides Create, Save, Add to Chart, Hide, Delete, and list/edit behavior.
- Workspace passes original Pine source to an injected runtime, validates bounded numeric plot output, and removes layers on disposal. The chart adapter must be implemented against a controllable chart; the TradingView iframe cannot accept these plots.
- Internal CI uses pinned PineTS 0.13.1 with synthetic fixtures only. No live data or customer secrets. This is not a sandbox or full compatibility test.

Release blockers:
1. Confirm PineTS commercial or AGPL licensing compliance, including source obligations; don't redistribute the runtime until resolved.
2. Supply a licensed streaming feed with correct XAUUSD spot OHLCV and a separate controllable chart (not a cross-origin embed).
3. Implement and independently attack-test an isolated runtime with no network, secrets or same-origin storage, hard time/resource limits and strict message schema. Do not run untrusted source in the main app or ordinary same-origin worker.
4. Apply the schema first to isolated test DB; test two real account tokens, anon, cross-account spoofing, account-switch, quota and staff policies. Confirm live storage privacy. Enable cloud save only after acceptance.
5. Implement real chart rendering adapter, plot types/panes, settings, saved activation state and restore, streaming recomputation, and browser tests. Unsupported Pine functions must show an error, never pretend they worked.
6. Validate licensing and test representative user indicators before production release. Pin and lock production dependencies.
