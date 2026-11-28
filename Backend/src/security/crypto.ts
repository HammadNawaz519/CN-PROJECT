import crypto from "crypto";

/**
 * AES-256-GCM Authenticated Encryption Service
 * Complies with ITU Computer Networks Lab Part 1 Security Requirements.
 *
 * Provides Confidentiality + Authenticity (Integrity).
 * Algorithm: AES-256 in Galois/Counter Mode (GCM).
 * Key Size: 256 bits (32 bytes).
 * IV (Initialization Vector / Nonce): 96 bits (12 bytes) uniquely generated per operation.
 * Auth Tag: 128 bits (16 bytes) verified automatically on decryption.
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits recommended for GCM
const TAG_LENGTH = 16; // 128 bits standard auth tag

function getEncryptionKey(): Buffer {
  const keyEnv = process.env.ENCRYPTION_KEY?.trim();
  if (!keyEnv) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("FATAL: ENCRYPTION_KEY environment variable is missing in production.");
    }
    // Safe deterministic development fallback for local testing
    return crypto.scryptSync("shopy-dev-encryption-passphrase", "shopy-salt-cn-lab", 32);
  }

  // If 64-char hex string, convert to 32 bytes
  if (keyEnv.length === 64 && /^[0-9a-fA-F]+$/.test(keyEnv)) {
    return Buffer.from(keyEnv, "hex");
  }

  // Otherwise derive a 32-byte key using SHA-256
  return crypto.createHash("sha256").update(keyEnv).digest();
}

export interface EncryptedData {
  ciphertext: string; // Hex or combined string
  iv: string;         // Hex
  tag: string;        // Hex
  combined: string;   // iv:tag:ciphertext (standard serialization format)
}

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * Generates a unique 12-byte nonce for every invocation.
 */
export function encryptField(plaintext: string): EncryptedData {
  if (!plaintext) {
    return { ciphertext: "", iv: "", tag: "", combined: "" };
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");

  const tag = cipher.getAuthTag().toString("hex");
  const ivHex = iv.toString("hex");

  const combined = `${ivHex}:${tag}:${encrypted}`;

  return {
    ciphertext: encrypted,
    iv: ivHex,
    tag,
    combined,
  };
}

/**
 * Decrypts an AES-256-GCM encrypted string.
 * Supports combined serialization "iv:tag:ciphertext".
 * Throws an error if ciphertext or authentication tag has been tampered with.
 */
export function decryptField(combinedOrCiphertext: string, ivHex?: string, tagHex?: string): string {
  if (!combinedOrCiphertext) return "";

  let ivStr = ivHex;
  let tagStr = tagHex;
  let cipherTextStr = combinedOrCiphertext;

  // If combined format "iv:tag:ciphertext"
  if (combinedOrCiphertext.includes(":") && !ivHex && !tagHex) {
    const parts = combinedOrCiphertext.split(":");
    if (parts.length === 3) {
      ivStr = parts[0];
      tagStr = parts[1];
      cipherTextStr = parts[2];
    }
  }

  if (!ivStr || !tagStr || !cipherTextStr) {
    throw new Error("Invalid encrypted field format. Expected 'iv:tag:ciphertext'.");
  }

  const key = getEncryptionKey();
  const iv = Buffer.from(ivStr, "hex");
  const tag = Buffer.from(tagStr, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(cipherTextStr, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}
