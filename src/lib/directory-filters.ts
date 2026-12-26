import type { RepoSort } from "./queries";

export interface DirectoryFilterState {
  q: string;
  language: string;
  topic: string;
  maxMergeHours: string;
  mergedWithinDays: string;
  goodFirstIssuesOnly: boolean;
  hideBotHeavy: boolean;
  sort: RepoSort;
  page: number;
}

const VALID_SORTS = new Set<RepoSort>([
  "velocity",
  "recently_merged",
  "merged_30d",
  "external_merged_30d",
  "fastest_merge",
  "external_rate",
  "stars",
]);

export function parseDirectoryFilters(
  params: Pick<URLSearchParams, "get">
): DirectoryFilterState {
  const rawSort = params.get("sort") as RepoSort | null;
  const sort: RepoSort = rawSort && VALID_SORTS.has(rawSort) ? rawSort : "velocity";
  const parsedPage = Number(params.get("page") ?? 1);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;

  return {
    q: params.get("q") ?? "",
    language: params.get("language") ?? "",
    topic: params.get("topic") ?? "",
    maxMergeHours: params.get("maxMergeHours") ?? "",
    mergedWithinDays: params.get("mergedWithinDays") ?? "",
    goodFirstIssuesOnly: params.get("goodFirstIssuesOnly") === "true",
    hideBotHeavy: params.get("hideBotHeavy") !== "false",
    sort,
    page,
  };
}

export function serializeDirectoryFilters(
  state: DirectoryFilterState,
  options?: { includePage?: boolean }
): URLSearchParams {
  const params = new URLSearchParams();
  const trimmedQ = state.q.trim();
  if (trimmedQ) params.set("q", trimmedQ);
  if (state.language) params.set("language", state.language);
  if (state.topic) params.set("topic", state.topic);
  if (state.maxMergeHours) params.set("maxMergeHours", state.maxMergeHours);
  if (state.mergedWithinDays) params.set("mergedWithinDays", state.mergedWithinDays);
  if (state.goodFirstIssuesOnly) params.set("goodFirstIssuesOnly", "true");
  // Always send explicit true/false so both /api/repos and URL round-tripping agree
  params.set("hideBotHeavy", state.hideBotHeavy ? "true" : "false");
  if (state.sort !== "velocity") params.set("sort", state.sort);
  if (options?.includePage !== false && state.page > 1) {
    params.set("page", String(state.page));
  }
  return params;
}

export function isDefaultDirectoryView(state: DirectoryFilterState): boolean {
  return (
    !state.q.trim() &&
    !state.language &&
    !state.topic &&
    !state.maxMergeHours &&
    !state.mergedWithinDays &&
    !state.goodFirstIssuesOnly &&
    state.hideBotHeavy &&
    state.sort === "velocity" &&
    state.page === 1
  );
}

export function countActiveDirectoryFilters(state: DirectoryFilterState): number {
  return (
    (state.language ? 1 : 0) +
    (state.topic ? 1 : 0) +
    (state.maxMergeHours ? 1 : 0) +
    (state.mergedWithinDays ? 1 : 0) +
    (state.goodFirstIssuesOnly ? 1 : 0) +
    (!state.hideBotHeavy ? 1 : 0) +
    (state.sort !== "velocity" ? 1 : 0)
  );
}
