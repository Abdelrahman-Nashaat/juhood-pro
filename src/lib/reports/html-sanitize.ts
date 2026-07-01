import sanitizeHtml from "sanitize-html";

/**
 * The XSS allowlist pass (decision K). Isolated from the TipTap renderer so it can be
 * unit-tested without loading TipTap (which trips vitest's ESM interop). This is the
 * security-critical layer: it strips <script>, event handlers, disallowed tags, and any
 * href scheme that isn't http/https/mailto.
 */
export const SANITIZE_OPTS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "mark",
    "h1", "h2", "h3", "h4", "ul", "ol", "li", "blockquote",
    "a", "span", "code", "pre",
    "table", "thead", "tbody", "tr", "th", "td",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    span: ["style"],
    p: ["style"],
    h1: ["style"], h2: ["style"], h3: ["style"], h4: ["style"],
    th: ["style", "colspan", "rowspan"],
    td: ["style", "colspan", "rowspan"],
    "*": ["dir"],
  },
  allowedStyles: {
    "*": { "text-align": [/^(left|right|center|justify)$/] },
  },
  allowedSchemes: ["http", "https", "mailto"], // NO javascript: / data:
  allowedSchemesAppliedToAttributes: ["href"],
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer nofollow", target: "_blank" }),
  },
};

export function sanitizeReportHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTS);
}
