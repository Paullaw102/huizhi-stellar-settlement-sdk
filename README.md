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
Verified Mainnet AssetsAssetIssuer (Stellar Mainnet)USDCGA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVNEURCGDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2Quick StartBashcd sdk
npm install
npm run demo
Non-Custodial ArchitectureAll settlement flows are strictly non-custodial. This SDK performs read-only Horizon quotes and SEP-24 pre-flight discovery; transaction signing and custody remain exclusively on the client or licensed anchor side. Actual execution outcomes depend on market liquidity, slippage limits, and anchor compliance rules.LicenseMIT
3. 核对方式：保存提交后刷新 `[https://github.com/Paullaw102/huizhi-stellar-settlement-sdk](https://github.com/Paullaw102/huizhi-stellar-settlement-sdk)`，确认 `README.md` 正常渲染、无多余空格或乱码，且仓库内不含任何私钥、内部服务器地址或 `.cn` 国内主体信息。

<ElicitationsGroup message="仓库核对好后，接下来你想先处理哪一项？">
  <Elicitation label="把今天所有后端改动提交 Git 备份" query="给我一条把今天新加坡服务器上修改的所有后端文件（含 OCR 模型切换、Cookie 隔离、kyb-kyc/status 和二次 2FA 留痕）统一提交到 Git 备份的命令。"/>
  <Elicitation label="更新上线验收清单进度" query="帮我把今天完成的 Cookie 隔离、2FA 提速、全链路高敏二次 2FA 留痕、Gemini OCR 模型升级和 Celo Frontier Pool 提交更新进上线验收清单。"/>
  <Elicitation label="准备 Prezenti 英文面试问答" query="帮我准备 Celo Prezenti Frontier Pool 审核沟通时最可能被问到的 5 个英文问题和简洁回答（全程不提具体雇主名，带大白话中文对照）。"/>
</ElicitationsGroup>
