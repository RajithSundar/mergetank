import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/how-it-works", "/methodology", "/universities", "/hall-of-fame", "/privacy", "/terms"],
        disallow: ["/api/", "/admin/"],
      },
    ],
    sitemap: "https://mergetank.vercel.app/sitemap.xml",
  };
}
