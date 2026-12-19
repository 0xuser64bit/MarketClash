import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

// ---------------------------------------------------------------------------
// Module boundaries (docs/architecture.md, ADR 0004).
//
//   app, components -> lib, env, chain, game (types only; runtime via dynamic import)
//   game            -> lib, phaser
//   chain           -> lib, env
//   bot             -> chain, lib, env (a Node service, ADR 0012)
//   lib             -> env
//
// Cross-directory imports use the "@/" alias so these rules see them. The few modules
// loaded by next.config.ts are the exception: the alias does not resolve there.
// ---------------------------------------------------------------------------

const REACT_AND_NEXT = [
  "react",
  "react-dom",
  "react/*",
  "react-dom/*",
  "next",
  "next/*",
];
const CHAIN_SDKS = [
  "@solana/*",
  "@solana-program/*",
  "@magicblock-labs/*",
  "@anchor-lang/*",
  "@coral-xyz/*",
];

const deny = (group, message) => ({ group, message });

const LAYERS = [
  {
    dir: "src/game/",
    files: ["src/game/**/*.ts"],
    patterns: [
      deny(
        REACT_AND_NEXT,
        "src/game must not depend on React or Next.js (ADR 0004).",
      ),
      deny(
        [...CHAIN_SDKS, "@/chain/*"],
        "src/game must not touch chain code; the app layer passes it state (ADR 0004).",
      ),
      deny(
        ["@/app/*", "@/components/*"],
        "src/game must not import from the UI layer.",
      ),
    ],
  },
  {
    dir: "src/chain/",
    files: ["src/chain/**/*.ts"],
    patterns: [
      deny(
        [...REACT_AND_NEXT, "phaser", "@/game/*"],
        "src/chain is framework-agnostic and never touches rendering.",
      ),
      deny(
        ["@/app/*", "@/components/*"],
        "src/chain must not import from the UI layer.",
      ),
    ],
  },
  {
    dir: "src/bot/",
    files: ["src/bot/**/*.ts"],
    patterns: [
      deny(
        [...REACT_AND_NEXT, "phaser", "@/game/*"],
        "src/bot is a Node service: no UI frameworks or rendering (ADR 0012).",
      ),
      deny(
        ["@/app/*", "@/components/*"],
        "src/bot must not import from the UI layer; share code through src/chain or src/lib.",
      ),
    ],
  },
  {
    dir: "src/lib/",
    files: ["src/lib/**/*.ts"],
    patterns: [
      deny(
        [...REACT_AND_NEXT, "phaser", ...CHAIN_SDKS],
        "src/lib holds framework-free shared utilities.",
      ),
      deny(
        ["@/app/*", "@/components/*", "@/game/*", "@/chain/*"],
        "src/lib must not depend on feature layers.",
      ),
    ],
  },
  {
    // No config-path files live in the UI layer.
    dir: undefined,
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    patterns: [
      deny(
        ["phaser"],
        "Only src/game imports Phaser; the UI loads it through GameHost's dynamic import (ADR 0004).",
      ),
    ],
  },
];

// Imported (directly or transitively) by next.config.ts, where "@/" does not resolve.
const CONFIG_PATH_FILES = [
  "src/env.ts",
  "src/chain/cluster.ts",
  "src/lib/errors.ts",
  "src/lib/log-levels.ts",
];

const USE_ALIAS = deny(
  ["../*"],
  "Use the @/ alias for imports outside this directory so boundary rules apply.",
);
const USE_RELATIVE = deny(
  ["@/*"],
  "This module is loaded by next.config.ts, where @/ does not resolve; use a relative import.",
);

const boundaryConfigs = LAYERS.flatMap(({ dir, files, patterns }) => [
  {
    files,
    ignores: CONFIG_PATH_FILES,
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [...patterns, USE_ALIAS] },
      ],
    },
  },
  {
    files: CONFIG_PATH_FILES.filter(
      (file) => dir !== undefined && file.startsWith(dir),
    ),
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [...patterns, USE_RELATIVE] },
      ],
    },
  },
]).filter((config) => config.files.length > 0);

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
  ...boundaryConfigs,
  {
    files: ["src/env.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [USE_RELATIVE] }] },
  },
  {
    // Static value imports of the runtime would pull Phaser into the page bundle.
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/game/*"],
              allowTypeImports: true,
              message:
                "Import only types from @/game; GameHost loads the runtime with a dynamic import (ADR 0004).",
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
    // Anchor-generated IDL types, copied verbatim by scripts/sync-idl.mjs.
    "src/chain/idl/**",
  ]),
]);

export default eslintConfig;
