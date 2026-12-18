import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Type-aware rules for async correctness. Unawaited promises around wallet
    // signing or transaction submission fail silently, so they are errors.
    files: ["**/*.{ts,tsx,mts,cts}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Environment access goes through the validated `env` object only.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/env.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Import `env` from '@/env' instead of reading process.env.",
        },
      ],
    },
  },
  {
    // The Phaser runtime is framework- and chain-agnostic (ADR 0004).
    files: ["src/game/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react-dom",
                "react/*",
                "react-dom/*",
                "next",
                "next/*",
              ],
              message:
                "src/game must not depend on React or Next.js (ADR 0004).",
            },
            {
              group: [
                "@solana/*",
                "@solana-program/*",
                "@magicblock-labs/*",
                "@anchor-lang/*",
                "@coral-xyz/*",
                "@/chain/*",
              ],
              message:
                "src/game must not touch chain code; the app layer passes it state (ADR 0004).",
            },
            {
              group: ["@/app/*", "@/components/*"],
              message: "src/game must not import from the UI layer (ADR 0004).",
            },
          ],
        },
      ],
    },
  },
  {
    // Loaded by next.config.ts, where the "@/" path alias does not resolve.
    files: [
      "src/env.ts",
      "src/chain/cluster.ts",
      "src/lib/errors.ts",
      "src/lib/log-levels.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/*"],
              message:
                "This module is loaded by next.config.ts; use a relative import.",
            },
          ],
        },
      ],
    },
  },
  // Must stay last: turns off stylistic rules that conflict with Prettier.
  prettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "anchor/target/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
