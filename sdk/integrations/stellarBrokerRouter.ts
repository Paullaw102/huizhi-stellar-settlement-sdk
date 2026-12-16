import crypto from "crypto";

export type AllowedAssetSymbol = "USDC" | "EURC" | "XLM";

export interface StellarAssetSpec {
  symbol: AllowedAssetSymbol;
  type: "native" | "credit_alphanum4";
  issuer: string | null;
  brokerAssetId: string;
}

/**
 * Strict Mainnet issuer allowlist to prevent spoofed token routing.
 */
export const STELLAR_MAINNET_ALLOWLIST: Record<AllowedAssetSymbol, StellarAssetSpec> = {
  XLM: {
    symbol: "XLM",
    type: "native",
    issuer: null,
    brokerAssetId: "XLM",
  },
  USDC: {
    symbol: "USDC",
    type: "credit_alphanum4",
    issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    brokerAssetId: "USDC-GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  },
  EURC: {
    symbol: "EURC",
    type: "credit_alphanum4",
    issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
    brokerAssetId: "EURC-GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
  },
};

export interface SmartSwapQuoteParams {
  from: AllowedAssetSymbol;
  to: AllowedAssetSymbol;
  amount: number;
  maxSlippageBps?: number;
  clientQuoteBps?: number;
  horizonUrl?: string;
  stellarBrokerUrl?: string;
}

export interface LiquidityVenueQuote {
  venue: "STELLAR_BROKER_AGGREGATOR" | "STELLAR_HORIZON_SDEX";
  ok: boolean;
  destinationAmount: number | null;
  impliedRate: number | null;
  routePath: string[];
  latencyMs: number;
  note?: string;
}

export interface SmartSwapQuoteResult {
  protocol: "STELLAR_BROKER_MULTI_SOURCE_ROUTER";
  nonCustodial: true;
  corridor: string;
  sourceAmount: number;
  selectedVenue: LiquidityVenueQuote["venue"];
  bestDestinationAmount: number;
  bestImpliedRate: number;
  benchmarkRate: number;
  priceImpactBps: number;
  maxSlippageBps: number;
  slippageGuardPassed: boolean;
  minReceiveGuaranteed: number;
  routePath: string[];
  marginEconomics: {
    clientQuoteBps: number;
    estimatedFxImpactBps: number;
    estimatedNetMarginBps: number;
  };
  venuesCompared: LiquidityVenueQuote[];
  compliance: {
    assetIssuerPinned: true;
    sourceIssuer: string | null;
    destinationIssuer: string | null;
    wormMemoHash: string;
  };
}

async function queryHorizonStrictSend(
  horizonUrl: string,
  src: StellarAssetSpec,
  dst: StellarAssetSpec,
  amount: number
): Promise<LiquidityVenueQuote> {
  const qs = new URLSearchParams({
    source_asset_type: src.type,
    source_amount: String(amount),
    destination_assets: dst.type === "native" ? "native" : `${dst.symbol}:${dst.issuer}`,
  });
  if (src.type !== "native" && src.issuer) {
    qs.set("source_asset_code", src.symbol);
    qs.set("source_asset_issuer", src.issuer);
  }

  const startedAt = Date.now();
  try {
    const resp = await fetch(`${horizonUrl.replace(/\/$/, "")}/paths/strict-send?${qs.toString()}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    const latencyMs = Date.now() - startedAt;
    if (!resp.ok) {
      return {
        venue: "STELLAR_HORIZON_SDEX",
        ok: false,
        destinationAmount: null,
        impliedRate: null,
        routePath: [],
        latencyMs,
        note: `HORIZON_HTTP_${resp.status}`,
      };
    }

    const data = (await resp.json()) as {
      _embedded?: {
        records?: Array<{
          destination_amount?: string;
          path?: Array<{ asset_type: string; asset_code?: string }>;
        }>;
      };
    };
    const records = data._embedded?.records || [];
    if (!records.length) {
      return {
        venue: "STELLAR_HORIZON_SDEX",
        ok: false,
        destinationAmount: null,
        impliedRate: null,
        routePath: [],
        latencyMs,
        note: "NO_LIQUIDITY_PATH",
      };
    }

    records.sort(
      (a, b) => Number(b.destination_amount || 0) - Number(a.destination_amount || 0)
    );
    const best = records[0];
    const outAmt = Number(best.destination_amount || 0);
    const hops = (best.path || []).map((p) =>
      p.asset_type === "native" ? "XLM" : String(p.asset_code || "")
    );

    return {
      venue: "STELLAR_HORIZON_SDEX",
      ok: outAmt > 0,
      destinationAmount: Number(outAmt.toFixed(6)),
      impliedRate: Number((outAmt / amount).toFixed(6)),
      routePath: [src.symbol, ...hops, dst.symbol],
      latencyMs,
    };
  } catch (err) {
    return {
      venue: "STELLAR_HORIZON_SDEX",
      ok: false,
      destinationAmount: null,
      impliedRate: null,
      routePath: [],
      latencyMs: Date.now() - startedAt,
      note: err instanceof Error ? `${err.message} (${(err as any).cause?.code || (err as any).cause?.message || "no-cause"})` : "HORIZON_FETCH_ERROR",
    };
  }
}

async function queryStellarBrokerEstimate(
  brokerUrl: string,
  src: StellarAssetSpec,
  dst: StellarAssetSpec,
  amount: number
): Promise<LiquidityVenueQuote> {
  const qs = new URLSearchParams({
    sellingAsset: src.brokerAssetId,
    buyingAsset: dst.brokerAssetId,
    sellingAmount: String(amount),
  });
  const endpoint = `${brokerUrl.replace(/\/$/, "")}/quote?${qs.toString()}`;

  const startedAt = Date.now();
  try {
    const resp = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    const latencyMs = Date.now() - startedAt;
    if (!resp.ok) {
      return {
        venue: "STELLAR_BROKER_AGGREGATOR",
        ok: false,
        destinationAmount: null,
        impliedRate: null,
        routePath: [],
        latencyMs,
        note: `BROKER_HTTP_${resp.status}_FALLBACK_TO_HORIZON`,
      };
    }

    const data = (await resp.json()) as {
      estimatedBuyingAmount?: string | number;
      buyingAmount?: string | number;
      path?: string[];
    };
    const outAmt = Number(data.estimatedBuyingAmount ?? data.buyingAmount ?? 0);
    if (!Number.isFinite(outAmt) || outAmt <= 0) {
      return {
        venue: "STELLAR_BROKER_AGGREGATOR",
        ok: false,
        destinationAmount: null,
        impliedRate: null,
        routePath: [],
        latencyMs,
        note: "BROKER_EMPTY_QUOTE_FALLBACK_TO_HORIZON",
      };
    }

    return {
      venue: "STELLAR_BROKER_AGGREGATOR",
      ok: true,
      destinationAmount: Number(outAmt.toFixed(6)),
      impliedRate: Number((outAmt / amount).toFixed(6)),
      routePath: Array.isArray(data.path) && data.path.length ? data.path : [src.symbol, dst.symbol],
      latencyMs,
      note: "Aggregated across Soroswap, Aquarius, and Stellar Classic DEX/AMM",
    };
  } catch (err) {
    return {
      venue: "STELLAR_BROKER_AGGREGATOR",
      ok: false,
      destinationAmount: null,
      impliedRate: null,
      routePath: [],
      latencyMs: Date.now() - startedAt,
      note: `${err instanceof Error ? err.message : "BROKER_UNREACHABLE"}_FALLBACK_TO_HORIZON`,
    };
  }
}

/**
 * Multi-source low-BPS swap router querying Stellar Broker (Soroswap + Aquarius + Classic AMM)
 * in parallel with Horizon SDEX strict-send, selecting the highest output with slippage protection.
 */
export async function quoteBestStellarRoute(
  params: SmartSwapQuoteParams
): Promise<SmartSwapQuoteResult> {
  const src = STELLAR_MAINNET_ALLOWLIST[params.from];
  const dst = STELLAR_MAINNET_ALLOWLIST[params.to];
  if (!src || !dst || params.from === params.to) {
    throw new Error("Invalid or identical source/destination asset");
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error("amount must be a positive number");
  }

  const maxSlippageBps = Math.min(Math.max(params.maxSlippageBps ?? 30, 5), 300);
  const clientQuoteBps = params.clientQuoteBps ?? 35;
  const horizonUrl =
    params.horizonUrl || process.env.STELLAR_HORIZON_URL || "https://horizon.stellar.org";
  const brokerUrl =
    params.stellarBrokerUrl || process.env.STELLAR_BROKER_API_URL || "https://api.stellar.broker/v1";

  // Query benchmark small ticket (1,000) + full ticket across both Stellar Broker and Horizon
  const [benchHorizon, fullHorizon, fullBroker] = await Promise.all([
    queryHorizonStrictSend(horizonUrl, src, dst, Math.min(1000, params.amount)),
    queryHorizonStrictSend(horizonUrl, src, dst, params.amount),
    queryStellarBrokerEstimate(brokerUrl, src, dst, params.amount),
  ]);

  const candidates = [fullBroker, fullHorizon].filter(
    (q): q is LiquidityVenueQuote & { destinationAmount: number; impliedRate: number } =>
      q.ok && q.destinationAmount !== null && q.impliedRate !== null
  );

  if (!candidates.length) {
    throw new Error(`No valid Stellar liquidity quote (Broker: ${fullBroker.note || "err"} | Horizon: ${fullHorizon.note || "err"})`);
  }

  candidates.sort((a, b) => b.destinationAmount - a.destinationAmount);
  const winner = candidates[0];

  const benchmarkRate = benchHorizon.ok && benchHorizon.impliedRate
    ? benchHorizon.impliedRate
    : winner.impliedRate;
  const priceImpactBps =
    benchmarkRate > 0
      ? Number(
          Math.max(0, ((benchmarkRate - winner.impliedRate) / benchmarkRate) * 10000).toFixed(2)
        )
      : 0;

  const minReceiveGuaranteed = Number(
    (winner.destinationAmount * (1 - maxSlippageBps / 10000)).toFixed(6)
  );
  const estimatedNetMarginBps = Number(
    Math.max(0, clientQuoteBps - priceImpactBps).toFixed(2)
  );

  const wormMemoHash = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        corridor: `${params.from}/${params.to}`,
        sourceAmount: params.amount,
        selectedVenue: winner.venue,
        bestDestinationAmount: winner.destinationAmount,
      })
    )
    .digest("hex");

  return {
    protocol: "STELLAR_BROKER_MULTI_SOURCE_ROUTER",
    nonCustodial: true,
    corridor: `${params.from}/${params.to}`,
    sourceAmount: params.amount,
    selectedVenue: winner.venue,
    bestDestinationAmount: winner.destinationAmount,
    bestImpliedRate: winner.impliedRate,
    benchmarkRate,
    priceImpactBps,
    maxSlippageBps,
    slippageGuardPassed: priceImpactBps <= maxSlippageBps,
    minReceiveGuaranteed,
    routePath: winner.routePath,
    marginEconomics: {
      clientQuoteBps,
      estimatedFxImpactBps: priceImpactBps,
      estimatedNetMarginBps,
    },
    venuesCompared: [fullBroker, fullHorizon],
    compliance: {
      assetIssuerPinned: true,
      sourceIssuer: src.issuer,
      destinationIssuer: dst.issuer,
      wormMemoHash,
    },
  };
}
