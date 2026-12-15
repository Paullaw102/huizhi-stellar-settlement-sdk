# Huizhi Stellar Settlement SDK

**Non-custodial B2B cross-border FX path-payment routing and SEP-24 anchor discovery toolkit on Stellar.**

Maintained by **Hongkong huizhi Technology Development Limited** ([www.huizhipay.com](https://www.huizhipay.com)).

## Overview

Huizhi Settlement Bridge (HSB) uses the Stellar network as a low-cost clearing rail for cross-border B2B corridors (such as `EURC` / `USDC` liquidity routing) and compliant fiat-to-stablecoin ramps via licensed anchors.

This open-source, read-only SDK provides:
- **Horizon `strict-send` Path Quotes**: Queries Stellar Mainnet (`horizon.stellar.org`) for optimal multi-hop liquidity paths with strict asset issuer allowlisting (`EURC`, `USDC`) and configurable slippage bounds.
- **SEP-1 / SEP-24 Anchor Discovery**: Fetches whitelisted anchor `stellar.toml` metadata and `/info` asset limits/fee rules without handling user private keys.

## Repository Structure

```text
huizhi-stellar-settlement-sdk/
├── README.md
└── sdk/
    ├── package.json
    └── stellarHorizonKit.ts
