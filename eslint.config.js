import path from "node:path"
import js from "@eslint/js"
import { plugin as shadcn } from "@shadcn/lint"
import prettier from "eslint-config-prettier"
import svelte from "eslint-plugin-svelte"
import { defineConfig, includeIgnoreFile } from "eslint/config"
import globals from "globals"
import ts from "typescript-eslint"

const gitignorePath = path.resolve(import.meta.dirname, ".gitignore")

export default defineConfig(
    includeIgnoreFile(gitignorePath),
    js.configs.recommended,
    ts.configs.recommendedTypeChecked,
    svelte.configs.recommended,
    prettier,
    svelte.configs.prettier,
    {
        languageOptions: {
            parserOptions: {
                projectService: {
                    allowDefaultProject: ["eslint.config.js"],
                },
            },
            globals: { ...globals.browser, ...globals.node },
        },
        settings: {
            shadcn: {
                ui: "#/components",
                mergeFunctions: ["cn"],
                variantFunctions: ["tv"],
            },
        },
        plugins: { shadcn },
        rules: {
            // typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
            // see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
            "no-undef": "off",
            "shadcn/no-arbitrary-values": "error",
            "shadcn/no-inline-styles": "error",
            "shadcn/require-static-classes": "error",
            "shadcn/no-unknown-classes": "error",
        },
    },
    {
        files: ["**/*.svelte", "**/*.svelte.ts", "**/*.svelte.js"],
        languageOptions: {
            parserOptions: {
                projectService: true,
                extraFileExtensions: [".svelte"],
                parser: ts.parser,
            },
        },
    },
    {
        // Override or add rule settings here, such as:
        // 'svelte/button-has-type': 'error'
        rules: {},
    },
)
