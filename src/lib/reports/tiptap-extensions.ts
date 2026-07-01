import { StarterKit } from "@tiptap/starter-kit";
import { TextAlign } from "@tiptap/extension-text-align";
import { Image } from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";

/**
 * The ONE allowlisted TipTap schema (decision K), shared by the editor (client) and the
 * static server renderer (`sanitize.ts`). The extension set itself is the node/mark allowlist:
 * the static renderer only emits nodes it has an extension for; sanitize-html is the second
 * line of defense on the produced HTML. StarterKit v3 already bundles Link + Underline, so we
 * only add TextAlign / Image / Table here (adding Underline again would duplicate).
 */
export const reportEditorExtensions = [
  StarterKit.configure({
    // Link is a known XSS vector — keep it inert and let sanitize-html strip bad schemes too.
    link: {
      openOnClick: false,
      autolink: true,
      HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
    },
  }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Image.configure({ inline: false, allowBase64: false }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
];
