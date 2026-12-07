# Phase 01 — read-only actual owner production acceptance

This procedure is for the real owner using the existing sign-in flow. It is not a fixture acceptance. Do not copy tokens, passwords, session storage, raw archive data, or personal account details into logs. No production mutation, credential sharing, new account, or backup bypass is authorized.

1. Sign into the production site normally (including MFA if required), open /advancedcharts/, and confirm the native chart frame appears. If authorization is denied, stop.
2. Select XAUUSD and 1m. Open History. Record the loaded count, first and last open timestamps, historical source, basis and quote freshness. Preserve a list of existing drawing/indicator identities locally; do not create or delete production drawings for this read-only procedure.
3. In the existing authorized browser DevTools Network panel, filter only for the owner archive RPC psp_market_archive_older_v1. Scroll left and inspect the response locally. Confirm compatible=true, provider=biquote, symbol=XAUUSD, interval=1m, closed bars, ascending timestamps strictly older than the request boundary and matching source. Do not export the raw response or request headers.
4. Record just count, earliest/latest open times, outcome and whether the chart count increases. Compare these aggregate values with trusted SQL metadata for the matching interval and archive boundary. Empty or incompatible pages are not successful retrieval evidence.
5. If the chart exposes measured prepend coordinates, compare data-prepend-before-x and data-prepend-after-x on #chart; verify absolute displacement <=2 pixels. Continue bounded scrolling until the actual archive reports exhaustion; a configured session limit is not proof of provider exhaustion.
6. Choose a known older date, use keyboard Enter, confirm actual selected timestamp and visible coordinate. Try a range outside coverage. Test the saved drawing positions and indicator list without mutation. Check native source return, timeframe changes, symbol changes, white/dark, recording/fullscreen and 390px mobile emulation. Actual physical mobile is separately labeled.
7. If testing encrypted local saved history, use a genuinely permitted owner-created dataset and a separate passphrase entered locally. Verify metadata, restore after reopen, disconnect lock, reconnect authorization and account switching. Never persist EV without applicable source rights.
8. For historical/live integration observe a fresh genuine quote and open/closed candle transition with a compatible older page. Verify the old page does not overwrite the newer quote or existing closed rows. Record only timing, counts and boolean checks.
9. Report exact frontend/backend revisions and the test date. A successful fixture, anonymous probe, or database row count does not replace this actual authenticated procedure.

## Outstanding safety boundaries
- Offline unlocking is not enabled: immediate remote revocation cannot be guaranteed while disconnected. Current owner authorization and encryption remain required.
- Production database activation requires a verified actual backup plus independently restored isolated production snapshot. The previous fixture restore does not satisfy that gate.
- Historical calendar evidence is not a verified trading-session schedule. Observed UTC dates and UTC arithmetic must remain labeled.
- A fair TradingView comparison requires the same browser and hardware, equivalent XAUUSD source/price basis, timeframe, comparable loaded dataset sizes, and matched measurement windows. Current provider/data depth and account access are not equivalent; no overall speed or market-data superiority claim is justified.
