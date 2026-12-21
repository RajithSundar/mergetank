import { describe, expect, it } from "vitest";
import { buildMobileNavItems, resolveAriaCurrent } from "../navigation";

describe("resolveAriaCurrent", () => {
  it("returns 'page' for exact route matches and trailing slashes", () => {
    expect(resolveAriaCurrent("/", "/")).toBe("page");
    expect(resolveAriaCurrent("/activity", "/activity")).toBe("page");
    expect(resolveAriaCurrent("/universities/", "/universities")).toBe("page");
  });

  it("returns 'location' for nested child routes of non-root links", () => {
    expect(resolveAriaCurrent("/universities/iit-madras", "/universities")).toBe(
      "location"
    );
    expect(resolveAriaCurrent("/activity/leaderboard", "/activity")).toBe(
      "location"
    );
  });

  it("does not match root '/' on subpaths or partial segment prefixes", () => {
    expect(resolveAriaCurrent("/activity", "/")).toBeUndefined();
    expect(resolveAriaCurrent("/activity-extra", "/activity")).toBeUndefined();
    expect(resolveAriaCurrent("/universities2", "/universities")).toBeUndefined();
  });
});

describe("buildMobileNavItems", () => {
  it("marks only the matching visible tab when signed out", () => {
    const onGuide = buildMobileNavItems("/how-it-works", false);
    expect(onGuide.find((t) => t.id === "discover")?.ariaCurrent).toBe("page");
    expect(onGuide.filter((t) => t.ariaCurrent)).toHaveLength(1);

    const onCampusDetail = buildMobileNavItems("/universities/mit", false);
    expect(onCampusDetail.find((t) => t.id === "collection")?.ariaCurrent).toBe(
      "location"
    );
    expect(onCampusDetail.filter((t) => t.ariaCurrent)).toHaveLength(1);
  });

  it("never highlights Guide or Campuses when visiting signed-in-only routes while signed out", () => {
    const onSimilarSignedOut = buildMobileNavItems("/similar", false);
    expect(onSimilarSignedOut.some((t) => t.ariaCurrent)).toBe(false);

    const onSavedSignedOut = buildMobileNavItems("/saved", false);
    expect(onSavedSignedOut.some((t) => t.ariaCurrent)).toBe(false);
  });

  it("marks only the matching visible tab when signed in", () => {
    const onSimilar = buildMobileNavItems("/similar", true);
    expect(onSimilar.find((t) => t.id === "discover")?.ariaCurrent).toBe("page");
    expect(onSimilar.filter((t) => t.ariaCurrent)).toHaveLength(1);

    const onSaved = buildMobileNavItems("/saved", true);
    expect(onSaved.find((t) => t.id === "collection")?.ariaCurrent).toBe("page");
    expect(onSaved.filter((t) => t.ariaCurrent)).toHaveLength(1);
  });

  it("never highlights Similar or Saved when visiting signed-out tabs while signed in", () => {
    const onGuideSignedIn = buildMobileNavItems("/how-it-works", true);
    expect(onGuideSignedIn.some((t) => t.ariaCurrent)).toBe(false);

    const onCampusesSignedIn = buildMobileNavItems("/universities/mit", true);
    expect(onCampusesSignedIn.some((t) => t.ariaCurrent)).toBe(false);
  });
});
