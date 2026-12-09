import type { MetadataRoute } from "next";
import {
  catalogPath,
  knowledgeIndexPath,
  knowledgePath,
  listMergedKnowledgeCards,
  listPublicProducts,
  productPath,
} from "@/lib/publicCatalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/website`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}${catalogPath}`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}${knowledgeIndexPath}`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
  ];

  const seenUrls = new Set(entries.map((e) => e.url));
  const addUrl = (relPath: string, priority: number) => {
    const url = `${baseUrl}${relPath}`;
    if (seenUrls.has(url)) return;
    seenUrls.add(url);
    entries.push({ url, lastModified: now, changeFrequency: "monthly", priority });
  };

  try {
    const [products, guides] = await Promise.all([
      listPublicProducts(),
      listMergedKnowledgeCards(),
    ]);
    for (const p of products) addUrl(productPath(p.slug), 0.8);
    for (const g of guides) addUrl(knowledgePath(g.slug), 0.75);
  } catch {
    // 静态降级生成基础站点地图
  }

  return entries;
}
