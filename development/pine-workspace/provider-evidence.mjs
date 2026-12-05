// Reviewed provider evidence; not a source of credentials or a production activation switch.
export const providerDefinitions=[
  {
    "id": "biquote",
    "name": "Biquote",
    "website": "https://biquote.io",
    "docs": "https://biquote.io/docs/",
    "terms": "https://api.biquote.io/terms.html",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "metals",
      "broker-cfd",
      "crypto-provider-quote"
    ],
    "instruments": {
      "XAUUSD": "XAUUSD",
      "XAGUSD": "XAGUSD",
      "EURUSD": "EURUSD",
      "GBPUSD": "GBPUSD",
      "USDJPY": "USDJPY",
      "BTCUSD": "BTCUSD"
    },
    "transports": [
      "rest",
      "signalr"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "none",
      "refs": [],
      "serverOnly": false
    },
    "cost": {
      "monthly": 0,
      "currency": "USD",
      "deposit": 0,
      "tradingVolume": 0,
      "ongoing": true,
      "trialOnly": false
    },
    "limits": {
      "requestsPerMinute": 15000,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "cache": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "storage": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "derived": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "indicator": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "redistribute": {
        "status": "denied",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "history": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      },
      "stream": {
        "status": "conditional",
        "evidence": "https://api.biquote.io/terms.html",
        "expires": null
      }
    },
    "attribution": "Check provider and upstream source attribution; existing attribution preserved",
    "regions": null,
    "agreement": "public-terms-conditional",
    "technical": "verified",
    "approval": "conditional",
    "activation": "existing-only",
    "permissionEvidence": "https://api.biquote.io/terms.html",
    "contact": "https://biquote.io/",
    "notes": "Terms dated 2026-09-30 allow own-product commercial display, caching, storage and derived results subject to ability to grant rights; no public raw API, bulk downloads, sublicensing or competing data service. Upstream grants/retention and custom runtime scope not independently confirmed. Prior release real historical matrix, live browser and SignalR accepted; 15000/min provider published, app caps are not provider limits."
  },
  {
    "id": "lmax",
    "name": "LMAX Exchange",
    "website": "https://www.lmax.com",
    "docs": "https://www.lmax.com/connectivity-guide/",
    "terms": "https://www.lmax.com/documents/LMAXExchange-Market-Data-Fees-2025.pdf",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex"
    ],
    "instruments": {},
    "transports": [
      "fix",
      "itch",
      "rest"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "institutional",
      "refs": [
        "LMAX_MARKET_DATA_CREDENTIAL"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": 800,
      "currency": "USD",
      "deposit": null,
      "tradingVolume": null,
      "ongoing": false,
      "trialOnly": false
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "rejected-standard-plan",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.lmax.com/exchange/market-data-access/",
    "notes": "2025-03-01 standard top-of-book FIX data USD800/month; some venue connection fees USD500; SG1 connection free is not free data. Trading client free TOB requires USD250m/month qualifying traded volume. Contact for current quote and license. Gold exact instrument, data-only access eligibility and other rights unknown."
  },
  {
    "id": "fxcm",
    "name": "FXCM Pro",
    "website": "https://www.fxcm.com/pro/",
    "docs": "https://www.fxcm.com/pro/market-data/api/",
    "terms": "https://www.fxcm.com/pro/market-data/fx-price-feed/",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "broker-cfd"
    ],
    "instruments": {},
    "transports": [
      "fix",
      "java",
      "forexconnect"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "institutional",
      "refs": [
        "FXCM_MARKET_DATA_CREDENTIAL"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.fxcm.com/pro/market-data/support-and-contact/",
    "notes": "FX and CFD redistribution products offered subject to commercial arrangements; quote from data@fxcmpro.com. No free commercial license or exact gold entitlement verified."
  },
  {
    "id": "dukascopy",
    "name": "Dukascopy Bank",
    "website": "https://www.dukascopy.com",
    "docs": "https://wiki.dukascopy.com/en/development/strategy-api/historical-data/overview-historical-data/",
    "terms": "https://www.dukascopy.com/swiss/english/about/faq/",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "broker-cfd"
    ],
    "instruments": {},
    "transports": [
      "jforex",
      "fix"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "account",
      "refs": [
        "DUKASCOPY_AUTH_REFERENCE"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.dukascopy.com/land/wl/?lang=en",
    "notes": "JForex IHistory documented and FIX/white-label offering. Public historical access not a redistribution grant. Data-only fees, exact instrument entitlements, storage and display rights unknown."
  },
  {
    "id": "swissquote",
    "name": "Swissquote",
    "website": "https://www.swissquote.com",
    "docs": "https://www.swissquote.com/en/institutional/solutions/technology/apis/forex",
    "terms": "https://www.swissquote.com/en-ch/private/trade/platforms/forex-cfds/fix-api",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "broker-cfd"
    ],
    "instruments": {},
    "transports": [
      "fix"
    ],
    "streaming": true,
    "history": null,
    "auth": {
      "type": "institutional",
      "refs": [
        "SWISSQUOTE_FIX_CREDENTIAL"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.swissquote.com/en/institutional/clients/brokers",
    "notes": "FIX 4.4 institutional FX pricing integration; exact commercial data-only fee, gold, history, deposit and licensing not established."
  },
  {
    "id": "exness",
    "name": "Exness",
    "website": "https://www.exness.com",
    "docs": "https://insights.exness.com/trading-basics/forex-data/",
    "terms": "https://www.exness.com/contact/",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "broker-cfd"
    ],
    "instruments": {},
    "transports": [],
    "streaming": null,
    "history": null,
    "auth": {
      "type": "unknown",
      "refs": [],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "unverified",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.exness.com/exness-in-the-media/",
    "notes": "Official education describes trading terminal quotes and third-party data API services. No documented public standalone Exness market data API verified; partnership/official support referral required. Retail platform access is not a data license."
  },
  {
    "id": "oanda",
    "name": "OANDA",
    "website": "https://www.oanda.com",
    "docs": "https://developer.oanda.com/rest-live-v20/introduction/",
    "terms": "https://www.oanda.com/us-en/legal/",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "broker-cfd"
    ],
    "instruments": {
      "XAUUSD": "XAU_USD",
      "EURUSD": "EUR_USD",
      "GBPUSD": "GBP_USD",
      "USDJPY": "USD_JPY",
      "AUDUSD": "AUD_USD",
      "USDCAD": "USD_CAD",
      "USDCHF": "USD_CHF",
      "NZDUSD": "NZD_USD"
    },
    "transports": [
      "rest",
      "http-stream",
      "fix"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "bearer",
      "refs": [
        "OANDA_API_TOKEN",
        "OANDA_ACCOUNT_ID"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.oanda.com/foreign-exchange-data-services/en/exchange-rates-api/api-developers/",
    "notes": "Existing adapter aliases are technical mappings only, entitlement varies by account/entity. v20 requires account/token and API license; commercial business API distinct subscription product. No free redistribution rights established."
  },
  {
    "id": "twelve-data",
    "name": "Twelve Data",
    "website": "https://twelvedata.com",
    "docs": "https://twelvedata.com/docs",
    "terms": "https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "crypto",
      "equities"
    ],
    "instruments": {},
    "transports": [
      "rest",
      "websocket"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "api-key",
      "refs": [
        "TWELVE_DATA_API_KEY"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": 0,
      "currency": "USD",
      "deposit": null,
      "tradingVolume": null,
      "ongoing": true,
      "trialOnly": false
    },
    "limits": {
      "requestsPerMinute": 8,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "denied",
        "evidence": "https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage",
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "rejected-free-plan",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://twelvedata.com/pricing",
    "notes": "Basic free 8 API credits/min, 800/day, 8 trial WS credits, not commercial. Credits not necessarily equivalent to HTTP calls. Gold/commodities not verified on Basic."
  },
  {
    "id": "finnhub",
    "name": "Finnhub",
    "website": "https://finnhub.io",
    "docs": "https://finnhub.io/docs/api",
    "terms": "https://finnhub.io/pricing",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "crypto",
      "equities"
    ],
    "instruments": {},
    "transports": [],
    "streaming": null,
    "history": null,
    "auth": {
      "type": "api-key",
      "refs": [
        "FINNHUB_API_KEY"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "research-incomplete",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": null,
    "notes": "Official docs and pricing pages reachable but rendered content unavailable in research tool; plan, gold, streaming, rates and license not confirmed. No anonymous probe authorized."
  },
  {
    "id": "alpha-vantage",
    "name": "Alpha Vantage",
    "website": "https://www.alphavantage.co",
    "docs": "https://www.alphavantage.co/documentation/",
    "terms": "https://www.alphavantage.co/terms_of_service/",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "equities",
      "crypto"
    ],
    "instruments": {},
    "transports": [
      "rest"
    ],
    "streaming": null,
    "history": true,
    "auth": {
      "type": "api-key",
      "refs": [
        "ALPHA_VANTAGE_API_KEY"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "denied",
        "evidence": "https://www.alphavantage.co/terms_of_service/",
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "rejected-standard-license",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.alphavantage.co/terms_of_service/",
    "notes": "Standard license personal/noncommercial unless written agreement; commercial contact premium@alphavantage.co. Forex REST history documented; live spot gold entitlement and free quota unknown."
  },
  {
    "id": "marketstack",
    "name": "Marketstack",
    "website": "https://marketstack.com",
    "docs": "https://marketstack.com/documentation",
    "terms": "https://marketstack.com/pricing",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "equities"
    ],
    "instruments": {},
    "transports": [
      "rest"
    ],
    "streaming": null,
    "history": true,
    "auth": {
      "type": "api-key",
      "refs": [
        "MARKETSTACK_API_KEY"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": 0,
      "currency": "USD",
      "deposit": null,
      "tradingVolume": null,
      "ongoing": true,
      "trialOnly": false
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "denied",
        "evidence": "https://marketstack.com/pricing",
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "rejected-free-plan",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://marketstack.com/contact",
    "notes": "Pricing advertises free noncommercial end-of-day equities and 100 requests/month; FAQ conflicts at 1000, use conservative 100 pending confirmation. Not verified for required live forex/gold."
  },
  {
    "id": "fmp",
    "name": "Financial Modeling Prep",
    "website": "https://site.financialmodelingprep.com",
    "docs": "https://site.financialmodelingprep.com/developer/docs",
    "terms": "https://site.financialmodelingprep.com/terms-of-service",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "forex",
      "equities",
      "commodities"
    ],
    "instruments": {},
    "transports": [],
    "streaming": null,
    "history": null,
    "auth": {
      "type": "api-key",
      "refs": [
        "FMP_API_KEY"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "credentials-required",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://site.financialmodelingprep.com/developer/docs/pricing?planType=commercial",
    "notes": "Display or redistribution requires specific data display/licensing agreement. Commercial plan price, live gold and free entitlement unknown."
  },
  {
    "id": "yahoo-finance",
    "name": "Yahoo Finance",
    "website": "https://finance.yahoo.com",
    "docs": "https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html",
    "terms": "https://legal.yahoo.com/sg/en/yahoo/terms/otos/index.html",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "equities",
      "forex"
    ],
    "instruments": {},
    "transports": [],
    "streaming": null,
    "history": null,
    "auth": {
      "type": "unknown",
      "refs": [],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "denied",
        "evidence": "https://legal.yahoo.com/sg/en/yahoo/terms/otos/index.html",
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "denied",
        "evidence": "https://legal.yahoo.com/sg/en/yahoo/terms/otos/index.html",
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "unverified",
    "approval": "rejected",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": null,
    "notes": "No official licensed Yahoo Finance market-data endpoint confirmed; no scraping or unofficial wrappers. Commercial exploitation without explicit permission restricted."
  },
  {
    "id": "stooq",
    "name": "Stooq",
    "website": "https://stooq.com",
    "docs": "https://stooq.com/t/",
    "terms": "https://stooq.com/",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [],
    "instruments": {},
    "transports": [],
    "streaming": null,
    "history": null,
    "auth": {
      "type": "unknown",
      "refs": [],
      "serverOnly": true
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "research-incomplete",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": null,
    "notes": "Official page presents JavaScript verification; do not circumvent. API and commercial terms not verified; historical availability, instrument identities and rights unknown."
  },
  {
    "id": "coinbase-exchange",
    "name": "Coinbase Exchange",
    "website": "https://www.coinbase.com",
    "docs": "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles",
    "terms": "https://www.coinbase.com/legal/market_data",
    "verifiedAt": "2026-12-05",
    "reviewBy": "2027-01-04",
    "assetClasses": [
      "exchange-spot-crypto"
    ],
    "instruments": {
      "SPOT:COINBASE:BTC-USD": "BTC-USD",
      "SPOT:COINBASE:ETH-USD": "ETH-USD"
    },
    "transports": [
      "rest",
      "websocket",
      "fix"
    ],
    "streaming": true,
    "history": true,
    "auth": {
      "type": "none",
      "refs": [],
      "serverOnly": false
    },
    "cost": {
      "monthly": null,
      "currency": null,
      "deposit": null,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": 300
    },
    "permissions": {
      "display": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "cache": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "storage": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "derived": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "indicator": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "redistribute": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "history": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      },
      "stream": {
        "status": "unknown",
        "evidence": null,
        "expires": null
      }
    },
    "attribution": null,
    "regions": null,
    "agreement": "unknown",
    "technical": "documented",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": null,
    "contact": "https://www.coinbase.com/legal/market_data",
    "notes": "Public candle endpoint documented; exchange spot is not a broker CFD. Market Data Terms include use restrictions and written-consent requirements; no approved display/storage grant for PSP. No data probe until purpose rights confirmed."
  }
];
