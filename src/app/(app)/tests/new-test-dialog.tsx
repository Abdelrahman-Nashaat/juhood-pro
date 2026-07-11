"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { TEST_KEY_AR, SAMPLE_TYPE_AR, type TestKey, type SampleType } from "@/lib/types";
import { BUILT_TEST_KEYS } from "@/lib/tests/registry";
import { createTestAction } from "@/lib/actions/tests";
import { createSampleAction } from "@/lib/actions/samples";

type Req = { id: string; label: string };
type Smp = { id: string; code: string; request_id: string | null; sample_type: SampleType };

export function NewTestDialog({ requests, samples }: { requests: Req[]; samples: Smp[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [testKey, setTestKey] = React.useState<TestKey | "">("");
  const [requestId, setRequestId] = React.useState("");
  const [sampleMode, setSampleMode] = React.useState<"existing" | "new">("new");
  const [sampleId, setSampleId] = React.useState("");
  const [sampleType, setSampleType] = React.useState<SampleType>("disturbed");

  const reqSamples = samples.filter((s) => !requestId || s.request_id === requestId);
  // Sample creation and test creation are two calls. If the second fails, remember the sample we
  // already registered so a retry attaches to it instead of minting a duplicate chain-of-custody row.
  const createdSample = React.useRef<{ sid: string; key: string } | null>(null);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!testKey) { toast.error("اختر نوع الاختبار"); return; }
    const fd = new FormData(e.currentTarget);
    const description = String(fd.get("description") ?? "");
    start(async () => {
      let sid: string | null = sampleMode === "existing" ? sampleId || null : null;
      if (sampleMode === "new") {
        const key = JSON.stringify({ requestId, sampleType, description });
        if (createdSample.current?.key === key) {
          sid = createdSample.current.sid;
        } else {
          const s = await createSampleAction({ request_id: requestId || null, sample_type: sampleType, description });
          if (!s.ok) { toast.error(s.error); return; }
          sid = s.id ?? null;
          if (sid) createdSample.current = { sid, key };
        }
      }
      const res = await createTestAction({ test_key: testKey, sample_id: sid, request_id: requestId || null });
      if (res.ok && res.id) {
        createdSample.current = null;
        toast.success("تم إنشاء الاختبار");
        setOpen(false);
        router.push(`/tests/${res.id}`);
      } else if (!res.ok) {
        toast.error(sampleMode === "new" && sid ? `${res.error} — سُجّلت العينة؛ أعد المحاولة وسيرتبط الاختبار بها دون تكرار.` : res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="gold"><Plus className="h-4 w-4" /> اختبار جديد</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>اختبار جديد</DialogTitle>
          <DialogDescription>اختر نوع الاختبار والعينة المرتبطة به.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-4">
          <div className="flex flex-col gap-1.5">
            <Label>نوع الاختبار *</Label>
            <Select value={testKey} onValueChange={(v) => setTestKey(v as TestKey)}>
              <SelectTrigger><SelectValue placeholder="اختر النوع" /></SelectTrigger>
              <SelectContent>
                {BUILT_TEST_KEYS.map((k) => <SelectItem key={k} value={k}>{TEST_KEY_AR[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>الطلب</Label>
            <Select value={requestId} onValueChange={(v) => { setRequestId(v); setSampleId(""); }}>
              <SelectTrigger><SelectValue placeholder="بدون ربط بطلب" /></SelectTrigger>
              <SelectContent>
                {requests.map((r) => <SelectItem key={r.id} value={r.id}>{r.label || r.id}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2 text-sm">
            <button type="button" onClick={() => setSampleMode("new")} className={`rounded-lg border px-3 py-1.5 ${sampleMode === "new" ? "border-gold bg-gold/10 text-navy" : "border-border text-muted-foreground"}`}>عيّنة جديدة</button>
            <button type="button" onClick={() => setSampleMode("existing")} className={`rounded-lg border px-3 py-1.5 ${sampleMode === "existing" ? "border-gold bg-gold/10 text-navy" : "border-border text-muted-foreground"}`}>عيّنة موجودة</button>
          </div>

          {sampleMode === "new" ? (
            <>
              <div className="flex flex-col gap-1.5">
                <Label>نوع العينة</Label>
                <Select value={sampleType} onValueChange={(v) => setSampleType(v as SampleType)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SAMPLE_TYPE_AR) as SampleType[]).map((t) => <SelectItem key={t} value={t}>{SAMPLE_TYPE_AR[t]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="description">وصف العينة</Label>
                <Input id="description" name="description" placeholder="مثال: تربة طبيعية على عمق 1.5م" />
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label>العينة</Label>
              <Select value={sampleId} onValueChange={setSampleId}>
                <SelectTrigger><SelectValue placeholder={reqSamples.length ? "اختر العينة" : "لا توجد عينات لهذا الطلب"} /></SelectTrigger>
                <SelectContent>
                  {reqSamples.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} — {SAMPLE_TYPE_AR[s.sample_type]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter>
            <Button type="submit" disabled={pending || !testKey}>{pending ? "جارٍ الإنشاء…" : "إنشاء"}</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
