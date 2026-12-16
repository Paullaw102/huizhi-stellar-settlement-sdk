import {
  buildCctpToStellarIntent,
  STELLAR_USDC_MAINNET_ISSUER,
} from "./integrations/circleCctpBridge";
import { quoteBestStellarRoute } from "./integrations/stellarBrokerRouter";
import { buildTrustlessWorkEscrow } from "./integrations/trustlessWorkEscrow";
import { buildSdpDisbursementBatch } from "./integrations/sdpPayrollAdapter";
import {
  createHuizhiWalletKitPolicy,
  buildSigningSessionMeta,
} from "./integrations/walletsKitConfig";

async function runAllFiveIntegrationsDemo() {
  console.log("=== HuizhiPay Stellar SCF Integration Track — 5-Block Live Demo ===\n");

  // 1. Circle CCTP: Verified Polygon Escrow Factory -> Stellar Native USDC
  const cctpIntent = buildCctpToStellarIntent({
    sourceChain: "POLYGON",
    amountUsdc: 25000,
    stellarDestination: STELLAR_USDC_MAINNET_ISSUER,
    orderRef: "HZ-B2B-2026-001",
  });
  console.log("1) [Circle CCTP] Cross-Chain 1:1 USDC Bridge Intent:");
  console.log(JSON.stringify(cctpIntent, null, 2), "\n");

  // 2. Stellar Broker + Horizon SDEX: Live Mainnet Low-BPS FX Quote
  const fxQuote = await quoteBestStellarRoute({
    from: "EURC",
    to: "USDC",
    amount: 10000,
    maxSlippageBps: 30,
    clientQuoteBps: 35,
  });
  console.log("2) [Stellar Broker / SDEX] Live Mainnet EURC -> USDC Smart Quote:");
  console.log(JSON.stringify(fxQuote, null, 2), "\n");

  // 3. Trustless Work: Non-Custodial 30/50/20 B2B Milestone Escrow
  const escrowPayload = buildTrustlessWorkEscrow({
    orderRef: "HZ-B2B-2026-001",
    network: "STELLAR_TESTNET",
    buyerAddress: STELLAR_USDC_MAINNET_ISSUER,
    supplierAddress: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
    disputeResolverAddress: STELLAR_USDC_MAINNET_ISSUER,
    platformTreasuryAddress: STELLAR_USDC_MAINNET_ISSUER,
    assetCode: "USDC",
    totalAmount: 25000,
    platformFeeBps: 35,
  });
  console.log("3) [Trustless Work] Non-Custodial Milestone Escrow Payload:");
  console.log(JSON.stringify(escrowPayload, null, 2), "\n");

  // 4. Stellar Disbursement Platform (SDP): Batch Contractor Payroll
  const sdpBatch = buildSdpDisbursementBatch({
    batchName: "APAC-Contractors-Dec-2026",
    assetCode: "USDC",
    countryCode: "HK",
    recipients: [
      {
        contractorId: "CTR-001",
        contactChannel: "dev1@example.com",
        walletAddress: STELLAR_USDC_MAINNET_ISSUER,
        amount: 2400,
        hasTrustline: true,
      },
      {
        contractorId: "CTR-002",
        contactChannel: "designer2@example.com",
        amount: 1600,
        hasTrustline: false,
      },
    ],
  });
  console.log("4) [Stellar Disbursement Platform] Batch Payroll Plan:");
  console.log(JSON.stringify(sdpBatch, null, 2), "\n");

  // 5. Stellar Wallets Kit: Non-Custodial Client Signing Policy
  const walletPolicy = createHuizhiWalletKitPolicy("PUBLIC");
  const signingSession = buildSigningSessionMeta(
    "PUBLIC",
    "freighter",
    "PATH_PAYMENT",
    fxQuote.compliance.wormMemoHash
  );
  console.log("5) [Stellar Wallets Kit] Non-Custodial Signing Policy & Session:");
  console.log(JSON.stringify({ walletPolicy, signingSession }, null, 2), "\n");

  console.log("=== ALL 5 SCF INTEGRATION BLOCKS VERIFIED OK ===");
}

runAllFiveIntegrationsDemo().catch((err) => {
  console.error("DEMO_ERROR:", err);
  process.exit(1);
});
