import { db } from "@/lib/db";

export const productCategories = [
  { key: "seam-tape", name: "防水胶条", purpose: "接缝防水", summary: "为冲锋衣等服装的拼缝选择压胶材料。" },
  { key: "decoration-film", name: "装饰膜", purpose: "外观装饰", summary: "为口袋、拉链周边等部位选择装饰效果。" },
  { key: "hot-melt", name: "热熔胶膜", purpose: "无缝贴合", summary: "为门襟等需要局部贴合的结构选择材料。" },
] as const;

export const catalogPath = "/website/products";
export const productPath = (slug: string) => `${catalogPath}/${slug}`;

const illustratedSlugs = new Set(["mesh-seam-tape", "matte-decoration-film", "placket-hot-melt"]);

export function productPhotos(slug: string) {
  if (!illustratedSlugs.has(slug)) return [];
  return [
    { key: "product", label: "产品外观" },
    { key: "detail", label: "材料细节" },
    { key: "application", label: "应用示例" },
  ].map(({ key, label }) => ({ label, src: `/brand/products/${slug}-${key}.webp` }));
}

const publishedProduct = { kind: "product", status: "已发布" } as const;

export function findPublicProduct(slug: string) {
  return db.publishedContent.findFirst({
    where: { slug, ...publishedProduct },
    select: { slug: true, title: true, summary: true, tag: true, body: true },
  });
}

export function listPublicProducts(category?: string) {
  return db.publishedContent.findMany({
    where: { ...publishedProduct, ...(category ? { tag: category } : {}) },
    select: { slug: true, title: true, summary: true, tag: true },
    orderBy: [{ sort: "asc" }, { title: "asc" }],
  });
}
