import { after, NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isValidRepoFullName } from "@/lib/security";
import {
  listBookmarkedRepoIds,
  listBookmarkedRepos,
  toggleBookmark,
} from "@/lib/bookmarks";
import { buildAndSaveUserInterestProfile } from "@/lib/personalization";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ids: [], items: [] }, { status: 200 });
  }

  const mode = req.nextUrl.searchParams.get("mode");
  if (mode === "ids") {
    const ids = await listBookmarkedRepoIds(session.login);
    return NextResponse.json({ ids });
  }

  const items = await listBookmarkedRepos(session.login);
  return NextResponse.json({
    ids: items.map((r) => r.id),
    items,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in with GitHub to bookmark repositories." },
      { status: 401 }
    );
  }

  let repoId = "";
  try {
    const body = (await req.json()) as { repoId?: string };
    repoId = (body.repoId ?? "").trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!isValidRepoFullName(repoId)) {
    return NextResponse.json(
      { error: "Valid repoId (owner/name) is required." },
      { status: 400 }
    );
  }

  try {
    const result = await toggleBookmark(session.login, repoId);
    // Incrementally re-learn the user's taste profile after responding (safe on Vercel serverless)
    if (result.saved) {
      after(async () => {
        await buildAndSaveUserInterestProfile(
          session.login,
          session.token
        ).catch(() => {});
      });
    }
    return NextResponse.json({
      ok: true,
      repoId,
      saved: result.saved,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to update bookmark";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
