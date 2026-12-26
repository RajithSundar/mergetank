import { eq, sql, asc } from "drizzle-orm";
import { getDb, ensureSchema } from "@/db";
import { universities, repoUniversities } from "@/db/schema";
import { enrichRepoBatch } from "@/lib/github";
import { ensureUniversitiesSeeded } from "@/lib/universities";

export interface UniversitySyncSummary {
  universitiesScanned: number;
  reposSynced: number;
  rateLimitRemaining: number | null;
}

export interface UniversitySearchTarget {
  slug: string;
  shortName: string;
  githubOrgs: string[];
}

export interface DiscoveredUniversityRepo {
  owner: string;
  name: string;
  fullName: string;
  universitySlug: string;
}

/**
 * Shared GitHub GraphQL discovery for a single university's orgs + shortName.
 * Uses a 10s request timeout per query so a stalled GitHub response never hangs
 * a serverless sync.
 */
export async function discoverUniversityRepos(
  uni: UniversitySearchTarget,
  token: string,
  options?: {
    maxRepos?: number;
    excludeRepoIds?: Set<string>;
    excludeLinkKeys?: Set<string>;
  }
): Promise<DiscoveredUniversityRepo[]> {
  const maxRepos = options?.maxRepos ?? 20;
  const excludeRepoIds = options?.excludeRepoIds ?? new Set<string>();
  const excludeLinkKeys = options?.excludeLinkKeys ?? new Set<string>();

  const orgClauses = uni.githubOrgs.map((org) => `org:${org}`).join(" ");
  const searchQueries: string[] = [];
  if (orgClauses) {
    searchQueries.push(
      `${orgClauses} is:public archived:false sort:updated-desc`
    );
  }
  searchQueries.push(
    `"${uni.shortName}" is:public archived:false stars:>5 sort:updated-desc`
  );

  const found: DiscoveredUniversityRepo[] = [];

  for (const searchQuery of searchQueries) {
    if (found.length >= maxRepos) break;

    const gql = `query {
      search(query: ${JSON.stringify(searchQuery)}, type: REPOSITORY, first: ${Math.min(20, maxRepos)}) {
        nodes {
          ... on Repository {
            nameWithOwner
            isFork
          }
        }
      }
    }`;

    try {
      const res = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "MergeTank/0.1",
        },
        body: JSON.stringify({ query: gql }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: {
          search?: {
            nodes?: Array<{ nameWithOwner?: string; isFork?: boolean }>;
          };
        };
      };

      for (const n of json.data?.search?.nodes ?? []) {
        if (!n.nameWithOwner || n.isFork) continue;
        const lower = n.nameWithOwner.toLowerCase();
        if (excludeLinkKeys.has(`${uni.slug}::${lower}`)) continue;
        if (excludeRepoIds.has(lower)) continue;

        const [owner, name] = n.nameWithOwner.split("/");
        if (!owner || !name) continue;

        excludeRepoIds.add(lower);
        found.push({
          owner,
          name,
          fullName: n.nameWithOwner,
          universitySlug: uni.slug,
        });
        if (found.length >= maxRepos) break;
      }
    } catch {
      continue;
    }
  }

  return found;
}

/**
 * Discovers, enriches, and links up to `maxRepos` active repositories for a single university hub.
 */
export async function syncSingleUniversity(
  uni: UniversitySearchTarget,
  token: string,
  submittedBy = "campus-sync",
  maxRepos = 20
): Promise<{ synced: number; rateLimitRemaining: number | null }> {
  await ensureSchema();
  const db = getDb();

  const targets = await discoverUniversityRepos(uni, token, { maxRepos });
  let synced = 0;
  let rateLimitRemaining: number | null = null;

  for (let i = 0; i < targets.length; i += 10) {
    const batch = targets.slice(i, i + 10);
    const { results, rateLimitRemaining: rem } = await enrichRepoBatch(
      batch.map(({ owner, name }) => ({ owner, name })),
      token
    );
    rateLimitRemaining = rem;

    const now = Date.now();
    for (const r of results) {
      await db
        .insert(repoUniversities)
        .values({
          repoId: r.fullName.toLowerCase(),
          universitySlug: uni.slug,
          submittedBy,
          createdAt: now,
        })
        .onConflictDoNothing();
      synced += 1;
    }

    if (rem !== null && rem < 100) break;
  }

  return { synced, rateLimitRemaining };
}

