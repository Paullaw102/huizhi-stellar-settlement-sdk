import crypto from "crypto";

export interface SdpRecipientInput {
  contractorId: string;
  contactChannel: string; // Email or E.164 phone for SDP recipient registration
  walletAddress?: string; // Optional; if omitted, SDP triggers self-registration / claim flow
  amount: number;
  hasTrustline?: boolean;
}

export interface SdpBatchInput {
  batchName: string;
  assetCode: "USDC" | "EURC";
  countryCode: string;
  recipients: SdpRecipientInput[];
  xlmUsdPrice?: number;
}

export interface SdpDisbursementPlan {
  protocol: "STELLAR_DISBURSEMENT_PLATFORM";
  nonCustodial: true;
  batchId: string;
  batchName: string;
  asset: {
    code: "USDC" | "EURC";
    issuer: string;
  };
  countryCode: string;
  summary: {
    recipientCount: number;
    directWalletCount: number;
    selfClaimRegistrationCount: number;
    totalAmount: number;
    nativeTxBatchesRequired: number;
  };
  feeBumpEstimate: {
    sponsoredByRelayer: true;
    totalStroops: number;
    totalXlm: number;
    estimatedUsd: number;
  };
  sdpCsvInstructions: string;
  audit: {
    wormMemoHash: string;
    createdAt: string;
  };
}

const ASSET_ISSUERS: Record<"USDC" | "EURC", string> = {
  USDC: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  EURC: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
};

const BASE_FEE_STROOPS = 100;

function sanitizeCsvField(val: string): string {
  const clean = String(val || "").replace(/[\r\n]/g, " ").trim();
  if (clean.includes(",") || clean.includes('"')) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

/**
 * Prepare a Stellar Disbursement Platform (SDP) compliant payroll batch,
 * generating both the structured summary and RFC-4180 CSV instructions
 * ready for SDP POST /disbursements/:id/instructions.
 */
export function buildSdpDisbursementBatch(input: SdpBatchInput): SdpDisbursementPlan {
  const batchName = String(input.batchName || "").trim();
  if (!batchName) throw new Error("batchName is required");
  if (!Array.isArray(input.recipients) || input.recipients.length === 0) {
    throw new Error("At least 1 recipient is required");
  }
  if (input.recipients.length > 100) {
    throw new Error("Single-transaction SDP batch preview supports up to 100 recipients");
  }

  let totalAmount = 0;
  let directWalletCount = 0;
  let selfClaimRegistrationCount = 0;

  const csvRows: string[] = ["id,contact,amount,wallet_address,delivery_mode"];

  for (let i = 0; i < input.recipients.length; i++) {
    const r = input.recipients[i];
    if (!r.contractorId || !r.contactChannel) {
      throw new Error(`Recipient at index ${i} missing contractorId or contactChannel`);
    }
    if (!Number.isFinite(r.amount) || r.amount <= 0) {
      throw new Error(`Recipient at index ${i} must have a positive amount`);
    }

    const wallet = String(r.walletAddress || "").trim();
    const validWallet =
      (wallet.startsWith("G") && wallet.length === 56) ||
      (wallet.startsWith("M") && wallet.length === 69);

    const directReady = validWallet && r.hasTrustline !== false;
    if (directReady) {
      directWalletCount++;
    } else {
      selfClaimRegistrationCount++;
    }

    totalAmount = Number((totalAmount + r.amount).toFixed(4));
    csvRows.push(
      [
        sanitizeCsvField(r.contractorId),
        sanitizeCsvField(r.contactChannel),
        r.amount.toFixed(2),
        sanitizeCsvField(validWallet ? wallet : ""),
        directReady ? "DIRECT_PAYMENT" : "SDP_INVITE_OR_CLAIMABLE",
      ].join(",")
    );
  }

  const totalStroops = input.recipients.length * BASE_FEE_STROOPS;
  const totalXlm = Number((totalStroops / 1e7).toFixed(7));
  const xlmUsd = input.xlmUsdPrice ?? 0.12;
  const batchId = `SDP_HZ_${Date.now().toString(36).toUpperCase()}`;
  const sdpCsvInstructions = csvRows.join("\n");

  const wormMemoHash = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        batchId,
        batchName,
        assetCode: input.assetCode,
        totalAmount,
        recipientCount: input.recipients.length,
      })
    )
    .digest("hex");

  return {
    protocol: "STELLAR_DISBURSEMENT_PLATFORM",
    nonCustodial: true,
    batchId,
    batchName,
    asset: {
      code: input.assetCode,
      issuer: ASSET_ISSUERS[input.assetCode],
    },
    countryCode: String(input.countryCode || "HK").toUpperCase(),
    summary: {
      recipientCount: input.recipients.length,
      directWalletCount,
      selfClaimRegistrationCount,
      totalAmount,
      nativeTxBatchesRequired: Math.ceil(input.recipients.length / 100),
    },
    feeBumpEstimate: {
      sponsoredByRelayer: true,
      totalStroops,
      totalXlm,
      estimatedUsd: Number((totalXlm * xlmUsd).toFixed(6)),
    },
    sdpCsvInstructions,
    audit: {
      wormMemoHash,
      createdAt: new Date().toISOString(),
    },
  };
}
