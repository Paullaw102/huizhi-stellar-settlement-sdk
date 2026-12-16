import crypto from "crypto";

export type EscrowNetwork = "STELLAR_TESTNET" | "STELLAR_MAINNET";

export interface EscrowMilestoneInput {
  code: string;
  description: string;
  sharePct: number;
  logisticsTrigger: "DEPOSIT_CONFIRMED" | "BILL_OF_LADING_VERIFIED" | "17TRACK_DELIVERED";
}

export interface TrustlessWorkEscrowInput {
  orderRef: string;
  network?: EscrowNetwork;
  buyerAddress: string;
  supplierAddress: string;
  disputeResolverAddress: string; // 2-of-2 multisig arbitrator
  platformTreasuryAddress: string;
  assetCode: "USDC" | "EURC";
  totalAmount: number;
  platformFeeBps?: number; // Hard-capped <= 300 bps
  milestones?: EscrowMilestoneInput[];
}

export interface TrustlessWorkEscrowPayload {
  protocol: "TRUSTLESS_WORK_ESCROW";
  nonCustodial: true;
  network: EscrowNetwork;
  apiBaseUrl: string;
  engagementId: string;
  title: string;
  roles: {
    approver: string;
    serviceProvider: string;
    disputeResolver: string;
    releaseSigner: string;
    platformAddress: string;
  };
  trustline: {
    symbol: "USDC" | "EURC";
    issuer: string;
  };
  financials: {
    totalAmount: number;
    platformFeeBps: number;
    platformFeePct: number;
    feeCapEnforcedBps: 300;
  };
  milestones: Array<{
    index: number;
    code: string;
    description: string;
    sharePct: number;
    amount: number;
    logisticsTrigger: EscrowMilestoneInput["logisticsTrigger"];
    status: "PENDING";
  }>;
  compliance: {
    piiOnChain: false;
    blindedOrderHash: string;
    createdAt: string;
  };
}

const ISSUERS: Record<"USDC" | "EURC", string> = {
  USDC: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  EURC: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
};

const DEFAULT_B2B_MILESTONES: EscrowMilestoneInput[] = [
  {
    code: "M1_DEPOSIT",
    description: "Initial production deposit release",
    sharePct: 30,
    logisticsTrigger: "DEPOSIT_CONFIRMED",
  },
  {
    code: "M2_SHIPMENT",
    description: "Bill of Lading & customs export clearance",
    sharePct: 50,
    logisticsTrigger: "BILL_OF_LADING_VERIFIED",
  },
  {
    code: "M3_DELIVERY",
    description: "Final delivery verified via 17TRACK webhook",
    sharePct: 20,
    logisticsTrigger: "17TRACK_DELIVERED",
  },
];

function assertStellarAddress(addr: string, label: string): string {
  const clean = String(addr || "").trim();
  const valid =
    (clean.startsWith("G") && clean.length === 56) ||
    (clean.startsWith("M") && clean.length === 69);
  if (!valid) {
    throw new Error(`${label} must be a valid Stellar G... or M... address`);
  }
  return clean;
}

/**
 * Construct a Trustless Work non-custodial multi-milestone escrow deployment payload
 * aligned with HuizhiPay's 17TRACK logistics triggers and <= 300 bps fee ceiling.
 */
export function buildTrustlessWorkEscrow(
  input: TrustlessWorkEscrowInput
): TrustlessWorkEscrowPayload {
  const orderRef = String(input.orderRef || "").trim();
  if (!orderRef) throw new Error("orderRef is required");
  if (!Number.isFinite(input.totalAmount) || input.totalAmount <= 0) {
    throw new Error("totalAmount must be positive");
  }

  const feeBps = input.platformFeeBps ?? 35;
  if (!Number.isFinite(feeBps) || feeBps < 0 || feeBps > 300) {
    throw new Error("platformFeeBps violates hard ceiling (0..300 bps)");
  }

  const buyer = assertStellarAddress(input.buyerAddress, "buyerAddress");
  const supplier = assertStellarAddress(input.supplierAddress, "supplierAddress");
  const resolver = assertStellarAddress(
    input.disputeResolverAddress,
    "disputeResolverAddress"
  );
  const treasury = assertStellarAddress(
    input.platformTreasuryAddress,
    "platformTreasuryAddress"
  );

  const milestones = input.milestones?.length ? input.milestones : DEFAULT_B2B_MILESTONES;
  const pctSum = milestones.reduce((acc, m) => acc + Number(m.sharePct || 0), 0);
  if (Math.abs(pctSum - 100) > 0.01) {
    throw new Error(`Milestone share percentages must sum to 100% (got ${pctSum}%)`);
  }

  const network: EscrowNetwork = input.network || "STELLAR_TESTNET";
  const apiBaseUrl =
    network === "STELLAR_MAINNET"
      ? "https://api.trustlesswork.com"
      : "https://dev.api.trustlesswork.com";

  const blindedOrderHash = crypto
    .createHash("sha256")
    .update(`HUIZHI_TW_ESCROW:${orderRef}:${buyer}:${supplier}:${input.totalAmount}`)
    .digest("hex");

  return {
    protocol: "TRUSTLESS_WORK_ESCROW",
    nonCustodial: true,
    network,
    apiBaseUrl,
    engagementId: `HZ-TW-${blindedOrderHash.slice(0, 12).toUpperCase()}`,
    title: `HuizhiPay B2B Trade Escrow (${orderRef})`,
    roles: {
      approver: buyer,
      serviceProvider: supplier,
      disputeResolver: resolver,
      releaseSigner: buyer,
      platformAddress: treasury,
    },
    trustline: {
      symbol: input.assetCode,
      issuer: ISSUERS[input.assetCode],
    },
    financials: {
      totalAmount: Number(input.totalAmount.toFixed(4)),
      platformFeeBps: feeBps,
      platformFeePct: Number((feeBps / 100).toFixed(4)),
      feeCapEnforcedBps: 300,
    },
    milestones: milestones.map((m, idx) => ({
      index: idx,
      code: m.code,
      description: m.description,
      sharePct: m.sharePct,
      amount: Number(((input.totalAmount * m.sharePct) / 100).toFixed(4)),
      logisticsTrigger: m.logisticsTrigger,
      status: "PENDING",
    })),
    compliance: {
      piiOnChain: false,
      blindedOrderHash,
      createdAt: new Date().toISOString(),
    },
  };
}
