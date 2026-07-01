import { renderToHTMLString } from "@tiptap/static-renderer";
import type { JSONContent } from "@tiptap/core";
import { reportEditorExtensions } from "./tiptap-extensions";
import { sanitizeReportHtml } from "./html-sanitize";
import type { TiptapDoc } from "./blocks";

/**
 * Render a TipTap JSON document to XSS-safe HTML (decision K). Pure Node; the `server-only`
 * guard lives in `sanitize.ts`. Two layers: DOM-free static render through the allowlisted
 * extension set (RTL-aware) → the sanitize-html allowlist pass (`html-sanitize.ts`).
 */
export function renderTiptapToSafeHtml(doc: TiptapDoc | null | undefined): string {
  if (!doc || typeof doc !== "object") return "";
  let html = "";
  try {
    html = renderToHTMLString({
      content: doc as JSONContent,
      extensions: reportEditorExtensions,
      staticEditorOptions: { textDirection: "rtl" },
    });
  } catch {
    return "";
  }
  return sanitizeReportHtml(html);
}

/** True if a doc has any real text (so empty narrative blocks can be skipped in render). */
export function tiptapHasContent(doc: TiptapDoc | null | undefined): boolean {
  return renderTiptapToSafeHtml(doc).replace(/<[^>]*>/g, "").trim().length > 0;
}
