import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const products = [
  {
    slug: "mesh-seam-tape",
    title: "三层网布胶条",
    tag: "防水胶条",
    summary: "用于户外服装的拼缝压胶，可提供面料样片进行适配验证。",
    body: "选型时请提供面料结构、膜层或涂层，以及需要密封的拼缝部位。\n先进行小样试压，再按目标要求验证静水压及洗后表现。",
  },
  {
    slug: "matte-decoration-film",
    title: "彩色哑光装饰膜",
    tag: "装饰膜",
    summary: "用于拉链周边、口袋等部位的哑光装饰和配色。",
    body: "打样时请提供目标颜色、使用部位和基材。\n用实物样片确认色泽、表面效果与贴合牢度。",
  },
  {
    slug: "placket-hot-melt",
    title: "门襟热熔胶",
    tag: "热熔胶膜",
    summary: "用于服装门襟的局部贴合。",
    body: "选型时请说明内外层面料、门襟结构及工艺设备。\n通过小样确认贴合手感、外观和牢度，再确定生产工艺。",
  },
];

async function main() {
  for (const [sort, product] of products.entries()) {
    await db.publishedContent.upsert({
      where: { slug: product.slug },
      update: {},
      create: { ...product, sort, kind: "product", sourceType: "manual", status: "已发布", publishedAt: new Date() },
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
