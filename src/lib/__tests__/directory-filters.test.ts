import { describe, expect, it } from "vitest";
import {
  countActiveDirectoryFilters,
  isDefaultDirectoryView,
  parseDirectoryFilters,
  serializeDirectoryFilters,
} from "../directory-filters";

describe("directory-filters", () => {
  it("preserves hideBotHeavy=false across URL serialize -> parse round-trip", () => {
    const initial = parseDirectoryFilters(new URLSearchParams());
    expect(initial.hideBotHeavy).toBe(true);
    expect(isDefaultDirectoryView(initial)).toBe(true);

    const unchecked = { ...initial, hideBotHeavy: false };
    const qs = serializeDirectoryFilters(unchecked);
    expect(qs.get("hideBotHeavy")).toBe("false");

    const reparsed = parseDirectoryFilters(qs);
    expect(reparsed.hideBotHeavy).toBe(false);
    expect(isDefaultDirectoryView(reparsed)).toBe(false);
    expect(countActiveDirectoryFilters(reparsed)).toBe(1);
  });

  it("preserves mergedWithinDays and omits page when includePage is false", () => {
    const state = {
      ...parseDirectoryFilters(new URLSearchParams()),
      q: "machine learning",
      mergedWithinDays: "7",
      hideBotHeavy: false,
      page: 3,
    };

    const withPage = serializeDirectoryFilters(state);
    expect(withPage.get("mergedWithinDays")).toBe("7");
    expect(withPage.get("hideBotHeavy")).toBe("false");
    expect(withPage.get("page")).toBe("3");

    const withoutPage = serializeDirectoryFilters(state, { includePage: false });
    expect(withoutPage.get("mergedWithinDays")).toBe("7");
    expect(withoutPage.get("page")).toBeNull();
  });

  it("falls back safely on invalid sort or page values", () => {
    const parsed = parseDirectoryFilters(
      new URLSearchParams("sort=bogus&page=-5")
    );
    expect(parsed.sort).toBe("velocity");
    expect(parsed.page).toBe(1);
  });
});
