"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  BLOCK_DEFS, blockClass, newBlock, type Block, type BlockType, type ReportContent,
} from "@/lib/reports/blocks";
import type { ReportStatus, ReportType } from "@/lib/types";
import { saveReportAction, submitReportForReviewAction, saveReportAsTemplateAction } from "@/lib/actions/reports";
import { BlockEditor, type AvailableTest, type AvailableBorehole } from "./block-editor";
import { AttachmentsPanel, type AttachmentRow } from "./attachments-panel";
import { GeotechChecklistPanel } from "./geotech-checklist-panel";

const SINGLE_TEST_BOUND = new Set<BlockType>(["test_results", "test_chart", "classification", "method_equation"]);

export function ReportEditor({
  reportId, status, reportType, initialTitle, initialContent, tests, boreholes = [], attachments,
}: {
  reportId: string;
  status: ReportStatus;
  reportType: ReportType;
  initialTitle: string;
  initialContent: ReportContent;
  tests: AvailableTest[];
  boreholes?: AvailableBorehole[];
  attachments: AttachmentRow[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [blocks, setBlocks] = useState<Block[]>(initialContent.blocks);
  const [pending, startTransition] = useTransition();

  // ---- dirty tracking: a monotonic edit version so a save that races further typing
  // never clears the flag for keystrokes it didn't persist ----
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const versionRef = useRef(0);
  const touch = () => { versionRef.current++; setDirty(true); };
  const stateRef = useRef({ title, blocks, dirty, pending });
  useEffect(() => {
    stateRef.current = { title, blocks, dirty, pending };
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    touch();
    setBlocks((bs) => {
      const oldI = bs.findIndex((b) => b.id === active.id);
      const newI = bs.findIndex((b) => b.id === over.id);
      return arrayMove(bs, oldI, newI);
    });
  };

  const updateBlock = (id: string, next: Block) => { touch(); setBlocks((bs) => bs.map((b) => (b.id === id ? next : b))); };
  const removeBlock = (id: string) => { touch(); setBlocks((bs) => bs.filter((b) => b.id !== id)); };

  const addBlock = (type: BlockType) => {
    if (SINGLE_TEST_BOUND.has(type) && tests.length === 0) {
      toast.error("لا توجد اختبارات مرتبطة بهذا التقرير لإضافة كتلة محسوبة.");
      return;
    }
    const init = SINGLE_TEST_BOUND.has(type) ? { test_id: tests[0].id } : {};
    /*
     * ‏الكتلة تُبنى **قبل** مُحدِّث الحالة لا داخله.
     *
     * ‏كانت `newBlock` تُستدعى داخل `setBlocks(bs => …)`، والمُحدِّث يُنفَّذ لاحقًا في
     * ‏دورة React — أي **خارج `try`**. فرميةُ التحقّق كانت تهرب إلى حدّ الخطأ وتُسقط
     * ‏صفحة التحرير كلَّها بدل أن تُظهر رسالة. مقيسٌ بالنقر: زرّ «صورة» كان يُخرج
     * ‏«تعذّر عرض الصفحة» ويضيّع ما لم يُحفظ.
     */
    let block: Block;
    try {
      block = newBlock(type, init);
    } catch {
      toast.error("تعذّرت إضافة الكتلة — أبلِغ الدعم.");
      return;
    }
    touch();
    setBlocks((bs) => [...bs, block]);
  };

  const save = (then?: () => void) =>
    startTransition(async () => {
      const v = versionRef.current;
      const res = await saveReportAction(reportId, { blocks } satisfies ReportContent, { title });
      if (res.ok) {
        setDirty(versionRef.current !== v);
        setLastSavedAt(new Date());
        toast.success("تم الحفظ");
        router.refresh();
        then?.();
      } else toast.error(res.error);
    });

  // Silent 30s autosave for DRAFTS only (approved reports fork a new version on save —
  // that must stay an explicit user decision, never a timer's).
  useEffect(() => {
    if (status !== "draft") return;
    const t = setInterval(async () => {
      const s = stateRef.current;
      if (!s.dirty || s.pending) return;
      const v = versionRef.current;
      try {
        const res = await saveReportAction(reportId, { blocks: s.blocks } satisfies ReportContent, { title: s.title });
        if (res.ok) {
          setDirty(versionRef.current !== v);
          setLastSavedAt(new Date());
        }
      } catch { /* transient network failure — the next tick retries */ }
    }, 30_000);
    return () => clearInterval(t);
  }, [status, reportId]);

  // Warn on tab close/refresh while unsaved edits exist.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (stateRef.current.dirty) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  // معاينة must never silently discard edits: drafts save-then-navigate; for an approved
  // report (where saving forks a new draft version) the fork stays an explicit choice —
  // via an in-app dialog, not window.confirm (whose buttons follow the BROWSER locale).
  const [forkConfirmOpen, setForkConfirmOpen] = useState(false);
  const preview = () => {
    const target = `/reports/${reportId}`;
    if (!dirty) { router.push(target); return; }
    if (status === "draft") { save(() => router.push(target)); return; }
    setForkConfirmOpen(true);
  };

  const submit = () =>
    startTransition(async () => {
      const v = versionRef.current;
      const s = await saveReportAction(reportId, { blocks } satisfies ReportContent, { title });
      if (!s.ok) { toast.error(s.error); return; }
      setDirty(versionRef.current !== v);
      const res = await submitReportForReviewAction(reportId);
      if (res.ok) { toast.success("أُرسل للمراجعة"); router.push(`/reports/${reportId}`); }
      else toast.error(res.error);
    });

  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const saveAsTemplate = () => {
    if (!templateName.trim()) { toast.error("أدخل اسم القالب."); return; }
    startTransition(async () => {
      const res = await saveReportAsTemplateAction(reportId, templateName.trim());
      if (res.ok) { toast.success("تم حفظ القالب"); setTemplateOpen(false); setTemplateName(""); }
      else toast.error(res.error);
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
          onChange={(e) => { touch(); setTitle(e.target.value); }}
          placeholder="عنوان التقرير"
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            {dirty ? "تعديلات غير محفوظة" : lastSavedAt ? `آخر حفظ ${lastSavedAt.toLocaleTimeString("ar-SA-u-nu-latn", { hour: "2-digit", minute: "2-digit" })}` : ""}
          </span>
          <button onClick={preview} disabled={pending} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-navy hover:bg-muted disabled:opacity-50">
            <Eye className="h-4 w-4" /> معاينة
          </button>
          <button onClick={() => setTemplateOpen(true)} disabled={pending} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-navy hover:bg-muted disabled:opacity-50">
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

      {/* approved-report preview: saving forks a new draft version — explicit in-app confirmation */}
      <Dialog open={forkConfirmOpen} onOpenChange={setForkConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حفظ نسخة جديدة قبل المعاينة؟</DialogTitle>
            <DialogDescription>
              لديك تعديلات غير محفوظة، وحفظها سيُنشئ نسخة مسودة جديدة من هذا التقرير المعتمد وتتطلّب إعادة الاعتماد.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              disabled={pending}
              onClick={() => { setForkConfirmOpen(false); save(() => router.push(`/reports/${reportId}`)); }}
            >
              حفظ نسخة جديدة ومعاينة
            </Button>
            <Button variant="outline" onClick={() => setForkConfirmOpen(false)}>البقاء في المحرر</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* save-as-template */}
      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>حفظ كقالب</DialogTitle>
            <DialogDescription>يُحفظ ترتيب الكتل ومحتواها الحالي كقالب لإنشاء تقارير جديدة.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="template-name">اسم القالب</Label>
            <Input
              id="template-name"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="مثال: قالب دراسة تربة — فلل سكنية"
              onKeyDown={(e) => { if (e.key === "Enter") saveAsTemplate(); }}
            />
          </div>
          <DialogFooter>
            <Button onClick={saveAsTemplate} disabled={pending}>{pending ? "جارٍ الحفظ…" : "حفظ القالب"}</Button>
            <Button variant="outline" onClick={() => setTemplateOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        {/* Blocks */}
        <div className="space-y-3">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} modifiers={[restrictToVerticalAxis]}>
            <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
              {blocks.map((b) => (
                <SortableBlock key={b.id} block={b} onChange={(nb) => updateBlock(b.id, nb)} onRemove={() => removeBlock(b.id)} tests={tests} boreholes={boreholes} reportId={reportId} />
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
          {reportType === "soil_study" && <GeotechChecklistPanel blocks={blocks} />}
          <AttachmentsPanel reportId={reportId} attachments={attachments} />
        </aside>
      </div>
    </div>
  );
}

function SortableBlock({ block, onChange, onRemove, tests, boreholes, reportId }: { block: Block; onChange: (b: Block) => void; onRemove: () => void; tests: AvailableTest[]; boreholes: AvailableBorehole[]; reportId: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const def = BLOCK_DEFS.find((d) => d.type === block.type);
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="rounded-lg border border-border bg-white">
      <div className="flex items-center justify-between border-b border-border bg-muted/50 px-2 py-1.5">
        <div className="flex items-center gap-2">
          <button {...attributes} {...listeners} className="inline-flex h-7 w-7 items-center justify-center rounded cursor-grab text-muted-foreground hover:text-navy" aria-label="سحب"><GripVertical className="h-4 w-4" /></button>
          <span className="text-xs font-semibold text-navy">{def?.labelAr ?? block.type}</span>
          <span className={`rounded px-1 py-0.5 text-[9px] ${blockClass(block.type) === "computed" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"}`}>{blockClass(block.type) === "computed" ? "محسوب — مقفل" : "حر"}</span>
        </div>
        <button onClick={onRemove} className="inline-flex h-7 w-7 items-center justify-center rounded text-red-500 hover:text-red-700" aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="p-3">
        <BlockEditor block={block} onChange={onChange} tests={tests} boreholes={boreholes} reportId={reportId} />
      </div>
    </div>
  );
}
