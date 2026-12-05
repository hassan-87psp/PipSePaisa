# Provider investigation — 2026-12-05

Machine-readable evidence is in `provider-evidence.mjs`; unknown values are deliberate, not affirmative. `provider-registry.mjs` enforces the zero-cost and permission gates. Candidate records are non-activating, and existing-only Biquote is not a grant for expansion. No provider credentials or customer information are included.

## Biquote
- Official API: https://biquote.io/docs/
- Terms / official access conditions: https://api.biquote.io/terms.html
- Contact: https://biquote.io/
- Findings: Terms dated 2026-09-30 allow own-product commercial display, caching, storage and derived results subject to ability to grant rights; no public raw API, bulk downloads, sublicensing or competing data service. Upstream grants/retention and custom runtime scope not independently confirmed. Prior release real historical matrix, live browser and SignalR accepted; 15000/min provider published, app caps are not provider limits.
- Technical status: verified; approval: conditional; activation: existing-only.

## LMAX Exchange
- Official API: https://www.lmax.com/connectivity-guide/
- Terms / official access conditions: https://www.lmax.com/documents/LMAXExchange-Market-Data-Fees-2025.pdf
- Contact: https://www.lmax.com/exchange/market-data-access/
- Findings: 2025-03-01 standard top-of-book FIX data USD800/month; some venue connection fees USD500; SG1 connection free is not free data. Trading client free TOB requires USD250m/month qualifying traded volume. Contact for current quote and license. Gold exact instrument, data-only access eligibility and other rights unknown.
- Technical status: credentials-required; approval: rejected-standard-plan; activation: disabled.

## FXCM Pro
- Official API: https://www.fxcm.com/pro/market-data/api/
- Terms / official access conditions: https://www.fxcm.com/pro/market-data/fx-price-feed/
- Contact: https://www.fxcm.com/pro/market-data/support-and-contact/
- Findings: FX and CFD redistribution products offered subject to commercial arrangements; quote from data@fxcmpro.com. No free commercial license or exact gold entitlement verified.
- Technical status: credentials-required; approval: pending; activation: disabled.

## Dukascopy Bank
- Official API: https://wiki.dukascopy.com/en/development/strategy-api/historical-data/overview-historical-data/
- Terms / official access conditions: https://www.dukascopy.com/swiss/english/about/faq/
- Contact: https://www.dukascopy.com/land/wl/?lang=en
- Findings: JForex IHistory documented and FIX/white-label offering. Public historical access not a redistribution grant. Data-only fees, exact instrument entitlements, storage and display rights unknown.
- Technical status: credentials-required; approval: pending; activation: disabled.

## Swissquote
- Official API: https://www.swissquote.com/en/institutional/solutions/technology/apis/forex
- Terms / official access conditions: https://www.swissquote.com/en-ch/private/trade/platforms/forex-cfds/fix-api
- Contact: https://www.swissquote.com/en/institutional/clients/brokers
- Findings: FIX 4.4 institutional FX pricing integration; exact commercial data-only fee, gold, history, deposit and licensing not established.
- Technical status: credentials-required; approval: pending; activation: disabled.

## Exness
- Official API: https://insights.exness.com/trading-basics/forex-data/
- Terms / official access conditions: https://www.exness.com/contact/
- Contact: https://www.exness.com/exness-in-the-media/
- Findings: Official education describes trading terminal quotes and third-party data API services. No documented public standalone Exness market data API verified; partnership/official support referral required. Retail platform access is not a data license.
- Technical status: unverified; approval: pending; activation: disabled.

## OANDA
- Official API: https://developer.oanda.com/rest-live-v20/introduction/
- Terms / official access conditions: https://www.oanda.com/us-en/legal/
- Contact: https://www.oanda.com/foreign-exchange-data-services/en/exchange-rates-api/api-developers/
- Findings: Existing adapter aliases are technical mappings only, entitlement varies by account/entity. v20 requires account/token and API license; commercial business API distinct subscription product. No free redistribution rights established.
- Technical status: credentials-required; approval: pending; activation: disabled.

