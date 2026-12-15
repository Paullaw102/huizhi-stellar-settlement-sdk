# Huizhi Stellar Settlement SDK

**Non-custodial B2B cross-border FX path-payment routing and SEP-24 anchor discovery toolkit on Stellar.**

Maintained by **Hongkong huizhi Technology Development Limited** ([huizhipay.com](https://www.huizhipay.com)).

## Overview

Huizhi Settlement Bridge (HSB) uses the Stellar network as a low-cost, T+0 clearing rail for cross-border B2B corridors (such as EURC/USDC liquidity routing) and compliant fiat-to-stablecoin ramps via licensed anchors.

This open-source, read-only SDK provides:
- **Horizon `strict-send` Path Quotes**: Real-time multi-hop liquidity routing on Stellar Mainnet (`horizon.stellar.org`) with strict Circle asset issuer allowlisting (`EURC`, `USDC`) and slippage guardrails.
- **SEP-1 / SEP-24 Anchor Discovery**: Automated inspection of whitelisted anchor `stellar.toml` metadata, `/info` asset limits, and fee schedules without ever touching user private keys.

## Verified Mainnet Assets

| Asset | Issuer (Stellar Mainnet) |
| :--- | :--- |
| **USDC** | `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` |
| **EURC** | `GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2` |

## Quick Start

```bash
cd sdk
npm install
npm run demo
