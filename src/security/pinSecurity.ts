// Salted SHA-256 PIN hashing & constant-time verification — ported from Android PinSecurity.kt
import * as Crypto from 'expo-crypto';

const SALT_BYTES = 16;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPin(pin: string): Promise<string> {
  const saltBytes = await Crypto.getRandomBytesAsync(SALT_BYTES);
  const saltHex = bytesToHex(saltBytes);
  const digestHex = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${saltHex}:${pin}`
  );
  return `${saltHex}:${digestHex}`;
}

export async function verifyPin(pin: string, storedSaltAndHash: string): Promise<boolean> {
  if (!storedSaltAndHash) return true;
  const parts = storedSaltAndHash.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, expectedHex] = parts;
  const actualHex = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${saltHex}:${pin}`
  );
  return timingSafeEqual(expectedHex, actualHex);
}
