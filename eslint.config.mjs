import globals from "globals";
import pluginJs from "@eslint/js";
import tseslint from "typescript-eslint";
import pluginReact from "eslint-plugin-react";
import nextVitals from "eslint-config-next/core-web-vitals";

/** @type {import('eslint').Linter.Config[]} */
const config = [
  { ignores: [".next/**", ".open-next/**", ".sst/**", "node_modules/**", "test-results/**"] },
  // Existing compiler diagnostics stay visible while legacy utilities are migrated.
  {files: ["**/*.{js,mjs,cjs,ts,jsx,tsx}"]},
  {languageOptions: {
    globals: {
      ...globals.browser,
      ...globals.node
    },
    ecmaVersion: "latest",
    sourceType: "module"
  }},
  pluginJs.configs.recommended,
  ...tseslint.configs.recommended,
  pluginReact.configs.flat.recommended,
  ...nextVitals,
  {
    settings: {
      react: {
        version: "detect"
      }
    },
    rules: {
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
      "@typescript-eslint/no-explicit-any": "warn",
      "react/no-unescaped-entities": "warn"
    }
  },
  { files: ["src/contexts/ThemeContext.tsx", "src/app/components/propbetboardtable.tsx", "src/utils/performance.ts"],
    rules: { "react-hooks/set-state-in-effect": "warn", "react-hooks/immutability": "warn", "react-hooks/refs": "warn" } },
  { files: ["scripts/**/*.js"], rules: { "@typescript-eslint/no-require-imports": "off" } }
];
export default config;