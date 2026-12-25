import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isGitHubOAuthConfigured, OAUTH_STATE_COOKIE } from "@/lib/auth";
import { resolveSafeOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const origin = resolveSafeOrigin(req);

  if (!isGitHubOAuthConfigured()) {
    return NextResponse.redirect(new URL("/?auth=oauth_unconfigured", origin));
  }

  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = `${origin}/api/auth/github/callback`;

  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!.trim(),
    redirect_uri: redirectUri,
    scope: "read:user",
    state,
  });

  const res = NextResponse.redirect(
    `https://github.com/login/oauth/authorize?${params.toString()}`
  );

  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 60 * 10,
  });

  return res;
}
