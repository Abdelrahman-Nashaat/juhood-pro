"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, verticalListSortingStrategy, useSortable, arrayMove, sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { GripVertical, Trash2, Plus, Save, Send, Eye, BookmarkPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  BLOCK_DEFS, blockClass, newBlock, type Block, type BlockType, type ReportContent,
} from "@/lib/reports/blocks";
import type { ReportStatus, ReportType } from "@/lib/types";
import { saveReportAction, submitReportForReviewAction, saveReportAsTemplateAction } from "@/lib/actions/reports";
import { BlockEditor, type AvailableTest } from "./block-editor";
import { AttachmentsPanel, type AttachmentRow } from "./attachments-panel";

const SINGLE_TEST_BOUND = new Set<BlockType>(["test_results", "test_chart", "classification", "method_equation"]);

export function ReportEditor({
  reportId, status, reportType, initialTitle, initialContent, tests, attachments,
}: {
  reportId: string;
  status: ReportStatus;
  reportType: ReportType;
  initialTitle: string;
  initialContent: ReportContent;
  tests: AvailableTest[];
  attachments: AttachmentRow[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<Block[]>(initialContent.blocks);
  const [pending, startTransition] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setBlocks((bs) => {
      const oldI = bs.findIndex((b) => b.id === active.id);
      const newI = bs.findIndex((b) => b.id === over.id);
      return arrayMove(bs, oldI, newI);
    });
  };

  const updateBlock = (id: string, next: Block) => setBlocks((bs) => bs.map((b) => (b.id === id ? next : b)));
  const removeBlock = (id: string) => setBlocks((bs) => bs.filter((b) => b.id !== id));

  const addBlock = (type: BlockType) => {
    if (SINGLE_TEST_BOUND.has(type) && tests.length === 0) {
      toast.error("لا توجد اختبارات مرتبطة بهذا التقرير لإضافة كتلة محسوبة.");
      return;
    }
    const init = SINGLE_TEST_BOUND.has(type) ? { test_id: tests[0].id } : {};
    try {
      setBlocks((bs) => [...bs, newBlock(type, init)]);
    } catch {
      toast.error("تعذّرت إضافة الكتلة.");
    }
  };

  const save = (then?: () => void) =>
    startTransition(async () => {
      const res = await saveReportAction(reportId, { blocks } satisfies ReportContent, { title });
      if (res.ok) { toast.success("تم الحفظ"); router.refresh(); then?.(); }
      else toast.error(res.error);
    });

  const submit = () =>
    startTransition(async () => {
      const s = await saveReportAction(reportId, { blocks } satisfies ReportContent, { title });
      if (!s.ok) { toast.error(s.error); return; }
      const res = await submitReportForReviewAction(reportId);
      if (res.ok) { toast.success("أُرسل للمراجعة"); router.push(`/reports/${reportId}`); }
      else toast.error(res.error);
    });

  const saveAsTemplate = () => {
    const name = window.prompt("اسم القالب:");
    if (!name) return;
    startTransition(async () => {
      const res = await saveReportAsTemplateAction(reportId, name);
      if (res.ok) toast.success("تم حفظ القالب"); else toast.error(res.error);
    });
  };

  const palette = BLOCK_DEFS.filter((d) => !d.studyOnly || reportType === "soil_study");

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-white p-3">
        <input
          className="min-w-[240px] flex-1 rounded border border-border px-3 py-2 text-sm font-semibold text-navy focus:border-navy focus:outline-none"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="عنوان التقرير"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/reports/${reportId}`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-navy hover:bg-muted">
            <Eye className="h-4 w-4" /> معاينة
          </Link>
          <button onClick={saveAsTemplate} disabled={pending} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-navy hover:bg-muted disabled:opacity-50">
            <BookmarkPlus className="h-4 w-4" /> حفظ كقالب
          </button>
          <Button onClick={() => save()} disabled={pending} variant="outline"><Save className="h-4 w-4" /> حفظ</Button>
          {status === "draft" && <Button onClick={submit} disabled={pending} variant="gold"><Send className="h-4 w-4" /> إرسال للمراجعة</Button>}
        </div>
      </div>

      {status === "approved" && (
        <p className="rounded border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-700">
          هذا التقرير معتمد. أي حفظ سيُنشئ نسخة مسودة جديدة (إصدار أحدث) ويتطلّب إعادة الاعتماد.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        {/* Blocks */}
        <div className="space-y-3">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
            <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
              {blocks.map((b) => (
                <SortableBlock key={b.id} block={b} onChange={(nb) => updateBlock(b.id, nb)} onRemove={() => removeBlock(b.id)} tests={tests} reportId={reportId} />
              ))}
            </SortableContext>
          </DndContext>
          {blocks.length === 0 && <p className="rounded border border-dashed border-border p-6 text-center text-sm text-muted-foreground">أضف كتلًا من اللوحة الجانبية لبناء التقرير.</p>}
        </div>

        {/* Palette + attachments */}
        <aside className="space-y-4">
          <div className="rounded-lg border border-border bg-white p-3">
            <p className="mb-2 text-xs font-semibold text-navy">إضافة كتلة</p>
            <div className="flex flex-col gap-1">
              {palette.map((d) => (
                <button key={d.type} onClick={() => addBlock(d.type)}
                  className="flex items-center justify-between rounded px-2 py-1.5 text-start text-xs text-navy hover:bg-muted">
                  <span className="flex items-center gap-1.5"><Plus className="h-3 w-3" /> {d.labelAr}</span>
                  <span className={`rounded px-1 py-0.5 text-[9px] ${d.klass === "computed" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"}`}>{d.klass === "computed" ? "محسوب" : "حر"}</span>
                </button>
              ))}
            </div>
          </div>
          <AttachmentsPanel reportId={reportId} attachments={attachments} />
        </aside>
      </div>
    </div>
  );
}

function SortableBlock({ block, onChange, onRemove, tests, reportId }: { block: Block; onChange: (b: Block) => void; onRemove: () => void; tests: AvailableTest[]; reportId: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const def = BLOCK_DEFS.find((d) => d.type === block.type);
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="rounded-lg border border-border bg-white">
      <div className="flex items-center justify-between border-b border-border bg-muted/50 px-2 py-1.5">
        <div className="flex items-center gap-2">
          <button {...attributes} {...listeners} className="cursor-grab text-muted-foreground hover:text-navy" aria-label="سحب"><GripVertical className="h-4 w-4" /></button>
          <span className="text-xs font-semibold text-navy">{def?.labelAr ?? block.type}</span>
          <span className={`rounded px-1 py-0.5 text-[9px] ${blockClass(block.type) === "computed" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"}`}>{blockClass(block.type) === "computed" ? "محسوب — مقفل" : "حر"}</span>
        </div>
        <button onClick={onRemove} className="text-red-500 hover:text-red-700" aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="p-3">
        <BlockEditor block={block} onChange={onChange} tests={tests} reportId={reportId} />
      </div>
    </div>
  );
}
