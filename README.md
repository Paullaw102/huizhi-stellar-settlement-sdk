# Huizhi Stellar Settlement SDK

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Network: Stellar Mainnet](https://img.shields.io/badge/Network-Stellar%20Mainnet-000000.svg)](https://horizon.stellar.org)
[![Standards: SEP-1 / SEP-24](https://img.shields.io/badge/Standards-SEP--1%20%7C%20SEP--24-16a34a.svg)](https://stellar.org/protocol/sep-24)
[![Architecture: Non-Custodial](https://img.shields.io/badge/Architecture-Non--Custodial-0f172a.svg)](#security--non-custodial-boundaries)

**Production-oriented, non-custodial TypeScript SDK for Stellar Mainnet Horizon path-payment FX quoting and SEP-1 / SEP-24 licensed anchor discovery.**

Maintained by **Hongkong huizhi Technology Development Limited** ([www.huizhipay.com](https://www.huizhipay.com)).

---

## Overview

Cross-border B2B settlement corridors frequently suffer from opaque FX spreads, slow correspondent banking cycles, and fragmented regional payout rails. **Huizhi Settlement Bridge (HSB)** integrates the Stellar network as a low-cost clearing and liquidity discovery layer alongside multi-chain escrow rails.

This open-source, read-only SDK exposes the core Stellar routing primitives used in our settlement architecture:

- **Horizon `strict-send` Path Quoting**: Queries Stellar Mainnet (`horizon.stellar.org`) to discover optimal multi-hop liquidity paths across Circle-issued stablecoins (`EURC` / `USDC`) and native `XLM`, enforcing strict issuer allowlisting and configurable slippage bounds.
- **SEP-1 / SEP-24 Anchor Discovery**: Automatically resolves an anchor's `.well-known/stellar.toml` configuration, `WEB_AUTH_ENDPOINT` (SEP-10), `TRANSFER_SERVER_SEP0024`, and `/info` supported deposit/withdrawal assets.
- **Zero-Key, Non-Custodial Design**: Performs read-only quoting and pre-flight metadata inspection only. Transaction signing, wallet custody, and fiat compliance remain strictly on the client and licensed anchor side.

---

## Architecture Flow

```text
+-----------------------+        Read-Only Quotes & Pre-Flight        +-------------------------------+
|  Merchant / B2B ERP   | ------------------------------------------> |  Huizhi Stellar SDK (Local)   |
+-----------------------+                                             +---------------+---------------+
            |                                                                         |
            | Client-Side Signing (SEP-10 / Wallet)                   +---------------+---------------+
            v                                                         |                               |
+-----------------------+                                             v                               v
|  Licensed SEP-24      |                                  +---------------------+         +---------------------+
|  Fiat Anchor          |                                  |  Stellar Horizon    |         |  Anchor stellar.toml|
|  (KYC / Fiat Rails)   |                                  |  /paths/strict-send |         |  & SEP-24 /info     |
+-----------------------+                                  +---------------------+         +---------------------+
```

---

## Verified Mainnet Asset Allowlist

To prevent spoofed asset attacks on the Stellar DEX, the SDK restricts quoting to verified asset issuers:

| Asset | Type | Verified Mainnet Issuer |
| :--- | :--- | :--- |
| **USDC** | `credit_alphanum4` | `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` (Circle) |
| **EURC** | `credit_alphanum4` | `GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2` (Circle) |
| **XLM** | `native` | Native Stellar Lumens |

---

## Repository Structure

```text
huizhi-stellar-settlement-sdk/
├── LICENSE
├── README.md
└── sdk/
    ├── package.json
    └── stellarHorizonKit.ts
```

---

## Quick Start

### Prerequisites
- Node.js `>= 18.0.0` (uses native `fetch`)
- npm `>= 9.0.0`

### Install & Run Live Mainnet Demo

```bash
cd sdk
npm install
npm run demo
```

### Optional Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `STELLAR_HORIZON_URL` | `https://horizon.stellar.org` | Horizon API endpoint (switch to `https://horizon-testnet.stellar.org` for Testnet) |

---

## API Reference

### 1. `quoteStrictSend(fromSymbol, toSymbol, sourceAmount, maxSlippageBps)`

Queries Stellar Horizon `/paths/strict-send`, selects the highest-output path, and computes the slippage-protected minimum receive amount.

```typescript
import { quoteStrictSend } from "./stellarHorizonKit";

const quote = await quoteStrictSend("EURC", "USDC", 10000, 50);
console.log(quote);
```

**Sample Output:**

```json
{
  "network": "STELLAR_MAINNET",
  "corridor": "EURC/USDC",
  "sourceAmount": 10000,
  "destinationAmount": 10785.42,
  "impliedRate": 1.078542,
  "minReceiveWithSlippage": 10731.4929,
  "routePath": ["EURC", "XLM", "USDC"],
  "latencyMs": 312
}
```

### 2. `discoverSep24Anchor(domain)`

Fetches `https://<domain>/.well-known/stellar.toml` and queries the anchor's SEP-24 `/info` endpoint to inspect supported deposit and withdrawal assets.

```typescript
import { discoverSep24Anchor } from "./stellarHorizonKit";

const anchor = await discoverSep24Anchor("testanchor.stellar.org");
console.log(anchor);
```

**Sample Output:**

```json
{
  "domain": "testanchor.stellar.org",
  "networkPassphrase": "Test SDF Network ; September 2015",
  "webAuthEndpoint": "[https://testanchor.stellar.org/auth](https://testanchor.stellar.org/auth)",
  "transferServerSep24": "[https://testanchor.stellar.org/sep24](https://testanchor.stellar.org/sep24)",
  "depositAssets": ["SRT", "USDC", "native"],
  "withdrawAssets": ["SRT", "USDC", "native"]
}
```

---

## Security & Non-Custodial Boundaries

- **No Private Key Access**: This SDK never requests, stores, or transmits Stellar secret seeds (`S...`).
- **No Custodial Pooling**: All fiat on/off-ramp operations are delegated to licensed third-party SEP-24 anchors.
- **Asset Issuer Pinning**: Asset codes are bound to explicit Mainnet issuer public keys to mitigate counterfeit token routing.
- **Execution Disclaimer**: Quoted path outputs reflect live orderbook/AMM state at query time; final execution depends on on-chain liquidity, slippage tolerances, and anchor compliance rules.

---

## Related Open-Source Repositories

- **Celo Settlement & Escrow SDK**: [Paullaw102/huizhi-celo-settlement-sdk](https://github.com/Paullaw102/huizhi-celo-settlement-sdk) — Non-custodial B2B escrow smart contract (`HuizhiEscrow.sol`) and read-only inspection SDK verified on Celo Mainnet.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