/**
 * Discovers and enriches active public repositories from known university GitHub
 * organizations in `universities.github_orgs`, prioritizing universities that
 * currently have the fewest (especially 0) synced repositories.
 */
export async function syncUniversityOrgsBatch(
  token: string,
  options?: {
    maxUniversities?: number;
    maxReposTotal?: number;
    maxReposPerUni?: number;
  }
): Promise<UniversitySyncSummary> {
  await ensureUniversitiesSeeded();
  const db = getDb();

  const maxUniversities = options?.maxUniversities ?? 8;
  const maxReposTotal = options?.maxReposTotal ?? 20;
  const maxReposPerUni = options?.maxReposPerUni ?? 4;

  const uniRows = await db
    .select({
      slug: universities.slug,
      shortName: universities.shortName,
      githubOrgs: universities.githubOrgs,
      repoCount: sql<number>`count(${repoUniversities.repoId})`,
    })
    .from(universities)
    .leftJoin(
      repoUniversities,
      eq(universities.slug, repoUniversities.universitySlug)
    )
    .groupBy(universities.slug)
    .orderBy(
      asc(sql`count(${repoUniversities.repoId})`),
      asc(universities.rankingPosition)
    )
    .limit(maxUniversities);

  const existingLinks = await db
    .select({
      repoId: repoUniversities.repoId,
      universitySlug: repoUniversities.universitySlug,
    })
    .from(repoUniversities);

  const existingLinkKeys = new Set(
    existingLinks.map((l) => `${l.universitySlug}::${l.repoId.toLowerCase()}`)
  );

  const discovered: DiscoveredUniversityRepo[] = [];
  const seenRepos = new Set<string>();

  for (const uni of uniRows) {
    if (discovered.length >= maxReposTotal) break;

    let orgs: string[] = [];
    try {
      orgs = JSON.parse(uni.githubOrgs) as string[];
    } catch {
      orgs = [];
    }
    if (orgs.length === 0) continue;

    const remaining = Math.min(maxReposPerUni, maxReposTotal - discovered.length);
    const items = await discoverUniversityRepos(
      { slug: uni.slug, shortName: uni.shortName, githubOrgs: orgs },
      token,
      {
        maxRepos: remaining,
        excludeRepoIds: seenRepos,
        excludeLinkKeys: existingLinkKeys,
      }
    );
    discovered.push(...items);
  }

  let reposSynced = 0;
  let rateLimitRemaining: number | null = null;

  for (let i = 0; i < discovered.length; i += 10) {
    const batch = discovered.slice(i, i + 10);
    const { results, rateLimitRemaining: rem } = await enrichRepoBatch(
      batch.map(({ owner, name }) => ({ owner, name })),
      token
    );
    rateLimitRemaining = rem;

    const slugByRepo = new Map(
      batch.map((b) => [b.fullName.toLowerCase(), b.universitySlug])
    );

    const now = Date.now();
    for (const r of results) {
      const uniSlug = slugByRepo.get(r.fullName.toLowerCase());
      if (!uniSlug) continue;
      await db
        .insert(repoUniversities)
        .values({
          repoId: r.fullName.toLowerCase(),
          universitySlug: uniSlug,
          submittedBy: "campus-auto-sync",
          createdAt: now,
        })
        .onConflictDoNothing();
      reposSynced += 1;
    }

    if (rem !== null && rem < 100) break;
  }

  return {
    universitiesScanned: uniRows.length,
    reposSynced,
    rateLimitRemaining,
  };
}
