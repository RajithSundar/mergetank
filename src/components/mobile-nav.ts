type CurrentLocation = "page" | "location" | undefined;

export function getMobileNavState(pathname: string, signedIn: boolean) {
  function tab(href: string): { href: string; current: CurrentLocation } {
    if (pathname === href) return { href, current: "page" };
    if (href !== "/" && pathname.startsWith(href + "/")) {
      return { href, current: "location" };
    }
    return { href, current: undefined };
  }

  return {
    tank: tab("/"),
    explore: tab(signedIn ? "/similar" : "/how-it-works"),
    library: tab(signedIn ? "/saved" : "/universities"),
    activity: tab("/activity"),
  };
}
