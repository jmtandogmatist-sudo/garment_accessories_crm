import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // 中文文案里常用直引号，关闭这条规则
  { rules: { "react/no-unescaped-entities": "off" } },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-test*/**",
      "out/**",
      "build/**",
      "tmp/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
