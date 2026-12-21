import crypto from "crypto";
import { getSessionSecret } from "../env";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function randomId(prefix: string, bytes = 8): string {
  return `${prefix}_${crypto.randomBytes(bytes).toString("hex")}`;
}

export function signSessionValue(
  tokenId: string,
  uid: string,
  expiresAtMs?: number
): string {
  const payload = Buffer.from(
    JSON.stringify({
      tokenId,
      uid,
      exp: expiresAtMs ?? Date.now() + 7 * 24 * 60 * 60 * 1000,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionValue(
  rawCookie: string | undefined
): { tokenId: string; uid: string; exp?: number } | null {
  if (!rawCookie) return null;
  const idx = rawCookie.indexOf(".");
  if (idx <= 0) return null;
  const payload = rawCookie.slice(0, idx);
  const providedSig = rawCookie.slice(idx + 1);
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { tokenId?: unknown; uid?: unknown; exp?: unknown };
    if (
      typeof parsed.tokenId === "string" &&
      typeof parsed.uid === "string" &&
      parsed.tokenId.length > 0 &&
      parsed.uid.length > 0
    ) {
      const exp =
        typeof parsed.exp === "number" && Number.isFinite(parsed.exp)
          ? parsed.exp
          : undefined;
      return { tokenId: parsed.tokenId, uid: parsed.uid, exp };
    }
  } catch {
    return null;
  }
  return null;
}

export function safeInternalRedirect(target: string | null | undefined): string | null {
  if (!target) return null;
  if (!target.startsWith("/") || target.startsWith("//") || target.includes("\\")) {
    return null;
  }
  return target;
}
