import { beforeEach, describe, expect, it } from "vitest";
import type { NextRequest } from "next/server";
import {
  checkRateLimit,
  isValidRepoFullName,
  resetRateLimitsForTests,
  resolveSafeOrigin,
  safeCompare,
} from "../security";

function mockRequest(headersMap: Record<string, string>, origin = "https://mergetank.vercel.app"): NextRequest {
  const headers = new Headers(headersMap);
  return {
    headers,
    nextUrl: new URL(origin),
  } as unknown as NextRequest;
}

describe("security helpers", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  it("validates GitHub owner/repo identifiers and blocks traversal", () => {
    expect(isValidRepoFullName("RajithSundar/mergetank")).toBe(true);
    expect(isValidRepoFullName("astral-sh/ruff")).toBe(true);
    expect(isValidRepoFullName("foo/bar.js")).toBe(true);

    expect(isValidRepoFullName("../etc/passwd")).toBe(false);
    expect(isValidRepoFullName("owner/repo/extra")).toBe(false);
    expect(isValidRepoFullName("owner/repo?foo=bar")).toBe(false);
    expect(isValidRepoFullName("owner/repo#frag")).toBe(false);
    expect(isValidRepoFullName("owner/..")).toBe(false);
    expect(isValidRepoFullName("")).toBe(false);
  });

  it("compares OAuth state strings in constant time", () => {
    expect(safeCompare("abc123", "abc123")).toBe(true);
    expect(safeCompare("abc123", "abc124")).toBe(false);
    expect(safeCompare("short", "much-longer")).toBe(false);
  });

  it("resolves safe OAuth origins and rejects malformed forwarded hosts", () => {
    expect(
      resolveSafeOrigin(
        mockRequest({
          "x-forwarded-proto": "https, http",
          "x-forwarded-host": "mergetank.vercel.app, proxy.internal",
        })
      )
    ).toBe("https://mergetank.vercel.app");

    expect(
      resolveSafeOrigin(
        mockRequest({
          "x-forwarded-proto": "https",
          "x-forwarded-host": "evil.com/path?x=1",
        })
      )
    ).toBe("https://mergetank.vercel.app");
  });

  it("enforces sliding-window rate limits per key", () => {
    expect(checkRateLimit("sync:alice", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("sync:alice", 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit("sync:alice", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // Different user has separate bucket
    expect(checkRateLimit("sync:bob", 2, 60_000).allowed).toBe(true);
  });
});
