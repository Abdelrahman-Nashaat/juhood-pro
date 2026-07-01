import "server-only";

/**
 * Server-only guard around the TipTap→safe-HTML renderer (decision K). Keeps sanitize-html +
 * the static renderer out of any client bundle. The pure logic lives in `sanitize-core.ts`
 * so it stays unit-testable (vitest can't import a `server-only` module).
 */
export { renderTiptapToSafeHtml, tiptapHasContent } from "./sanitize-core";
