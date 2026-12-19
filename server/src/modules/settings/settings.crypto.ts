import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const key = (): Buffer => {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Missing session secret");
  return Buffer.from(hkdfSync("sha256", secret, "olive-billing-p03", "smtp-credential-v1", 32));
};

/** AES-256-GCM at rest for the SMTP credential. Never log or return the plaintext. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString("base64")).join(":");
}

export function decryptSecret(encoded: string): string {
  const [iv, tag, ciphertext] = encoded.split(":");
  if (!iv || !tag || !ciphertext) throw new Error("Invalid encrypted SMTP credential");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}
