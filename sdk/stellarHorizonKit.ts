```typescript
const HORIZON_URL = process.env.STELLAR_HORIZON_URL || "https://horizon.stellar.org";

export const STELLAR_ASSETS = {
  XLM: { type: "native", code: "XLM", issuer: null },
  USDC: {
    type: "credit_alphanum4",
    code: "USDC",
    issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  },
  EURC: {
    type: "credit_alphanum4",
    code: "EURC",
    issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
  },
} as const;

export type AssetSymbol = keyof typeof STELLAR_ASSETS;

function formatAssetParam(symbol: AssetSymbol): string {
  const a = STELLAR_ASSETS[symbol];
  return a.type === "native" ? "native" : `${a.code}:${a.issuer}`;
}

export async function quoteStrictSend(
  fromSymbol: AssetSymbol = "EURC",
  toSymbol: AssetSymbol = "USDC",
  sourceAmount = 10000,
  maxSlippageBps = 50
) {
  const src = STELLAR_ASSETS[fromSymbol];
  const params = new URLSearchParams({
    source_asset_type: src.type,
    source_amount: String(sourceAmount),
    destination_assets: formatAssetParam(toSymbol),
  });
  if (src.type !== "native") {
    params.set("source_asset_code", src.code);
    params.set("source_asset_issuer", src.issuer);
  }

  const startedAt = Date.now();
  const resp = await fetch(`${HORIZON_URL}/paths/strict-send?${params.toString()}`, {
    headers: { Accept: "application/json" },
  });
  if (!resp.ok) throw new Error(`Horizon HTTP ${resp.status}`);

  const body = (await resp.json()) as any;
  const records: any[] = body?._embedded?.records || [];
  if (!records.length) throw new Error("No Stellar liquidity path found");

  records.sort((a, b) => Number(b.destination_amount || 0) - Number(a.destination_amount || 0));
  const best = records[0];
  const destAmt = Number(best.destination_amount || 0);
  const hops = (best.path || []).map((p: any) => (p.asset_type === "native" ? "XLM" : p.asset_code));

  return {
    network: "STELLAR_MAINNET",
    corridor: `${fromSymbol}/${toSymbol}`,
    sourceAmount,
    destinationAmount: Number(destAmt.toFixed(4)),
    impliedRate: Number((destAmt / sourceAmount).toFixed(6)),
    minReceiveWithSlippage: Number((destAmt * (1 - maxSlippageBps / 10000)).toFixed(4)),
    routePath: [fromSymbol, ...hops, toSymbol],
    latencyMs: Date.now() - startedAt,
  };
}

export async function discoverSep24Anchor(domain = "testanchor.stellar.org") {
  const cleanDomain = domain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  const tomlUrl = `https://${cleanDomain}/.well-known/stellar.toml`;
  const tomlResp = await fetch(tomlUrl, { headers: { Accept: "text/plain" } });
  if (!tomlResp.ok) throw new Error(`TOML HTTP ${tomlResp.status}`);

  const tomlText = await tomlResp.text();
  const cfg: Record<string, string> = {};
  for (const line of tomlText.split(/\r?\n/)) {
    const m = line.trim().match(/^([A-Z0-9_]+)\s*=\s*["']([^"']*)["']/);
    if (m) cfg[m[1]] = m[2].trim();
  }

  const transferServer = (cfg.TRANSFER_SERVER_SEP0024 || cfg.TRANSFER_SERVER || "").replace(/\/$/, "");
  let sep24Info: any = null;
  if (transferServer) {
    const infoResp = await fetch(`${transferServer}/info`, { headers: { Accept: "application/json" } });
    if (infoResp.ok) sep24Info = await infoResp.json();
  }

  return {
    domain: cleanDomain,
    networkPassphrase: cfg.NETWORK_PASSPHRASE || null,
    webAuthEndpoint: cfg.WEB_AUTH_ENDPOINT || null,
    transferServerSep24: transferServer || null,
    depositAssets: Object.keys(sep24Info?.deposit || {}),
    withdrawAssets: Object.keys(sep24Info?.withdraw || {}),
  };
}

if (require.main === module) {
  (async () => {
    const quote = await quoteStrictSend("EURC", "USDC", 10000);
    const anchor = await discoverSep24Anchor("testanchor.stellar.org");
    console.log(JSON.stringify({ quote, anchor }, null, 2));
  })().catch((err) => {
    console.error("Stellar SDK demo failed:", err?.message || err);
    process.exit(1);
  });
}
