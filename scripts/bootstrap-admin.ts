import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function bootstrap() {
  const phone = process.env.CRM_BOOTSTRAP_PHONE?.trim();
  const name = process.env.CRM_BOOTSTRAP_NAME?.trim();
  const password = process.env.CRM_BOOTSTRAP_PASSWORD;
  if (!phone || !/^\d{11}$/.test(phone) || !name || !password || password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Set CRM_BOOTSTRAP_PHONE, CRM_BOOTSTRAP_NAME and a password of at least 16 characters and at most 72 bytes");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "User" IN EXCLUSIVE MODE`;
    if (await tx.user.count()) throw new Error("Bootstrap is only allowed when the user table is empty");
    await tx.user.create({
      data: { phone, name, passwordHash, roles: "老板,业务,财务", mustChangePassword: true },
    });
  });
  console.log("Initial administrator created");
}

bootstrap().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
