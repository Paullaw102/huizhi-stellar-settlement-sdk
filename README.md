# HuizhiPay Stellar Settlement SDK & Soroban Escrow

Non-custodial B2B cross-border settlement, treasury routing, and milestone escrow for **HuizhiPay** ([huizhipay.com](https://huizhipay.com) | [app.huizhipay.org](https://app.huizhipay.org) | [ops.huizhipay.org](https://ops.huizhipay.org)) on **Stellar** and **Soroban**.

> **Non-Custodial & Security Boundary:** This repository contains open-source integration modules and reference contracts only. HuizhiPay never custodies customer private keys or pools client funds, pins verified asset issuers (`USDC`, `EURC`), enforces protocol-level fee ceilings (`<= 300 bps`), and binds settlements to `SHA-256` blinded digests with zero plaintext PII on-chain.

---

## Deployed Stellar Testnet Contract

| Field | Value |
| :--- | :--- |
| **Contract Name** | `HuizhiEscrowContract` (`contracts/huizhi_escrow`) |
| **Network** | Stellar Testnet |
| **Contract ID** | `CDT2WYH3PZ6BR6SVXAQJLATLA2JUQE5RSDNQ2DS7OIBTT5AN66Y25ZVU` |
| **WASM Hash** | `2902a25eef5f63371a6819f853525f0ad0cfd938511a4f98454feef6a989542a` |
| **Deploy Tx Hash** | `07d0cd7a9826e945a0974de47217571b05b13cb27d629b66d75d41a8827718cc` |
| **Live Sample Order Hash** | `6875697a68695f7374656c6c61725f746573746e65745f6f726465725f303031` |
| **Explorer** | [View on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CDT2WYH3PZ6BR6SVXAQJLATLA2JUQE5RSDNQ2DS7OIBTT5AN66Y25ZVU) |

---

## 5-Block SCF Integration Architecture

1. **Circle CCTP (`sdk/integrations/circleCctpBridge.ts`)**
   Bridges verified EVM escrow liquidity (`Polygon`, `Arbitrum`, `Base`) to Stellar native `USDC` on a 1:1 burn-and-mint basis and queries Circle's public Iris Attestation API.
2. **Stellar Broker (`sdk/integrations/stellarBrokerRouter.ts`)**
   Aggregates liquidity across Stellar Broker, Soroban AMM, Aquarius, and Horizon `/paths/strict-send` orderbooks with strict asset-issuer allowlisting, slippage guards, and BPS margin estimation.
3. **Trustless Work (`sdk/integrations/trustlessWorkEscrow.ts`)**
   Builds non-custodial multi-milestone B2B escrow payloads with logistics triggers, `<= 300 bps` fee-cap validation, dispute lock states, and `SHA-256` blinded order hashes.
4. **Stellar Disbursement Platform / SDP (`sdk/integrations/sdpPayrollAdapter.ts`)**
   Prepares batch contractor payroll plans, fee-bump sponsorship estimates, and RFC-4180 CSV disbursement instructions (`DIRECT_PAYMENT` and `SDP_INVITE_OR_CLAIMABLE`).
5. **Stellar Wallets Kit (`sdk/integrations/walletsKitConfig.ts`)**
   Defines client-side non-custodial signing policies and session metadata for Freighter, xBull, Albedo, and LOBSTR without server-side private key custody.

---

## Repository Layout

```text
huizhi-stellar-settlement-sdk/
├── contracts/
│   └── huizhi_escrow/
│       ├── Cargo.toml
│       └── src/lib.rs
└── sdk/
    ├── package.json
    ├── demoIntegrations.ts
    ├── stellarHorizonKit.ts
    └── integrations/
        ├── circleCctpBridge.ts
        ├── stellarBrokerRouter.ts
        ├── trustlessWorkEscrow.ts
        ├── sdpPayrollAdapter.ts
        └── walletsKitConfig.ts
```

---

## Quick Start (Local Run)

**Prerequisites:** `Node.js 18+` for the TypeScript SDK; `Rust` and `Stellar CLI` (optional) for building or querying the Soroban contract.

### 1. Run the 5-Block Integration Demo

```bash
cd sdk
npm install
npm run demo:integrations
```

### 2. Build & Inspect the Deployed Soroban Contract (Read-Only, No Private Key Required)

```bash
cd contracts/huizhi_escrow
stellar contract build
stellar contract invoke \
  --id CDT2WYH3PZ6BR6SVXAQJLATLA2JUQE5RSDNQ2DS7OIBTT5AN66Y25ZVU \
  --source-account GD2ITC4U3KO6ZDBOYXWFH565USXXMVFGM3YYQRLNWXD7BNFPTZMUMX4Y \
  --network testnet \
  -- get_escrow \
  --order_hash 6875697a68695f7374656c6c61725f746573746e65745f6f726465725f303031
```

---

## License

MIT
