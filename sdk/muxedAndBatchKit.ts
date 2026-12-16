import crypto from "crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function crc16Xmodem(buf: Buffer): number {
  let crc = 0x0000;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function b32Encode(buf: Buffer): string {
  let bits = 0, val = 0, out = "";
  for (const b of buf) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}

function b32Decode(str: string): Buffer {
  const clean = str.trim().toUpperCase().replace(/=+$/, "");
  let bits = 0, val = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error("Invalid Base32 character");
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((val >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** SEP-23: Derive a zero-reserve Muxed Account (M...) from a base G... account and 64-bit order/merchant ID */
export function deriveMuxedAccount(baseGAccount: string, numericId: string | bigint): string {
  const raw = b32Decode(baseGAccount);
  const body = raw.subarray(0, raw.length - 2);
  if (body[0] !== 48 || body.length !== 33) throw new Error("Invalid Stellar G... public key");
  const idBuf = Buffer.alloc(8);
  idBuf.writeBigUInt64BE(BigInt(numericId));
  const muxBody = Buffer.concat([Buffer.from([96]), body.subarray(1), idBuf]);
  const crc = crc16Xmodem(muxBody);
  return b32Encode(Buffer.concat([muxBody, Buffer.from([crc & 0xff, (crc >> 8) & 0xff])]));
}

/** Build a 100-in-1 non-custodial batch payroll & Claimable Balance plan with Fee-Bump estimation */
export function planBatchPayroll(
  asset: "USDC" | "EURC",
  recipients: Array<{ destination: string; amount: number; hasTrustline?: boolean }>,
  timelockDays = 0
) {
  if (recipients.length === 0 || recipients.length > 100) {
    throw new Error("Stellar native batch supports 1 to 100 operations per transaction");
  }
  const ops = recipients.map((r, i) => ({
    index: i,
    opType: r.hasTrustline === false || timelockDays > 0 ? "createClaimableBalance" : "payment",
    destination: r.destination,
    asset,
    amount: r.amount.toFixed(4),
  }));
  const memoHash = crypto.createHash("sha256").update(JSON.stringify({ asset, ops })).digest("hex");
  return {
    nonCustodial: true,
    totalOperations: ops.length,
    feeBumpEstimatedXlm: Number(((ops.length * 100) / 1e7).toFixed(7)),
    wormMemoHash: memoHash,
    ops,
  };
}
