import type { MetadataRoute } from "next";
import { listUniversities } from "@/lib/universities";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://mergetank.vercel.app";
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: now, changeFrequency: "hourly", priority: 1.0 },
    { url: `${baseUrl}/how-it-works`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/methodology`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/universities`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/hall-of-fame`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    const unis = await listUniversities();
    const uniRoutes: MetadataRoute.Sitemap = unis.map((u) => ({
      url: `${baseUrl}/universities/${u.slug}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.75,
    }));
    return [...staticRoutes, ...uniRoutes];
  } catch {
    return staticRoutes;
  }
}
