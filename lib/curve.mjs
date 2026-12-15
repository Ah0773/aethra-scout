import { createHash } from 'node:crypto';

export const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
export const SWAP = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
export const SOL = 'So11111111111111111111111111111111111111112';
const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function decode58(value) {
  if (typeof value !== 'string' || !value.length || value.length > 2048) return null;
  let n = 0n;
  for (const ch of value) {
    const i = alphabet.indexOf(ch);
    if (i < 0) return null;
    n = 58n * n + BigInt(i);
  }
  const hex = n ? n.toString(16) : '';
  return Buffer.concat([Buffer.alloc(value.match(/^1*/)[0].length),
    Buffer.from(hex.length % 2 ? '0' + hex : hex, 'hex')]);
}
export const isCurve = p => !!p.mint && p.quoteMint === SOL && /^pump[ ._-]?fun$/i.test(p.dex);
const ownerBytes = decode58(PUMP);
const discriminator = Buffer.from([23,183,248,55,96,216,172,96]);

// Check the mint seed against the actual program-owned account. No signing or wallet dependency.
export function matchesCurve(pool, mint) {
  const address = decode58(pool), token = decode58(mint);
  if (address?.length !== 32 || token?.length !== 32) return false;
  const prefix = createHash('sha256').update('bonding-curve').update(token);
  for (let bump = 255; bump >= 0; bump--) {
    if (prefix.copy().update(Buffer.from([bump])).update(ownerBytes)
      .update('ProgramDerivedAddress').digest().equals(address)) return true;
  }
  return false;
}

export function readCurve(pool, account) {
  if (!isCurve(pool) || account?.owner !== PUMP || account.executable !== false ||
      !Array.isArray(account.data) || account.data[1] !== 'base64' ||
      typeof account.data[0] !== 'string' || account.data[0].length > 4096 ||
      !matchesCurve(pool.id, pool.mint)) return null;
  const bytes = Buffer.from(account.data[0], 'base64');
  if (bytes.length < 49 || !bytes.subarray(0,8).equals(discriminator) || bytes[48] > 1) return null;
  // Extended layouts can name a non-SOL quote. Older SOL curves use the default key.
  if (bytes.length >= 115) {
    const quote = bytes.subarray(83,115);
    if (!quote.equals(Buffer.alloc(32)) && !quote.equals(decode58(SOL))) return null;
  }
  const quote = bytes.readBigUInt64LE(32), base = bytes.readBigUInt64LE(24);
  if (base > bytes.readBigUInt64LE(40) || !Number.isSafeInteger(account.lamports) ||
      BigInt(account.lamports) < quote) return null;
  return {baseRaw:String(base), quoteLamports:String(quote),
    accountLamports:String(account.lamports), complete:bytes[48] === 1};
}
