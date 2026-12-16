export type StellarNetworkMode = "PUBLIC" | "TESTNET";

export interface WalletProviderSpec {
  id: "freighter" | "xbull" | "albedo" | "lobstr";
  name: string;
  recommendedForB2B: boolean;
  supportsSoroban: boolean;
}

export interface HuizhiWalletKitPolicy {
  protocol: "STELLAR_WALLETS_KIT";
  network: StellarNetworkMode;
  networkPassphrase: string;
  horizonUrl: string;
  sorobanRpcUrl: string;
  defaultWalletId: WalletProviderSpec["id"];
  supportedWallets: WalletProviderSpec[];
  securityBoundaries: {
    custodyMode: "NON_CUSTODIAL_CLIENT_SIDE_SIGNING";
    secretKeyHandling: "STRICTLY_FORBIDDEN";
    feeBumpSponsorshipEnabled: true;
    allowedOperations: string[];
  };
}

export interface UnsignedSigningSessionMeta {
  sessionId: string;
  networkPassphrase: string;
  walletId: WalletProviderSpec["id"];
  operationType: "PATH_PAYMENT" | "ESCROW_FUND" | "ESCROW_RELEASE" | "SDP_APPROVE";
  memoHash: string;
  expiresAt: string;
}

const NETWORK_CONFIG: Record<
  StellarNetworkMode,
  { passphrase: string; horizonUrl: string; sorobanRpcUrl: string }
> = {
  PUBLIC: {
    passphrase: "Public Global Stellar Network ; September 2015",
    horizonUrl: "https://horizon.stellar.org",
    sorobanRpcUrl: "https://soroban-mainnet.stellar.org",
  },
  TESTNET: {
    passphrase: "Test SDF Network ; September 2015",
    horizonUrl: "https://horizon-testnet.stellar.org",
    sorobanRpcUrl: "https://soroban-testnet.stellar.org",
  },
};

/**
 * Generates the standardized @creit.tech/stellar-wallets-kit policy used by
 * HuizhiPay merchant portals (app.huizhipay.org) for zero-custody transaction signing.
 */
export function createHuizhiWalletKitPolicy(
  network: StellarNetworkMode = "PUBLIC"
): HuizhiWalletKitPolicy {
  const cfg = NETWORK_CONFIG[network];
  return {
    protocol: "STELLAR_WALLETS_KIT",
    network,
    networkPassphrase: cfg.passphrase,
    horizonUrl: cfg.horizonUrl,
    sorobanRpcUrl: cfg.sorobanRpcUrl,
    defaultWalletId: "freighter",
    supportedWallets: [
      {
        id: "freighter",
        name: "Freighter (SDF Official)",
        recommendedForB2B: true,
        supportsSoroban: true,
      },
      {
        id: "xbull",
        name: "xBull Wallet",
        recommendedForB2B: true,
        supportsSoroban: true,
      },
      {
        id: "albedo",
        name: "Albedo Web Signer",
        recommendedForB2B: false,
        supportsSoroban: false,
      },
      {
        id: "lobstr",
        name: "LOBSTR Vault / Signer",
        recommendedForB2B: true,
        supportsSoroban: false,
      },
    ],
    securityBoundaries: {
      custodyMode: "NON_CUSTODIAL_CLIENT_SIDE_SIGNING",
      secretKeyHandling: "STRICTLY_FORBIDDEN",
      feeBumpSponsorshipEnabled: true,
      allowedOperations: [
        "pathPaymentStrictSend",
        "invokeHostFunction",
        "payment",
        "createClaimableBalance",
      ],
    },
  };
}

/**
 * Builds metadata passed to Stellar Wallets Kit `signTransaction(xdr, opts)`
 * so merchants sign unsigned XDRs locally without exposing private keys to HuizhiPay.
 */
export function buildSigningSessionMeta(
  network: StellarNetworkMode,
  walletId: WalletProviderSpec["id"],
  operationType: UnsignedSigningSessionMeta["operationType"],
  memoHash: string
): UnsignedSigningSessionMeta {
  return {
    sessionId: `SIGN_${Date.now().toString(36).toUpperCase()}`,
    networkPassphrase: NETWORK_CONFIG[network].passphrase,
    walletId,
    operationType,
    memoHash,
    expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  };
}
