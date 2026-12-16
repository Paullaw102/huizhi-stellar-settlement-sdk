import crypto from "crypto";

export type SupportedEvmChain = "ARBITRUM" | "BASE" | "POLYGON";

export interface EvmCctpSourceConfig {
  chainId: number;
  cctpDomain: number;
  usdcContract: string;
  huizhiEscrowFactory: string;
  explorerBaseUrl: string;
}

/**
 * Verified HuizhiPay mainnet EVM escrow factories bridged to Stellar via Circle CCTP.
 * Non-custodial: this module only constructs routing intents and queries public Iris attestations.
 */
export const EVM_CCTP_SOURCES: Record<SupportedEvmChain, EvmCctpSourceConfig> = {
  ARBITRUM: {
    chainId: 42161,
    cctpDomain: 3,
    usdcContract: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    huizhiEscrowFactory: "0xbB68bac5d3CC27A3419eEbf60B27d0ceB81A10Fd",
    explorerBaseUrl: "https://arbiscan.io",
  },
  BASE: {
    chainId: 8453,
    cctpDomain: 6,
    usdcContract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    huizhiEscrowFactory: "0xbB68bac5d3CC27A3419eEbf60B27d0ceB81A10Fd",
    explorerBaseUrl: "https://basescan.org",
  },
  POLYGON: {
    chainId: 137,
    cctpDomain: 7,
    usdcContract: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
    huizhiEscrowFactory: "0xbB68bac5d3CC27A3419eEbf60B27d0ceB81A10Fd",
    explorerBaseUrl: "https://polygonscan.com",
  },
};

export const STELLAR_USDC_MAINNET_ISSUER =
  "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";

export interface CctpBridgeIntentInput {
  sourceChain: SupportedEvmChain;
  amountUsdc: number;
  stellarDestination: string; // Standard G... or SEP-23 Muxed M... account
  orderRef: string;
  testnet?: boolean;
}

export interface CctpBridgeIntent {
  protocol: "CIRCLE_CCTP";
  nonCustodial: true;
  networkMode: "MAINNET" | "TESTNET";
  source: {
    chain: SupportedEvmChain;
    chainId: number;
    cctpDomain: number;
    usdcContract: string;
    huizhiEscrowFactory: string;
  };
  destination: {
    network: "STELLAR_MAINNET" | "STELLAR_TESTNET";
    assetCode: "USDC";
    assetIssuer: string;
    recipient: string;
    isMuxedAccount: boolean;
  };
  settlement: {
    amountUsdc: number;
    amountMicroUsdc: string;
    slippageBps: 0;
    settlementRatio: "1:1_NATIVE_BURN_AND_MINT";
  };
  audit: {
    orderRef: string;
    wormMemoHash: string;
    createdAt: string;
  };
}

export interface CircleAttestationResult {
  ok: boolean;
  messageHash: string;
  irisEndpoint: string;
  status: string;
  attestation: string | null;
  httpStatus: number;
  latencyMs: number;
}

/**
 * Build a deterministic, non-custodial Circle CCTP bridge intent from a verified
 * HuizhiPay EVM escrow release to a Stellar native USDC destination.
 */
export function buildCctpToStellarIntent(
  input: CctpBridgeIntentInput
): CctpBridgeIntent {
  const source = EVM_CCTP_SOURCES[input.sourceChain];
  if (!source) {
    throw new Error(`Unsupported EVM source chain: ${input.sourceChain}`);
  }
  if (!Number.isFinite(input.amountUsdc) || input.amountUsdc <= 0) {
    throw new Error("amountUsdc must be a positive number");
  }

  const recipient = String(input.stellarDestination || "").trim();
  const isG = recipient.startsWith("G") && recipient.length === 56;
  const isM = recipient.startsWith("M") && recipient.length === 69;
  if (!isG && !isM) {
    throw new Error(
      "stellarDestination must be a valid 56-char G... or 69-char M... Stellar address"
    );
  }

  const orderRef = String(input.orderRef || "").trim();
  if (!orderRef) {
    throw new Error("orderRef is required for WORM audit binding");
  }

  const amountMicroUsdc = Math.round(input.amountUsdc * 1_000_000).toString();
  const createdAt = new Date().toISOString();
  const wormMemoHash = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        protocol: "CIRCLE_CCTP",
        sourceChain: input.sourceChain,
        amountMicroUsdc,
        recipient,
        orderRef,
      })
    )
    .digest("hex");

  return {
    protocol: "CIRCLE_CCTP",
    nonCustodial: true,
    networkMode: input.testnet ? "TESTNET" : "MAINNET",
    source: {
      chain: input.sourceChain,
      chainId: source.chainId,
      cctpDomain: source.cctpDomain,
      usdcContract: source.usdcContract,
      huizhiEscrowFactory: source.huizhiEscrowFactory,
    },
    destination: {
      network: input.testnet ? "STELLAR_TESTNET" : "STELLAR_MAINNET",
      assetCode: "USDC",
      assetIssuer: STELLAR_USDC_MAINNET_ISSUER,
      recipient,
      isMuxedAccount: isM,
    },
    settlement: {
      amountUsdc: Number(input.amountUsdc.toFixed(6)),
      amountMicroUsdc,
      slippageBps: 0,
      settlementRatio: "1:1_NATIVE_BURN_AND_MINT",
    },
    audit: {
      orderRef,
      wormMemoHash,
      createdAt,
    },
  };
}

/**
 * Query Circle's public Iris Attestation API (read-only, no API key required)
 * to check whether a CCTP burn message is ready to mint on Stellar.
 */
export async function fetchCircleAttestation(
  messageHash: string,
  testnet = false
): Promise<CircleAttestationResult> {
  const cleanHash = String(messageHash || "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(cleanHash)) {
    throw new Error("messageHash must be a 0x-prefixed 32-byte hex string");
  }

  const baseUrl = testnet
    ? "https://iris-api-sandbox.circle.com"
    : "https://iris-api.circle.com";
  const irisEndpoint = `${baseUrl}/attestations/${cleanHash}`;

  const startedAt = Date.now();
  const resp = await fetch(irisEndpoint, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
  });
  const latencyMs = Date.now() - startedAt;

  let payload: Record<string, unknown> = {};
  try {
    payload = (await resp.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  return {
    ok: resp.ok,
    messageHash: cleanHash,
    irisEndpoint,
    status: String(payload.status || (resp.status === 404 ? "not_found" : "error")),
    attestation: typeof payload.attestation === "string" ? payload.attestation : null,
    httpStatus: resp.status,
    latencyMs,
  };
}
