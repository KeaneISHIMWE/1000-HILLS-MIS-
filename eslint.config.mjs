import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

/**
 * eslint-config-next v16 ships native flat-config arrays, so they are spread
 * directly. The FlatCompat bridge that older setups use throws a circular
 * structure error against this version.
 */
const config = [
  ...coreWebVitals,
  ...typescript,
  {
    ignores: [
      "convex/_generated/**",
      ".next/**",
      "node_modules/**",
      "next-env.d.ts",
    ],
  },
  {
    rules: {
      // Convex ids and validator generics legitimately need `any` at a few
      // boundaries; the surrounding code is typed.
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
];

export default config;
