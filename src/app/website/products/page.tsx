import Image from "next/image";
import Link from "next/link";
import { catalogPath, listPublicProducts, productCategories, productPath, productPhotos } from "@/lib/publicCatalog";
import styles from "../website.module.css";

export const metadata = { title: { absolute: "产品中心｜衣凡达 YIFANDA" } };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const selected = productCategories.find((item) => item.key === category);
  const products = await listPublicProducts(selected?.name);

  return (
    <main className={`${styles.siteShell} ${styles.catalog}`}>
      <div className={styles.sectionInner}>
        <Link href="/website">← 返回官网</Link>
        <h1>产品中心</h1>
        <p>按接缝防水、外观装饰或无缝贴合需求查找材料。</p>
        <nav className={styles.catalogFilters} aria-label="产品品类">
          <Link href={catalogPath} aria-current={!selected ? "page" : undefined}>全部</Link>
          {productCategories.map((item) => (
            <Link key={item.key} href={`${catalogPath}?category=${item.key}`} aria-current={selected?.key === item.key ? "page" : undefined}>{item.name}</Link>
          ))}
        </nav>
        {products.length === 0 && <p>这个品类暂无公开产品。<Link href="/website#contact">提交面料与需求</Link></p>}
        <div className={styles.catalogGrid}>
          {products.map((product) => {
            const photo = productPhotos(product.slug)[0];
            return (
              <Link key={product.slug} className={styles.catalogCard} href={productPath(product.slug)}>
                {photo && <Image src={photo.src} alt="" width={450} height={330} sizes="(max-width: 640px) 90vw, 33vw" />}
                <div><small>{product.tag}</small><h2>{product.title}</h2><p>{product.summary}</p><span>查看产品 →</span></div>
              </Link>
            );
          })}
        </div>
        <p className={styles.catalogHelp}>还不确定型号？<Link href="/website#contact">提交面料与需求 →</Link></p>
      </div>
    </main>
  );
}
