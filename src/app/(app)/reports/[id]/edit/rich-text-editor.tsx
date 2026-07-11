"use client";

import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { Bold, Italic, Underline as UnderlineIcon, List, ListOrdered, AlignRight, AlignCenter, AlignLeft, Heading2, Undo2, Redo2 } from "lucide-react";
import { reportEditorExtensions } from "@/lib/reports/tiptap-extensions";
import type { TiptapDoc } from "@/lib/reports/blocks";

/** RTL WYSIWYG for narrative blocks. React-19/App-Router safe (immediatelyRender:false). */
export function RichTextEditor({ value, onChange }: { value: TiptapDoc; onChange: (doc: TiptapDoc) => void }) {
  const editor = useEditor({
    extensions: reportEditorExtensions,
    content: value,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange(editor.getJSON() as TiptapDoc),
    editorProps: {
      attributes: {
        dir: "rtl",
        class: "min-h-[90px] rounded-b border border-t-0 border-border bg-white px-3 py-2 text-sm leading-7 text-navy focus:outline-none prose-report",
      },
    },
  });

  return (
    <div>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

function Btn({ on, active, children, label }: { on: () => void; active?: boolean; children: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => { e.preventDefault(); on(); }}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={label}
      className={`rounded p-1.5 text-navy transition hover:bg-navy/10 ${active ? "bg-navy/15 text-navy" : ""}`}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return <div className="h-9 rounded-t border border-border bg-muted" />;
  return (
    <div className="flex flex-wrap items-center gap-0.5 rounded-t border border-border bg-muted px-1.5 py-1">
      <Btn on={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} label="عريض"><Bold className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} label="مائل"><Italic className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive("underline")} label="تسطير"><UnderlineIcon className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn on={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} label="عنوان فرعي"><Heading2 className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} label="قائمة نقطية"><List className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} label="قائمة مرقّمة"><ListOrdered className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn on={() => editor.chain().focus().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })} label="محاذاة يمين"><AlignRight className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })} label="توسيط"><AlignCenter className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })} label="محاذاة يسار"><AlignLeft className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn on={() => editor.chain().focus().undo().run()} label="تراجع"><Undo2 className="h-4 w-4" /></Btn>
      <Btn on={() => editor.chain().focus().redo().run()} label="إعادة"><Redo2 className="h-4 w-4" /></Btn>
    </div>
  );
}
