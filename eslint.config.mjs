import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // api/ is a separate CommonJS Node backend with its own package.json —
    // it isn't part of the Next.js app and shouldn't be linted against
    // Next's TypeScript/ESM rules (e.g. no-require-imports).
    "api/**",
  ]),
]);

export default eslintConfig;
