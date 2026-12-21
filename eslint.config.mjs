import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([
    "node_modules/**",
    ".next/**",
    "out/**",
    "dist/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    // Ana klasörün içindeki yerel git worktree klasörleri (her biri kendi dalını kendi kurallarıyla denetler).
    ".worktrees/**",
    // Mobil uygulama ve ortak motorun kendi lint/typecheck adımları var (mobile.yml).
    "apps/**",
    "packages/**",
  ]),
]);
