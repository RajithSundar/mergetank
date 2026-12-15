import { describe, expect, it } from "vitest";
import { getMobileNavState } from "./mobile-nav";

describe("getMobileNavState", () => {
  it.each([
    ["/", false, "/", "page"],
    ["/how-it-works", false, "/how-it-works", "page"],
    ["/similar", true, "/similar", "page"],
    ["/universities", false, "/universities", "page"],
    ["/universities/mit", false, "/universities", "location"],
    ["/saved", true, "/saved", "page"],
    ["/activity", false, "/activity", "page"],
  ] as const)("marks %s against the displayed destination", (path, signedIn, href, current) => {
    const active = Object.values(getMobileNavState(path, signedIn)).filter(
      (tab) => tab.current,
    );
    expect(active).toEqual([{ href, current }]);
  });

  it.each([
    ["/similar", false],
    ["/how-it-works", true],
    ["/saved", false],
    ["/universities", true],
    ["/activity-extra", true],
    ["/repo/example", false],
  ] as const)("does not mark a tab for an unmatched path: %s", (path, signedIn) => {
    expect(Object.values(getMobileNavState(path, signedIn)).some((tab) => tab.current)).toBe(false);
  });
});
