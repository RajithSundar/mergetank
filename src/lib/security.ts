import crypto from "node:crypto";
import type { NextRequest } from "next/server";

/**
 * Strict GitHub `owner/repo` identifier pattern (blocks path traversal,
 * query strings, fragments, and whitespace).
 */
export const REPO_FULL_NAME_REGEX =
  /^[A-Za-z0-9](?:[A-Za-z0-9_.-]{0,98}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}$/;

export function isValidRepoFullName(value: string): boolean {
  if (!REPO_FULL_NAME_REGEX.test(value)) return false;
  if (value.includes("..")) return false;
  return true;
}

/**
 * Constant-time string comparison to prevent timing side-channels on OAuth state.
 */
export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const SAFE_HOST_REGEX = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

/**
 * Resolves the canonical request origin safely for OAuth redirects.
 * Prefers explicit `NEXT_PUBLIC_APP_URL` when configured, otherwise validates
 * the forwarded/host header against a strict hostname regex.
 */
export function resolveSafeOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through to request headers
    }
  }

  const rawProto = (
    req.headers.get("x-forwarded-proto") ??
    req.nextUrl.protocol.replace(":", "")
  )
    .split(",")[0]
    .trim();
  const proto = rawProto === "https" ? "https" : "http";

  const rawHost = (
    req.headers.get("x-forwarded-host") ??
    req.headers.get("host") ??
    ""
  )
    .split(",")[0]
    .trim();

  if (rawHost && SAFE_HOST_REGEX.test(rawHost)) {
    return `${proto}://${rawHost}`;
  }

  return req.nextUrl.origin;
}

/**
 * Lightweight sliding-window in-memory rate limiter for API routes.
 */
const buckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = buckets.get(key) ?? [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  buckets.set(key, recent);

  // Prevent unbounded memory growth on long-lived instances
  if (buckets.size > 2000) {
    for (const [k, list] of buckets.entries()) {
      if (list.length === 0 || list[list.length - 1] <= cutoff) {
        buckets.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
