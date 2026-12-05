# Release gates: provider history and PineTS licensing (2026-12-05)

Sources: https://biquote.io/docs/ ; https://api.biquote.io/terms.html ; https://www.npmjs.com/package/pinets/v/0.13.1

Biquote documents rolling windows (M1 300, M5 288, M15/M30 192, H1 168, H4 180, D1 500), with from/to filters and a request limit of 1000. Filters do not constitute an archive. W/M and 12,000 bars are not established. Do not synthesize incomplete weeks/months or silently combine providers. Aggregation requires verified session calendars, complete days, and explicitly labelled derived bars. Terms prohibit data resale/public API redistribution; verify actual intended use. Private scripts never enter provider requests.

PineTS 0.13.1 is AGPL-3.0-only with a commercial alternative. A candidate no-license-fee architecture is a separately deployed AGPL-compliant runtime service with its complete corresponding source, build/install materials, copyright/license notices and prominent source offer to network users where applicable. Do not assume process/container separation alone settles combined-work obligations; obtain review of the exact integration and upstream dependency licenses before release. Customer indicator inputs and private source are not runtime modifications merely because they are processed; never publish them as part of a source offer. No commercial license purchased. No production activation authorized.

Existing Docker CI runs synthetic fixtures only. Production still needs per-account admission/quotas, hardened isolation, no credentials/network, bounded output and input, deadline/kill and cleanup, hostile fixtures, and authenticated production acceptance. This record is not legal approval.
