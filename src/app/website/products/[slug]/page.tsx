import Image from "next/image";
import Link from "next/link";
import { catalogPath, findPublicProduct, productCategories, productPhotos } from "@/lib/publicCatalog";
import styles from "../../website.module.css";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await findPublicProduct(slug);
  const photos = productPhotos(slug);
  const category = productCategories.find((item) => item.name === product?.tag);
  const back = category ? `${catalogPath}?category=${category.key}` : catalogPath;

  return (
    <main className={`${styles.siteShell} ${styles.catalog}`}>
      <div className={styles.sectionInner}>
        <Link href={back}>← 返回{category?.name ?? "产品中心"}</Link>
        {product ? (
          <div className={styles.productDetail}>
            {photos.length > 0 && <div className={styles.productPhotos} aria-label="产品图片">
              {photos.map((photo) => (
                <figure key={photo.src}>
                  <a href={photo.src} aria-label={`查看${product.title}${photo.label}原图`}>
                    <Image src={photo.src} alt={`${product.title} · ${photo.label}`} width={640} height={480} sizes="(max-width: 760px) 85vw, 45vw" />
                  </a>
                  <figcaption>{photo.label}</figcaption>
                </figure>
              ))}
            </div>}
            <div>
              <p className={styles.kicker}>{product.tag}</p>
              <h1>{product.title}</h1>
              <p>{product.summary}</p>
              <Link className={styles.primaryButton} href={`/website?product=${encodeURIComponent(slug)}#contact`}>申请样品</Link>
              {product.body && <section className={styles.catalogHelp}><h2>适用条件与验证</h2><p className={styles.productBody}>{product.body}</p></section>}
            </div>
          </div>
        ) : <><h1>该产品暂不可查看</h1><p><Link href={catalogPath}>浏览其他公开产品</Link>，或<Link href="/website#contact">提交面料与需求</Link>。</p></>}
      </div>
    </main>
  );
}
