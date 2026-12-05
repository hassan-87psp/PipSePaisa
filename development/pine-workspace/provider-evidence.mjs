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
      "BTCUSD": "BTCUSD",
      "AUDUSD": "AUDUSD",
      "USDCAD": "USDCAD",
      "USDCHF": "USDCHF",
      "NZDUSD": "NZDUSD",
      "EURGBP": "EURGBP",
      "USDTRY": "USDTRY",
      "US30": "US30",
      "US500": "US500",
      "USOIL": "USOIL",
      "ETHUSD": "ETHUSD"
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
      "trialOnly": false,
      "annual": 0,
      "mandatoryUpgrade": 0,
      "commercialLicense": 0,
      "historyPackage": 0,
      "streamPackage": 0,
      "mandatoryConversion": 0,
      "additionalInfrastructure": 0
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
    "attribution": "Visible Biquote credit appreciated, not required by Biquote public terms; upstream requirements unverified",
    "regions": null,
    "agreement": "public-terms-conditional",
    "technical": "verified",
    "approval": "conditional",
    "activation": "existing-only",
    "permissionEvidence": "https://api.biquote.io/terms.html",
    "contact": "https://api.biquote.io/terms.html",
    "notes": "Terms dated 2026-09-30 allow own-product commercial display, caching, storage and derived results subject to ability to grant rights; no public raw API, bulk downloads, sublicensing or competing data service. Upstream grants/retention and custom runtime scope not independently confirmed. Prior release real historical matrix, live browser and SignalR accepted; 15000/min provider published, app caps are not provider limits. Terms expressly allow indicative last-price display; quotes are not guaranteed executable/exchange-licensed. No SLA, terms can change. Biquote credit optional, upstream requirements unknown. Contact support@biquote.io per terms; separate signed agreement required to extend terms. Documentation identifies historical bootstrap from Yahoo Finance plus MT5 and aggregation; upstream source terms specifically require verification. Provider history limits match existing core caps. Public terms do not guarantee non-infringement.",
    "apiOwner": "Biquote service operator; legal identity and upstream contracts unverified",
    "operationalConfig": {
      "baseUrl": "https://biquote.io",
      "cataloguePath": "/api/active",
      "metadataPath": "/api/symbols",
      "streamPath": "/hubs/tick",
      "restTimeoutMs": 10000,
      "negotiateTimeoutMs": 8000,
      "streamStartupTimeoutMs": 9000,
      "serverTimeoutMs": 30000,
      "reconnectDelaysMs": [
        0,
        2000,
        10000,
        30000
      ],
      "rateLimitDefaultCooldownMs": 60000,
      "serviceUnavailableCooldownMs": 10000,
      "streamMetered": false,
      "rateLimitScope": "per IP, fixed minute",
      "historyCaps": {
        "1m": 300,
        "5m": 288,
        "15m": 192,
        "30m": 192,
        "1h": 168,
        "4h": 180,
        "1d": 500
      }
    },
    "sources": [
      "https://biquote.io",
      "https://biquote.io/docs/",
      "https://api.biquote.io/terms.html",
      "https://api.biquote.io/docs/",
      "https://biquote.io/",
      "https://api.biquote.io/docs/"
    ],
    "coverageStatus": {
      "gold": "existing XAUUSD broker/provider indicative quote; prior live/historical evidence",
      "forex": "existing verified six-symbol matrix and historical catalogue",
      "instrumentIdentity": "Provider symbols only; recently quoted catalogue membership does not certify historical entitlement or currently open market. NAS100 not in current snapshot; no guessed aliases.",
      "probe": {
        "at": "2026-12-05T10:48:11Z",
        "activeCount": 427,
        "recentCount": 732,
        "requests": 10,
        "closed": [
          "XAUUSD",
          "EURUSD"
        ],
        "open": [
          "BTCUSD",
          "ETHUSD"
        ],
        "history": [
          "XAUUSD",
          "EURUSD",
          "BTCUSD"
        ],
        "unknownSymbolHttp": 404,
        "quotaHeader": null
      }
    },
    "probeStatus": "verified-2026-12-05",
    "accessConditions": {
      "dataOnly": true,
      "sandbox": null,
      "requiredAgreement": "conditional public terms",
      "delay": "indicative, potentially delayed",
      "historicalDepth": "varies per instrument",
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://api.biquote.io/terms.html",
    "probeEvidence": "https://github.com/hassan-87psp/PipSePaisa/actions/runs/47511208207",
    "restrictedConfiguration": {
      "credentialRefs": [],
      "serverOnly": false,
      "credentialValuesStored": false
    }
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
      "forex",
      "spot-bullion"
    ],
    "instruments": {
      "SPOT:LMAX:XAUUSD": "XAU/USD",
      "SPOT:LMAX:XAGUSD": "XAG/USD"
    },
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
      "trialOnly": false,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "2025-03-01 standard top-of-book FIX data USD800/month; some venue connection fees USD500; SG1 connection free is not free data. Trading client free TOB requires USD250m/month qualifying traded volume. Contact for current quote and license. Gold exact instrument, data-only access eligibility and other rights unknown. Institutional contact institutionalsales@lmax.com (official fee schedule). PDF text retrieved; screenshot service could not render this PDF. Official bullion specifications document spot gold and silver, separately identified from broker CFDs. No data-only zero-cost permission granted.",
    "sources": [
      "https://www.lmax.com",
      "https://www.lmax.com/connectivity-guide/",
      "https://www.lmax.com/documents/LMAXExchange-Market-Data-Fees-2025.pdf",
      "https://www.lmax.com/exchange/market-data-access/",
      "https://www.lmax.com/documents/LMAXExchange-Contract-Specifications-Spot-Bullion.pdf"
    ],
    "coverageStatus": {
      "gold": "documented separate institutional spot bullion, not interchangeable with broker CFD",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence.",
      "goldEvidence": "https://www.lmax.com/documents/LMAXExchange-Contract-Specifications-Spot-Bullion.pdf"
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.lmax.com/documents/LMAXExchange-Market-Data-Fees-2025.pdf",
    "restrictedConfiguration": {
      "credentialRefs": [
        "LMAX_MARKET_DATA_CREDENTIAL"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "FX and CFD redistribution products offered subject to commercial arrangements; quote from data@fxcmpro.com. No free commercial license or exact gold entitlement verified.",
    "sources": [
      "https://www.fxcm.com/pro/",
      "https://www.fxcm.com/pro/market-data/api/",
      "https://www.fxcm.com/pro/market-data/fx-price-feed/",
      "https://www.fxcm.com/pro/market-data/cfd-price-feed/",
      "https://www.fxcm.com/pro/market-data/support-and-contact/",
      "https://www.fxcm.com/markets/accounts/cfd-trading/"
    ],
    "coverageStatus": {
      "gold": "retail/broker gold CFD or metals offering documented; data-only entitlement unverified",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence.",
      "goldEvidence": "https://www.fxcm.com/markets/accounts/cfd-trading/"
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.fxcm.com/pro/market-data/fx-price-feed/",
    "restrictedConfiguration": {
      "credentialRefs": [
        "FXCM_MARKET_DATA_CREDENTIAL"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "JForex IHistory documented and FIX/white-label offering. Public historical access not a redistribution grant. Data-only fees, exact instrument entitlements, storage and display rights unknown. Official FAQ states no additional FIX API fees; published trading account minimum USD100 depending entity, not confirmation of data-only access. See https://www.dukascopy.com/swiss/english/forex/forex-trading-accounts/link/?mob=1.",
    "sources": [
      "https://www.dukascopy.com",
      "https://wiki.dukascopy.com/en/development/strategy-api/historical-data/overview-historical-data/",
      "https://www.dukascopy.com/swiss/english/about/faq/",
      "https://www.dukascopy.com/swiss/english/forex/forex-trading-accounts/link/?mob=1",
      "https://www.dukascopy.com/land/wl/?lang=en",
      "https://www.dukascopy.com/swiss/english/forex/forex-trading-accounts/link/"
    ],
    "coverageStatus": {
      "gold": "retail/broker gold CFD or metals offering documented; data-only entitlement unverified",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence.",
      "goldEvidence": "https://www.dukascopy.com/swiss/english/forex/forex-trading-accounts/link/"
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.dukascopy.com/swiss/english/about/faq/",
    "restrictedConfiguration": {
      "credentialRefs": [
        "DUKASCOPY_AUTH_REFERENCE"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "deposit": 50000,
      "tradingVolume": null,
      "ongoing": null,
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "contact": "https://www.swissquote.com/en/institutional/clients/brokers",
    "notes": "FIX 4.4 institutional FX pricing integration; exact commercial data-only fee, gold, history, deposit and licensing not established. Official Swiss retail FIX page specifies USD50,000 minimum account deposit; institutional data-only alternative remains unknown. Standard retail route rejected.",
    "sources": [
      "https://www.swissquote.com",
      "https://www.swissquote.com/en/institutional/solutions/technology/apis/forex",
      "https://www.swissquote.com/en-ch/private/trade/platforms/forex-cfds/fix-api",
      "https://www.swissquote.com/en-ch/private/trade/platforms/forex-cfds/fix-api?sq_mobile=1",
      "https://www.swissquote.com/en/institutional/clients/brokers",
      "https://www.swissquote.com/en-eu/private/trade/products/forex/precious-metals"
    ],
    "coverageStatus": {
      "gold": "retail/broker gold CFD or metals offering documented; data-only entitlement unverified",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence.",
      "goldEvidence": "https://www.swissquote.com/en-eu/private/trade/products/forex/precious-metals"
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.swissquote.com/en-ch/private/trade/platforms/forex-cfds/fix-api",
    "restrictedConfiguration": {
      "credentialRefs": [
        "SWISSQUOTE_FIX_CREDENTIAL"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "Official education describes trading terminal quotes and third-party data API services. No documented public standalone Exness market data API verified; partnership/official support referral required. Retail platform access is not a data license.",
    "sources": [
      "https://www.exness.com",
      "https://insights.exness.com/trading-basics/forex-data/",
      "https://www.exness.com/contact/",
      "https://www.exness.com/metatrader-5/"
    ],
    "coverageStatus": {
      "gold": "retail/broker gold CFD or metals offering documented; data-only entitlement unverified",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence.",
      "goldEvidence": "https://www.exness.com/metatrader-5/"
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.exness.com/contact/",
    "restrictedConfiguration": {
      "credentialRefs": [],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
    },
    "limits": {
      "requestsPerMinute": 7200,
      "connections": 20,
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
    "notes": "Existing adapter aliases are technical mappings only, entitlement varies by account/entity. v20 requires account/token and API license; commercial business API distinct subscription product. No free redistribution rights established. v20 guide: 120 REST requests/sec, 20 active streams, separate new-connection limit 2/sec. https://developer.oanda.com/rest-live-v20/development-guide/ FXTrade Practice API is separate; no practice-account creation performed.",
    "sources": [
      "https://www.oanda.com",
      "https://developer.oanda.com/rest-live-v20/introduction/",
      "https://www.oanda.com/us-en/legal/",
      "https://developer.oanda.com/rest-live-v20/development-guide/",
      "https://www.oanda.com/foreign-exchange-data-services/en/exchange-rates-api/api-plans/",
      "https://www.oanda.com/bvi-en/cfds/hours-of-operation/"
    ],
    "coverageStatus": {
      "gold": "retail/broker gold CFD or metals offering documented; data-only entitlement unverified",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence.",
      "goldEvidence": "https://www.oanda.com/bvi-en/cfds/hours-of-operation/"
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": true,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.oanda.com/us-en/legal/",
    "restrictedConfiguration": {
      "credentialRefs": [
        "OANDA_API_TOKEN",
        "OANDA_ACCOUNT_ID"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": false,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "Basic free 8 API credits/min, 800/day, 8 trial WS credits, not commercial. Credits not necessarily equivalent to HTTP calls. Gold/commodities not verified on Basic.",
    "sources": [
      "https://twelvedata.com",
      "https://twelvedata.com/docs",
      "https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage",
      "https://twelvedata.com/pricing"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://twelvedata.com/pricing",
    "restrictedConfiguration": {
      "credentialRefs": [
        "TWELVE_DATA_API_KEY"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
  },
  {
    "id": "finnhub",
    "name": "Finnhub",
    "website": "https://finnhub.io",
    "docs": "https://finnhub.io/docs/api",
    "terms": "https://api.finnhub.io/pricing-forex-api",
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
        "FINNHUB_API_KEY"
      ],
      "serverOnly": true
    },
    "cost": {
      "monthly": 49.99,
      "currency": "USD",
      "deposit": null,
      "tradingVolume": null,
      "ongoing": true,
      "trialOnly": false,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
        "evidence": "https://api.finnhub.io/pricing-forex-api",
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
    "contact": null,
    "notes": "Official FX pricing offers $49.99/month and $129.99/month personal-use packages, 150/300 API calls per minute; free FX entitlement not established. Official docs require token and describe forex candles and WebSocket; gold and free commercial display not verified.",
    "sources": [
      "https://finnhub.io",
      "https://finnhub.io/docs/api",
      "https://api.finnhub.io/pricing-forex-api",
      "https://api.finnhub.io/pricing-crypto-api"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://api.finnhub.io/pricing-forex-api",
    "restrictedConfiguration": {
      "credentialRefs": [
        "FINNHUB_API_KEY"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "monthly": 0,
      "currency": "USD",
      "deposit": null,
      "tradingVolume": null,
      "ongoing": true,
      "trialOnly": false,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": null,
      "requestsPerDay": 25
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
    "notes": "Standard license personal/noncommercial unless written agreement; commercial contact premium@alphavantage.co. Forex REST history documented; live spot gold entitlement and free quota unknown. Official support advertises free keys at 25 API requests/day and possible verified educational/open-source exceptions; commercial use still requires written agreement. No claim PSP qualifies.",
    "sources": [
      "https://www.alphavantage.co",
      "https://www.alphavantage.co/documentation/",
      "https://www.alphavantage.co/terms_of_service/",
      "https://www.alphavantage.co/support/"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.alphavantage.co/terms_of_service/",
    "restrictedConfiguration": {
      "credentialRefs": [
        "ALPHA_VANTAGE_API_KEY"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": false,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "Pricing advertises free noncommercial end-of-day equities and 100 requests/month; FAQ conflicts at 1000, use conservative 100 pending confirmation. Not verified for required live forex/gold.",
    "sources": [
      "https://marketstack.com",
      "https://marketstack.com/documentation",
      "https://marketstack.com/pricing",
      "https://marketstack.com/faq"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "unknown",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://marketstack.com/pricing",
    "restrictedConfiguration": {
      "credentialRefs": [
        "MARKETSTACK_API_KEY"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "Display or redistribution requires specific data display/licensing agreement. Commercial plan price, live gold and free entitlement unknown.",
    "sources": [
      "https://site.financialmodelingprep.com",
      "https://site.financialmodelingprep.com/developer/docs",
      "https://site.financialmodelingprep.com/terms-of-service",
      "https://site.financialmodelingprep.com/developer/docs/pricing?planType=commercial"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://site.financialmodelingprep.com/terms-of-service",
    "restrictedConfiguration": {
      "credentialRefs": [
        "FMP_API_KEY"
      ],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "No official licensed Yahoo Finance market-data endpoint confirmed; no scraping or unofficial wrappers. Commercial exploitation without explicit permission restricted.",
    "sources": [
      "https://finance.yahoo.com",
      "https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html",
      "https://legal.yahoo.com/sg/en/yahoo/terms/otos/index.html"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "documented-or-candidate",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html",
    "restrictedConfiguration": {
      "credentialRefs": [],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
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
    "notes": "Official page presents JavaScript verification; do not circumvent. API and commercial terms not verified; historical availability, instrument identities and rights unknown.",
    "sources": [
      "https://stooq.com",
      "https://stooq.com/t/",
      "https://stooq.com/"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "unknown",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://stooq.com/",
    "restrictedConfiguration": {
      "credentialRefs": [],
      "serverOnly": true,
      "credentialValuesStored": false
    }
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
      "trialOnly": null,
      "annual": null,
      "mandatoryUpgrade": null,
      "commercialLicense": null,
      "historyPackage": null,
      "streamPackage": null,
      "mandatoryConversion": null,
      "additionalInfrastructure": null
    },
    "limits": {
      "requestsPerMinute": null,
      "connections": null,
      "subscriptions": null,
      "historicalBars": 300
    },
    "permissions": {
      "display": {
        "status": "denied",
        "evidence": "https://www.coinbase.com/legal/market_data",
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
        "status": "denied",
        "evidence": "https://www.coinbase.com/legal/market_data",
        "expires": null
      },
      "indicator": {
        "status": "denied",
        "evidence": "https://www.coinbase.com/legal/market_data",
        "expires": null
      },
      "redistribute": {
        "status": "denied",
        "evidence": "https://www.coinbase.com/legal/market_data",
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
    "agreement": "written-consent-required",
    "technical": "documented",
    "approval": "pending",
    "activation": "disabled",
    "permissionEvidence": "https://www.coinbase.com/legal/market_data",
    "contact": "https://www.coinbase.com/legal/market_data",
    "notes": "Public candle endpoint documented; exchange spot is not a broker CFD. Standard Market Data Terms restrict public end-user applications, third-party display/derived products and AI/automated-system development or benchmarking without prior written consent. Standard use denied; approval pending written exception. No data probe or authenticated API access attempted.",
    "sources": [
      "https://www.coinbase.com",
      "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles",
      "https://www.coinbase.com/legal/market_data"
    ],
    "coverageStatus": {
      "gold": "unknown",
      "forex": "unknown",
      "instrumentIdentity": "Exact aliases only; availability requires actual entitlement evidence."
    },
    "probeStatus": "not-probed",
    "accessConditions": {
      "dataOnly": null,
      "sandbox": null,
      "requiredAgreement": "unknown",
      "delay": null,
      "historicalDepth": null,
      "freeQuotaSufficient": null
    },
    "costEvidence": "https://www.coinbase.com/legal/market_data",
    "restrictedConfiguration": {
      "credentialRefs": [],
      "serverOnly": false,
      "credentialValuesStored": false
    }
  }
];