## Twelve Data
- Official API: https://twelvedata.com/docs
- Terms / official access conditions: https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage
- Contact: https://twelvedata.com/pricing
- Findings: Basic free 8 API credits/min, 800/day, 8 trial WS credits, not commercial. Credits not necessarily equivalent to HTTP calls. Gold/commodities not verified on Basic.
- Technical status: credentials-required; approval: rejected-free-plan; activation: disabled.

## Finnhub
- Official API: https://finnhub.io/docs/api
- Terms / official access conditions: https://finnhub.io/pricing
- Contact: Not verified
- Findings: Official docs and pricing pages reachable but rendered content unavailable in research tool; plan, gold, streaming, rates and license not confirmed. No anonymous probe authorized.
- Technical status: research-incomplete; approval: pending; activation: disabled.

## Alpha Vantage
- Official API: https://www.alphavantage.co/documentation/
- Terms / official access conditions: https://www.alphavantage.co/terms_of_service/
- Contact: https://www.alphavantage.co/terms_of_service/
- Findings: Standard license personal/noncommercial unless written agreement; commercial contact premium@alphavantage.co. Forex REST history documented; live spot gold entitlement and free quota unknown.
- Technical status: credentials-required; approval: rejected-standard-license; activation: disabled.

## Marketstack
- Official API: https://marketstack.com/documentation
- Terms / official access conditions: https://marketstack.com/pricing
- Contact: https://marketstack.com/contact
- Findings: Pricing advertises free noncommercial end-of-day equities and 100 requests/month; FAQ conflicts at 1000, use conservative 100 pending confirmation. Not verified for required live forex/gold.
- Technical status: credentials-required; approval: rejected-free-plan; activation: disabled.

## Financial Modeling Prep
- Official API: https://site.financialmodelingprep.com/developer/docs
- Terms / official access conditions: https://site.financialmodelingprep.com/terms-of-service
- Contact: https://site.financialmodelingprep.com/developer/docs/pricing?planType=commercial
- Findings: Display or redistribution requires specific data display/licensing agreement. Commercial plan price, live gold and free entitlement unknown.
- Technical status: credentials-required; approval: pending; activation: disabled.

## Yahoo Finance
- Official API: https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html
- Terms / official access conditions: https://legal.yahoo.com/sg/en/yahoo/terms/otos/index.html
- Contact: Not verified
- Findings: No official licensed Yahoo Finance market-data endpoint confirmed; no scraping or unofficial wrappers. Commercial exploitation without explicit permission restricted.
- Technical status: unverified; approval: rejected; activation: disabled.

## Stooq
- Official API: https://stooq.com/t/
- Terms / official access conditions: https://stooq.com/
- Contact: Not verified
- Findings: Official page presents JavaScript verification; do not circumvent. API and commercial terms not verified; historical availability, instrument identities and rights unknown.
- Technical status: research-incomplete; approval: pending; activation: disabled.

## Coinbase Exchange
- Official API: https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles
- Terms / official access conditions: https://www.coinbase.com/legal/market_data
- Contact: https://www.coinbase.com/legal/market_data
- Findings: Public candle endpoint documented; exchange spot is not a broker CFD. Market Data Terms include use restrictions and written-consent requirements; no approved display/storage grant for PSP. No data probe until purpose rights confirmed.
- Technical status: documented; approval: pending; activation: disabled.

Prior accepted Biquote technical evidence: https://github.com/hassan-87psp/PipSePaisa/actions/runs/47505620347 (410×7 historical), https://github.com/hassan-87psp/PipSePaisa/actions/runs/47506505715 (live browser/stream recovery), https://github.com/hassan-87psp/PipSePaisa/actions/runs/47506505840 (isolated Auth/rollback). Reuse these results; no repeat catalogue load. Exact extra pairs not confirmed remain unverified. Finnhub and Stooq source visibility is incomplete; no invented plan/terms. Marketstack published quota conflict remains unresolved. All commercial/technical assertions are scoped to the cited offering, not universal entitlements.