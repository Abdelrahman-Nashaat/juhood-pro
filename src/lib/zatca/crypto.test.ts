import { describe, it, expect, beforeAll } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptSecret, decryptSecret } from "./crypto";

describe("zatca/crypto — EGS private-key at-rest encryption", () => {
  beforeAll(() => {
    process.env.ZATCA_ENC_KEY = randomBytes(32).toString("base64");
  });

  it("round-trips a PEM private key exactly", () => {
    const pem = "-----BEGIN EC PRIVATE KEY-----\nMHQCAQEE...\n-----END EC PRIVATE KEY-----\n";
    expect(decryptSecret(encryptSecret(pem))).toBe(pem);
  });

  it("produces a fresh IV each call (ciphertext differs for the same input)", () => {
    const a = encryptSecret("same-secret");
    const b = encryptSecret("same-secret");
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe("same-secret");
    expect(decryptSecret(b)).toBe("same-secret");
  });

  it("rejects tampered ciphertext (GCM auth tag)", () => {
    const enc = encryptSecret("tamper-me");
    const buf = Buffer.from(enc, "base64");
    buf[buf.length - 1] ^= 0xff; // flip a ciphertext bit
    expect(() => decryptSecret(buf.toString("base64"))).toThrow();
  });

  it("fails closed when the key is missing", () => {
    const saved = process.env.ZATCA_ENC_KEY;
    delete process.env.ZATCA_ENC_KEY;
    expect(() => encryptSecret("x")).toThrow(/ZATCA_ENC_KEY/);
    process.env.ZATCA_ENC_KEY = saved;
  });
});
