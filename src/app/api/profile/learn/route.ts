import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { buildAndSaveUserInterestProfile } from "@/lib/personalization";
import { checkRateLimit } from "@/lib/security";

export const maxDuration = 30;

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `profile-learn:${session.login.toLowerCase()}`,
    2,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Please wait ${rl.retryAfterSec}s before refreshing your taste profile.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const profile = await buildAndSaveUserInterestProfile(
      session.login,
      session.token
    );
    return NextResponse.json({ ok: true, profile });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to learn user profile";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
