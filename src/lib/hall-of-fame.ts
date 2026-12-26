import { asc, eq } from "drizzle-orm";
import { getDb, ensureSchema } from "@/db";
import { cached, invalidateCache } from "./cache";
import {
  hallOfFame,
  userContributions,
  userProfiles,
  userTrackedRepos,
} from "@/db/schema";

export const HALL_OF_FAME_CAP = 10;

export interface HallOfFameFounder {
  seatNumber: number;
  login: string;
  name: string | null;
  avatarUrl: string;
  repoFullName: string;
  prNumber: number;
  prTitle: string;
  prUrl: string;
  prState: string;
  claimedAt: number;
}

export interface HallOfFameSeat {
  seatNumber: number;
  founder: HallOfFameFounder | null;
}

export interface QualifyingCandidate {
  login: string;
  name: string | null;
  avatarUrl: string;
  repoFullName: string;
  prNumber: number;
  prTitle: string;
  prUrl: string;
  prState: string;
  occurredAt: number;
}

/**
 * Pure helper: given tracked repo clicks and synced PR contributions,
 * picks each user's earliest OPEN or MERGED PR made to a repo they clicked
 * on MergeTank, sorted chronologically (first come, first inducted).
 */
export function selectQualifyingFounders(
  tracked: Array<{ login: string; repoId: string }>,
  contributions: Array<{
    login: string;
    repoFullName: string;
    prNumber: number;
    title: string;
    url: string;
    state: string;
    occurredAt: number;
  }>,
  profilesByLogin: Map<string, { name: string | null; avatarUrl: string }>,
  existingLogins: Set<string>,
  remainingSeats: number
): QualifyingCandidate[] {
  if (remainingSeats <= 0) return [];

  const trackedByUser = new Map<string, Set<string>>();
  for (const t of tracked) {
    const key = t.login.toLowerCase();
    let set = trackedByUser.get(key);
    if (!set) {
      set = new Set<string>();
      trackedByUser.set(key, set);
    }
    set.add(t.repoId.toLowerCase());
  }

  // Find earliest qualifying PR per user
  const earliestByUser = new Map<string, QualifyingCandidate>();
  for (const c of contributions) {
    if (c.state !== "MERGED" && c.state !== "OPEN") continue;
    const loginKey = c.login.toLowerCase();
    if (existingLogins.has(loginKey)) continue;
    const clickedSet = trackedByUser.get(loginKey);
    if (!clickedSet || !clickedSet.has(c.repoFullName.toLowerCase())) continue;

    const prev = earliestByUser.get(loginKey);
    if (!prev || c.occurredAt < prev.occurredAt) {
      const profile = profilesByLogin.get(loginKey);
      earliestByUser.set(loginKey, {
        login: loginKey,
        name: profile?.name ?? loginKey,
        avatarUrl: profile?.avatarUrl ?? "",
        repoFullName: c.repoFullName,
        prNumber: c.prNumber,
        prTitle: c.title,
        prUrl: c.url,
        prState: c.state,
        occurredAt: c.occurredAt,
      });
    }
  }

  return Array.from(earliestByUser.values())
    .sort((a, b) => a.occurredAt - b.occurredAt)
    .slice(0, remainingSeats);
}

/**
 * Checks for any new qualifying founders (clicked a repo on MergeTank + made a PR)
 * and permanently etches them into the next open Hall of Fame seat (1..10).
 * Also refreshes PR state (e.g. OPEN -> MERGED) for already-inducted founders.
 */
export async function syncHallOfFame(): Promise<HallOfFameFounder[]> {
  await ensureSchema();
  const db = getDb();

  const [trackedRows, contribRows, profileRows] = await Promise.all([
    db.select().from(userTrackedRepos),
    db.select().from(userContributions),
    db.select().from(userProfiles),
  ]);

  const contribByKey = new Map(
    contribRows.map((c) => [
      `${c.login.toLowerCase()}:${c.repoFullName.toLowerCase()}#${c.prNumber}`,
      c,
    ])
  );
  const profilesByLogin = new Map(
    profileRows.map((p) => [
      p.login.toLowerCase(),
      { name: p.name, avatarUrl: p.avatarUrl },
    ])
  );

  let changed = false;

  const finalRows = await db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(hallOfFame)
      .orderBy(asc(hallOfFame.seatNumber));

    for (const founder of existingRows) {
      const k = `${founder.login.toLowerCase()}:${founder.repoFullName.toLowerCase()}#${founder.prNumber}`;
      const latestPr = contribByKey.get(k);
      const latestProfile = profilesByLogin.get(founder.login.toLowerCase());
      const nextState = latestPr?.state ?? founder.prState;
      const nextAvatar = latestProfile?.avatarUrl || founder.avatarUrl;
      const nextName = latestProfile?.name ?? founder.name;

      if (
        nextState !== founder.prState ||
        nextAvatar !== founder.avatarUrl ||
        nextName !== founder.name
      ) {
        await tx
          .update(hallOfFame)
          .set({
            prState: nextState,
            avatarUrl: nextAvatar,
            name: nextName,
          })
          .where(eq(hallOfFame.seatNumber, founder.seatNumber));
        changed = true;
      }
    }

    const remainingSeats = HALL_OF_FAME_CAP - existingRows.length;
    if (remainingSeats > 0) {
      const existingLogins = new Set(
        existingRows.map((r) => r.login.toLowerCase())
      );
      const takenSeats = new Set(existingRows.map((r) => r.seatNumber));
      const openSeats: number[] = [];
      for (let s = 1; s <= HALL_OF_FAME_CAP; s++) {
        if (!takenSeats.has(s)) openSeats.push(s);
      }

      const newFounders = selectQualifyingFounders(
        trackedRows,
        contribRows,
        profilesByLogin,
        existingLogins,
        openSeats.length
      );

      for (let i = 0; i < newFounders.length; i++) {
        const candidate = newFounders[i];
        const seatNumber = openSeats[i];
        await tx
          .insert(hallOfFame)
          .values({
            seatNumber,
            login: candidate.login,
            name: candidate.name,
            avatarUrl: candidate.avatarUrl,
            repoFullName: candidate.repoFullName,
            prNumber: candidate.prNumber,
            prTitle: candidate.prTitle,
            prUrl: candidate.prUrl,
            prState: candidate.prState,
            claimedAt: candidate.occurredAt,
          })
          .onConflictDoNothing();
        changed = true;
      }
    }

    return tx.select().from(hallOfFame).orderBy(asc(hallOfFame.seatNumber));
  });

  if (changed) {
    invalidateCache("hall-of-fame:");
  }

  return finalRows;
}

/**
 * Returns all 10 Founding Seats (#1..#10), pairing each seat with its
 * inducted founder or null if still unclaimed. Read-only & cached (60s).
 */
export async function getHallOfFameSeats(): Promise<HallOfFameSeat[]> {
  return cached("hall-of-fame:seats", 60_000, async () => {
    await ensureSchema();
    const db = getDb();
    const founders = await db
      .select()
      .from(hallOfFame)
      .orderBy(asc(hallOfFame.seatNumber));
    const bySeat = new Map(founders.map((f) => [f.seatNumber, f]));
    const seats: HallOfFameSeat[] = [];
    for (let i = 1; i <= HALL_OF_FAME_CAP; i++) {
      seats.push({
        seatNumber: i,
        founder: bySeat.get(i) ?? null,
      });
    }
    return seats;
  });
}
