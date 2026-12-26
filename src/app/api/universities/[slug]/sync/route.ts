import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getUniversityDetail } from "@/lib/universities";
import { syncSingleUniversity } from "@/lib/university-sync";
import { invalidateCache } from "@/lib/cache";
import { checkRateLimit } from "@/lib/security";

export const maxDuration = 60;

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const detail = await getUniversityDetail(slug);
  if (!detail) {
    return NextResponse.json({ error: "University not found" }, { status: 404 });
  }

  const session = await getSession();
  const token = session?.token;
  if (!token) {
    return NextResponse.json(
      { error: "Sign in with GitHub first to sync live campus repositories." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(
    `uni-sync:${slug}:${session.login.toLowerCase()}`,
    1,
    60_000
  );
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${rl.retryAfterSec}s before syncing ${detail.university.shortName} again.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const { synced } = await syncSingleUniversity(
      {
        slug,
        shortName: detail.university.shortName,
        githubOrgs: detail.university.githubOrgs,
      },
      token,
      session.login
    );

    invalidateCache();

    return NextResponse.json({
      ok: true,
      synced,
      university: detail.university.shortName,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to sync campus repos";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
