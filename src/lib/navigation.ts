export type AriaCurrentValue = "page" | "location" | undefined;

export type MobileNavItemId = "tank" | "discover" | "collection" | "activity";

export interface MobileNavItem {
  id: MobileNavItemId;
  label: string;
  href: string;
  activeColor: string;
  ariaCurrent: AriaCurrentValue;
}

function normalizePath(path: string): string {
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1);
  }
  return path;
}

/**
 * Computes the W3C `aria-current` state for a navigation link:
 * - `"page"` when the pathname matches the link target exactly
 * - `"location"` when the pathname is a nested route beneath a non-root target
 * - `undefined` otherwise (including prefix collisions like `/activity-log`)
 */
export function resolveAriaCurrent(
  pathname: string,
  href: string
): AriaCurrentValue {
  const current = normalizePath(pathname);
  const target = normalizePath(href);

  if (current === target) {
    return "page";
  }
  if (target !== "/" && current.startsWith(`${target}/`)) {
    return "location";
  }
  return undefined;
}

/**
 * Builds the four link tabs shown in the mobile bottom navigation bar.
 * Highlighting and `aria-current` are always derived from each tab's actual
 * rendered `href` so hidden routes never highlight an unrelated tab.
 */
export function buildMobileNavItems(
  pathname: string,
  isSignedIn: boolean
): MobileNavItem[] {
  const specs: Array<Omit<MobileNavItem, "ariaCurrent">> = [
    {
      id: "tank",
      label: "Tank",
      href: "/",
      activeColor: "var(--accent-sun)",
    },
    {
      id: "discover",
      label: isSignedIn ? "Similar" : "Guide",
      href: isSignedIn ? "/similar" : "/how-it-works",
      activeColor: "var(--accent-cyan)",
    },
    {
      id: "collection",
      label: isSignedIn ? "Saved" : "Campuses",
      href: isSignedIn ? "/saved" : "/universities",
      activeColor: "var(--accent-gold)",
    },
    {
      id: "activity",
      label: "Activity",
      href: "/activity",
      activeColor: "var(--accent-cyan)",
    },
  ];

  return specs.map((item) => ({
    ...item,
    ariaCurrent: resolveAriaCurrent(pathname, item.href),
  }));
}
