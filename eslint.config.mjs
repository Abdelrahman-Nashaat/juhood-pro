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
    // ‏مجلَّد بناء بيئة الاختبار (`next.config.ts` يحوّل إليه حين `E2E_STAGING=1`). إغفاله
    // ‏هنا جعل eslint يفحص مخرَج بناءٍ كاملًا فينفد الكوم — أي أن البوّابة تنهار لسببٍ
    // ‏ليس في الشيفرة، وهو نفس الدرس المكتوب أسفله عن `.remember`.
    ".next-staging/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Plugin scratch state (git-ignored via .remember/.gitignore). Linting it let a tool's
    // temp file fail `gate:fast`, which makes the gate untrustworthy rather than strict.
    ".remember/**",
  ]),
]);

export default eslintConfig;
