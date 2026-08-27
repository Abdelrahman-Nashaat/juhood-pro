"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Handshake, Pencil, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setClientAgreementAction } from "@/lib/actions/clients";
import { formatSAR } from "@/lib/utils";

/**
 * ‏**المبلغ المتّفق عليه مع العميل** — طلبُ المالك عبر واتساب نصًّا: «عند إضافة العميل
 * ‏يُدخَل معه المبلغ، والمبلغ يظهر **للمحاسب فقط**، ويتتبّع النظام الدفعات وعدد الأقساط».
 *
 * ‏كان الموجود نصفَه: الفواتيرُ والدفعاتُ والأقساط مبنيّة، لكن **ما اتُّفق عليه** لا مكان
 * ‏له — فيعرف المحاسبُ ما فُوتِر ولا يعرف ما بقي من العقد.
 *
 * ‏والإخفاءُ ليس هنا: صفوفُ `client_agreements` محكومةٌ بـRLS على `finance.view`، فالفنيّ
 * ‏لا يراها ولو استدعى الـAPI مباشرةً. هذه البطاقة تعرض ما سمحت به القاعدة، لا تحجب.
 */

type Agreement = {
  agreed_amount: number;
  installments_count: number | null;
  notes: string | null;
} | null;

/*
 * ‏مُنسِّقُ المال **واحدٌ في التطبيق كلّه** (`formatSAR`). كنتُ كتبتُ هنا `Intl` بلغة
 * `ar-SA` ‏فخرجت الأرقام هندية «٤٥٬٥٦١» فوق بطاقاتٍ تعرض «45,561.00» في الشاشة نفسها.
 * ‏رأيتُه في لقطة، لا في اختبار: لا شيء في المجموعة يقارن شكلَ رقمٍ بشكل جاره.
 */

export function ClientAgreementCard({
  clientId, agreement, invoicedTotal, paidTotal, canManage,
}: {
  clientId: string;
  agreement: Agreement;
  /** ‏مجموعُ ما فُوتِر فعلًا — ليُقرأ الفارق بلا حساب ذهنيّ. */
  invoicedTotal: number;
  paidTotal: number;
  canManage: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [amount, setAmount] = React.useState(agreement ? String(agreement.agreed_amount) : "");
  const [count, setCount] = React.useState(agreement?.installments_count ? String(agreement.installments_count) : "");
  const [notes, setNotes] = React.useState(agreement?.notes ?? "");

  const save = (clear: boolean) => {
    const n = clear ? null : Number(amount.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
    if (!clear && (n == null || !Number.isFinite(n))) { toast.error("اكتب مبلغًا رقميًّا"); return; }
    const inst = count.trim() === "" ? null : Number(count);
    start(async () => {
      const res = await setClientAgreementAction(clientId, {
        agreed_amount: n,
        installments_count: clear ? null : inst,
        notes: clear ? "" : notes,
      });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(clear ? "أُلغي المبلغ المتّفق عليه" : "حُفظ المبلغ المتّفق عليه");
      setEditing(false);
      router.refresh();
    });
  };

  const remaining = agreement ? agreement.agreed_amount - paidTotal : null;
  const uninvoiced = agreement ? agreement.agreed_amount - invoicedTotal : null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Handshake className="h-4 w-4 text-gold-600" aria-hidden />
          المبلغ المتّفق عليه
        </CardTitle>
        {canManage && !editing && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-3.5 w-3.5" /> {agreement ? "تعديل" : "إضافة"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {editing ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="agr-amount">المبلغ (ريال)</Label>
                <Input id="agr-amount" inputMode="decimal" dir="ltr" value={amount}
                  onChange={(e) => setAmount(e.target.value)} disabled={pending} placeholder="مثال: 45000" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="agr-count">عدد الأقساط (اختياري)</Label>
                <Input id="agr-count" inputMode="numeric" dir="ltr" value={count}
                  onChange={(e) => setCount(e.target.value)} disabled={pending} placeholder="دفعة واحدة إن تُرك فارغًا" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="agr-notes">ملاحظة (اختياري)</Label>
              <Input id="agr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={pending}
                placeholder="مرجع العقد أو شروط الدفع" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => save(false)} disabled={pending}>حفظ</Button>
              <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={pending}>إلغاء</Button>
              {agreement && (
                <Button type="button" variant="outline" className="ms-auto text-destructive" onClick={() => save(true)} disabled={pending}>
                  <X className="h-3.5 w-3.5" /> حذف المبلغ
                </Button>
              )}
            </div>
          </>
        ) : agreement ? (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Figure label="المتّفق عليه" value={formatSAR(agreement.agreed_amount)} tone="text-navy" />
              <Figure label="المُفوتَر" value={formatSAR(invoicedTotal)} tone="text-navy" />
              <Figure label="المحصَّل" value={formatSAR(paidTotal)} tone="text-emerald-700" />
              <Figure
                label="المتبقّي على العميل"
                value={formatSAR(remaining ?? 0)}
                tone={(remaining ?? 0) > 0 ? "text-amber-700" : "text-emerald-700"}
              />
            </div>
            {agreement.installments_count != null && (
              <p className="text-sm text-muted-foreground">
                عدد الأقساط المتّفق عليه: <b className="text-navy">{agreement.installments_count}</b>
              </p>
            )}
            {/* ‏فارقٌ يُقال ولا يُترك ليُكتشف: عملٌ اتُّفق عليه ولم تُفتح له فاتورة. */}
            {uninvoiced != null && Math.abs(uninvoiced) >= 0.01 && (
              <p className={`rounded-md border px-3 py-2 text-xs ${uninvoiced > 0 ? "border-amber-300 bg-amber-50 text-amber-900" : "border-blue-300 bg-blue-50 text-blue-900"}`}>
                {uninvoiced > 0
                  ? `لم تُفتح فاتورة بـ${formatSAR(uninvoiced)} من المبلغ المتّفق عليه.`
                  : `المُفوتَر يزيد على المتّفق عليه بـ${formatSAR(-uninvoiced)} — راجع الاتفاق أو الفواتير.`}
              </p>
            )}
            {agreement.notes && <p className="text-sm text-muted-foreground">{agreement.notes}</p>}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            لم يُسجَّل مبلغٌ متّفق عليه لهذا العميل.
            {canManage ? " أضِفه ليقارنه النظام بالمُفوتَر والمحصَّل." : ""}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 font-display text-lg font-bold ${tone}`} dir="ltr">{value}</p>
    </div>
  );
}
