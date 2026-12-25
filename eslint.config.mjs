import { FlatCompat } from "@eslint/eslintrc";
import js from "@eslint/js";
import pluginNext from "@next/eslint-plugin-next";
import configPrettier from "eslint-config-prettier";
import { importX } from "eslint-plugin-import-x";
import pluginUnicorn from "eslint-plugin-unicorn";
import globals from "globals";
import ts from "typescript-eslint";

const compat = new FlatCompat();

/** @type {import('eslint').Linter.Config[]} */
export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "build/**",
      "out/**",
      ".next/**",
      "coverage/**",
      "public/**",
      "next-env.d.ts",
    ],
    files: ["**/*.{js,mjs,cjs,ts,jsx,tsx}"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          EXPERIMENTAL_backend: "tsgo",
        },
      },
    },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          ignoreRestSiblings: true,
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  configPrettier,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  {
    settings: {
      "import-x/resolver": {
        typescript: true,
        node: true,
      },
    },
  },
  pluginUnicorn.configs.recommended,
  {
    rules: {
      "unicorn/no-useless-coercion": "off",
      "unicorn/no-non-function-verb-prefix": "off",
      "unicorn/prevent-abbreviations": "off",
      "unicorn/no-null": "off",
      "unicorn/no-nested-ternary": "off",
      "unicorn/no-array-reduce": "off",
      "unicorn/expiring-todo-comments": "off",
      "unicorn/prefer-add-event-listener": "off",
      "unicorn/numeric-separators-style": "off",
      "unicorn/prefer-ternary": "off",
      "unicorn/no-lonely-if": "off",
      "unicorn/prefer-code-point": "off",
      "unicorn/prefer-blob-reading-methods": "off",
      "unicorn/new-for-builtins": "off",
      "unicorn/prefer-global-this": "off",
      "unicorn/consistent-compound-words": "off",
      "unicorn/prefer-string-raw": "off",
      "unicorn/consistent-boolean-name": "off",
      "unicorn/consistent-class-member-order": "off",
      "unicorn/consistent-conditional-object-spread": "off",
      "unicorn/explicit-length-check": "off",
      "unicorn/name-replacements": "off",
      "unicorn/no-asterisk-prefix-in-documentation-comments": "off",
      "unicorn/no-break-in-nested-loop": "off",
      "unicorn/no-chained-comparison": "off",
      "unicorn/no-computed-property-existence-check": "off",
      "unicorn/no-declarations-before-early-exit": "off",
      "unicorn/no-leading-empty-lines": "off",
      "unicorn/no-magic-escape-sequences": "off",
      "unicorn/no-negated-array-predicate": "off",
      "unicorn/no-unreadable-for-of-expression": "off",
      "unicorn/prefer-array-iterable-methods": "off",
      "unicorn/prefer-await": "off",
      "unicorn/prefer-combined-guards": "off",
      "unicorn/prefer-continue": "off",
      "unicorn/prefer-default-parameters": "off",
      "unicorn/prefer-direct-iteration": "off",
      "unicorn/prefer-early-return": "off",
      "unicorn/prefer-else-if": "off",
      "unicorn/prefer-includes-over-repeated-comparisons": "off",
      "unicorn/prefer-iterator-to-array": "off",
      "unicorn/prefer-logical-operator-over-ternary": "off",
      "unicorn/prefer-minimal-ternary": "off",
      "unicorn/prefer-number-coercion": "off",
      "unicorn/prefer-observer-apis": "off",
      "unicorn/prefer-regexp-exec": "off",
      "unicorn/prefer-simple-condition-first": "off",
      "unicorn/prefer-smaller-scope": "off",
      "unicorn/prefer-string-coercion": "off",
      "unicorn/prefer-unicode-code-point-escapes": "off",
      "unicorn/single-line-block-comment-style": "off",
    },
  },
  ...compat.extends("plugin:react-hooks/recommended"),
  {
    // eslint-plugin-react-hooks 7.1 adds this rule; existing effects intentionally
    // sync derived state and async auth/session checks. Migrate them separately.
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
  pluginNext.configs.recommended,
];