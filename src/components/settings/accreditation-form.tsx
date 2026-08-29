"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LetterFooterBand } from "@/components/company/letterhead";
import { AccreditationBlock } from "@/components/company/document-endorsements";
import {
  accreditationClaim, BLOCK_REASON_AR, BODY_LABEL_AR,
  type AccreditationSettings, type ScopeEntry,
} from "@/lib/company/accreditation";
import { BUILT_TEST_KEYS } from "@/lib/tests/registry";
import { riyadhTodayIso } from "@/lib/utils";
import { TEST_KEY_AR, type CompanySettings, type TestKey } from "@/lib/types";
import {
  saveAccreditationIdentityAction, saveAccreditedScopeAction,
  uploadAccreditationSymbolAction, clearAccreditationSymbolAction,
} from "@/lib/actions/accreditation";

/**
 * ‏هويّة المختبر الرسمية — إدخالُها، و**رؤيةُ أثرها قبل حفظه**.
 *
 * ‏**لماذا معاينة حيّة وليس حقولًا فقط:** الطلب كان حرفيًّا «أظهر المكان الذي يظهر فيه
 * ‏وكيف يظهر». وحقلٌ نصّيّ لا يقول ذلك: من يكتب رقمًا لا يعرف أيَقع في الترويسة أم في
 * ‏الذيل، ولا ماذا يحدث إن تركه فارغًا. فالمعاينة تُصيَّر **بالمكوّنات نفسها** التي
 * ‏تُطبع على الورق — لا برسمٍ يحاكيها — فما تراه هنا هو ما يخرج من الطابعة حرفًا بحرف.
 *
 * ‏**والأهمّ: بطاقةُ الحكم.** الادّعاء لا يُطبع إلا إذا أذِن به `accreditationClaim`،
 * ‏وهي دالّةٌ ذات ستّ بوّابات. فبدل أن يحفظ المدير ويطبع ويتساءل لماذا لم يظهر شيء،
 * ‏تُستدعى الدالّة **نفسها** هنا ويُعرض جوابها وسببه. أداةٌ تقول «تمّ» دون أن تُظهر
 * ‏النتيجة تُعلِّم مستخدمَها ألّا يثق بها.
 */

type Settings = Partial<CompanySettings> & AccreditationSettings;

const IDENTITY_FIELDS = [
  "lab_license_no", "lab_license_authority", "aramco_vendor_no",
  "accreditation_body", "accreditation_cert_no", "accreditation_name",
  "accreditation_location", "accreditation_standard",
  "accreditation_valid_from", "accreditation_valid_to", "accreditation_scope_url",
] as const;
type FieldKey = (typeof IDENTITY_FIELDS)[number];

type ScopeDraft = Record<string, { on: boolean; standard: string; valid_from: string; valid_to: string }>;

export function AccreditationForm({ settings, scope }: { settings: Settings | null; scope: ScopeEntry[] }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [form, setForm] = React.useState<Record<FieldKey, string>>(
    () =>
      Object.fromEntries(
        IDENTITY_FIELDS.map((k) => [k, (settings as Record<string, unknown> | null)?.[k] ?? ""]),
      ) as Record<FieldKey, string>,
  );
  const [symbol, setSymbol] = React.useState<string | null>(settings?.accreditation_symbol_url ?? null);
  const [draft, setDraft] = React.useState<ScopeDraft>(() => {
    const d: ScopeDraft = {};
    for (const k of BUILT_TEST_KEYS) {
      const row = scope.find((s) => s.test_key === k);
      d[k] = {
        on: !!row,
        standard: row?.standard ?? "",
        valid_from: row?.valid_from ?? "",
        valid_to: row?.valid_to ?? "",
      };
    }
    return d;
  });

  const set = (k: FieldKey, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setScope = (k: string, patch: Partial<ScopeDraft[string]>) =>
    setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch } }));

  /** ‏حالةُ الإعدادات كما ستكون بعد الحفظ — المعاينة تعرض المستقبل لا الماضي. */
  const live: AccreditationSettings = {
    ...Object.fromEntries(IDENTITY_FIELDS.map((k) => [k, form[k] || null])),
    accreditation_symbol_url: symbol,
  };
  const liveScope: ScopeEntry[] = Object.entries(draft)
    .filter(([, v]) => v.on)
    .map(([test_key, v]) => ({
      test_key,
      standard: v.standard || null,
      valid_from: v.valid_from || null,
      valid_to: v.valid_to || null,
    }));

  // ‏الحكم يُحسب لكل الفحوص المبنيّة وبتاريخ اليوم — أي: «لو أصدرتَ اليوم وثيقةً تضمّ
  // ‏كل فحوصك، ماذا كان سيُطبع؟». وهو أوضح سؤالٍ عمليّ يملكه المدير.
  // ‏`riyadhTodayIso` لا `new Date()`: هذا مكوّنٌ عميلٌ، فالساعة ساعةُ الجهاز —
  // ‏وجهازٌ مضبوطٌ على UTC أو موظّفٌ مسافر يُدخِل تاريخَ يومٍ آخر. وتوحيدُ
  // ‏المصدر يجعل «اليوم» واحدًا في المتصفّح والخادم والقاعدة.
  const today = riyadhTodayIso();
  const claim = accreditationClaim(live, liveScope, [...BUILT_TEST_KEYS], today);
  const oneInScope = liveScope[0]?.test_key ?? null;
  const claimOne = oneInScope ? accreditationClaim(live, liveScope, [oneInScope], today) : claim;

  const previewCompany: Partial<CompanySettings> = {
    ...(settings ?? {}),
    lab_license_no: form.lab_license_no || null,
    cr_number: settings?.cr_number ?? null,
  };

  function saveIdentity() {
    start(async () => {
      const res = await saveAccreditationIdentityAction(
        Object.fromEntries(IDENTITY_FIELDS.map((k) => [k, form[k] || null])) as never,
      );
      if (res.ok) { toast.success("حُفظت بيانات الترخيص والاعتماد"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  function saveScope() {
    start(async () => {
      const res = await saveAccreditedScopeAction(
        Object.entries(draft).filter(([, v]) => v.on).map(([test_key, v]) => ({
          test_key, standard: v.standard || null, valid_from: v.valid_from || null, valid_to: v.valid_to || null,
        })),
      );
      if (res.ok) { toast.success("حُفظ نطاق الاعتماد"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  async function onSymbolPick(file: File | null) {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const res = await uploadAccreditationSymbolAction(fd);
      if (res.ok) { toast.success("رُفع رمز الاعتماد"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* ————— ما سيُطبع فعلًا ————— */}
      <Card>
        <CardHeader>
          <CardTitle>ما الذي سيُطبع؟ — معاينة حيّة</CardTitle>
          <p className="text-sm text-muted-foreground">
            هذه ليست رسمًا توضيحيًّا: تُصيَّر بالمكوّنات نفسها التي تُطبع على الورق. وأيّ حقلٍ
            تتركه فارغًا <span className="font-semibold text-navy">يختفي سطرُه بالكامل</span> —
            ولا يُملأ بقيمةٍ افتراضية أبدًا.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold text-navy">
              ١) شريط الترويسة السفليّ — يتكرّر على <span className="underline">كل صفحة</span> من كل وثيقة
            </p>
            <div className="overflow-x-auto rounded-md border border-border bg-white p-2">
              <div className="w-[794px]">
                <LetterFooterBand company={previewCompany} endorsed={false} docRef="JPR-CERT-2026-00001" />
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              يظهر فيه: السجل التجاري ورقم ترخيص المختبر، في السطر الأصغر أسفل الهاتف والموقع.
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-navy">
              ٢) كتلة الاعتماد — في ذيل الوثيقة، <span className="underline">مرّةً واحدة</span> قبل «نهاية التقرير»
            </p>
            <div className="rounded-md border border-border bg-white p-3">
              {claimOne.ok ? (
                <AccreditationBlock claim={claimOne} />
              ) : (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  لا تُطبع كتلة اعتماد على أيّ وثيقة الآن.
                </p>
              )}
            </div>
          </div>

          {/* ‏بطاقة الحكم — الدالّة نفسها التي تحرس الطباعة، لا نسخة منها. */}
          <div className={`rounded-md border p-3 text-sm ${claim.ok ? "border-green-200 bg-green-50" : "border-orange-200 bg-orange-50"}`}>
            {claim.ok ? (
              <>
                <p className="font-semibold text-green-800">
                  ✓ سيُطبع الاعتماد على الوثائق التي تحمل فحوصًا داخل النطاق.
                </p>
                <p className="mt-1 text-xs text-green-900">
                  داخل النطاق: {claim.inScope.map((k) => TEST_KEY_AR[k as TestKey] ?? k).join(" · ") || "—"}
                </p>
                {claim.outOfScope.length > 0 && (
                  <p className="mt-1 text-xs text-orange-900">
                    وسيُطبع تمييزٌ صريح لِما خارج النطاق:{" "}
                    {claim.outOfScope.map((k) => TEST_KEY_AR[k as TestKey] ?? k).join(" · ")}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="font-semibold text-orange-900">لن يُطبع أي ادّعاء اعتماد — والسبب:</p>
                <p className="mt-1 text-xs text-orange-900">{BLOCK_REASON_AR[claim.reason]}</p>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ————— الترخيص ————— */}
      <Card>
        <CardHeader>
          <CardTitle>ترخيص المختبر والاعتمادات التشغيلية</CardTitle>
          <p className="text-sm text-muted-foreground">
            رخصة المزاولة شيء، وشهادة الاعتماد شيء آخر — ولكلٍّ حقلُه وموضعُه على الورق.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="رقم رخصة مزاولة المختبر" hint="يُطبع في شريط الترويسة على كل صفحة، بعد السجل التجاري. يطلبه مراجع «بلدي».">
            <Input dir="ltr" value={form.lab_license_no} onChange={(e) => set("lab_license_no", e.target.value)} />
          </Field>
          <Field label="الجهة المُصدِرة للرخصة" hint="مثال: أمانة المنطقة الشرقية.">
            <Input value={form.lab_license_authority} onChange={(e) => set("lab_license_authority", e.target.value)} />
          </Field>
          <Field
            label="رقم اعتماد المختبر لدى أرامكو السعودية"
            hint="‏SAES-A-114 §5.1.2 يشترط أن تُجرى فحوص القبول لدى «Saudi Aramco-approved independent testing agency»."
          >
            <Input dir="ltr" value={form.aramco_vendor_no} onChange={(e) => set("aramco_vendor_no", e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      {/* ————— الاعتماد ————— */}
      <Card>
        <CardHeader>
          <CardTitle>شهادة الاعتماد (ISO/IEC 17025)</CardTitle>
          <p className="text-sm text-muted-foreground">
            انقل هذه القيم من <span className="font-semibold text-navy">وثيقة نطاق الاعتماد</span> نفسها،
            لا من الذاكرة. القواعد تشترط تطابق الاسم والموقع والرقم مع ما فيها.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="جهة الاعتماد">
            <select
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={form.accreditation_body}
              onChange={(e) => set("accreditation_body", e.target.value)}
            >
              <option value="">— بدون —</option>
              <option value="gac">{BODY_LABEL_AR.gac}</option>
              <option value="sac">{BODY_LABEL_AR.sac}</option>
            </select>
          </Field>
          <Field label="رقم شهادة الاعتماد" hint="إلزاميّ: القواعد تمنع ذكر الاعتماد بغير رقمه.">
            <Input dir="ltr" value={form.accreditation_cert_no} onChange={(e) => set("accreditation_cert_no", e.target.value)} />
          </Field>
          <Field label="الاسم كما في وثيقة النطاق" hint="قد يخالف الاسم التجاري في الترويسة — يُطبع حينها.">
            <Input value={form.accreditation_name} onChange={(e) => set("accreditation_name", e.target.value)} />
          </Field>
          <Field label="الموقع المعتمَد" hint="الموقع المذكور في الوثيقة. الاعتماد لموقعٍ بعينه لا للشركة كلها.">
            <Input value={form.accreditation_location} onChange={(e) => set("accreditation_location", e.target.value)} />
          </Field>
          <Field label="المواصفة" hint="مثال: ISO/IEC 17025:2017">
            <Input dir="ltr" value={form.accreditation_standard} onChange={(e) => set("accreditation_standard", e.target.value)} />
          </Field>
          <Field label="رابط وثيقة النطاق (اختياري)">
            <Input dir="ltr" value={form.accreditation_scope_url} onChange={(e) => set("accreditation_scope_url", e.target.value)} />
          </Field>
          <Field label="سريان من">
            <Input type="date" dir="ltr" value={form.accreditation_valid_from} onChange={(e) => set("accreditation_valid_from", e.target.value)} />
          </Field>
          <Field label="سريان حتى" hint="إلزاميّ: بدونه لا يُثبت السريان يوم الفحص، فلا يُطبع شيء.">
            <Input type="date" dir="ltr" value={form.accreditation_valid_to} onChange={(e) => set("accreditation_valid_to", e.target.value)} />
          </Field>

          <div className="sm:col-span-2">
            <Label className="text-xs text-muted-foreground">رمز الاعتماد</Label>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              {symbol ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={symbol} alt="رمز الاعتماد المرفوع" className="h-12 w-auto rounded border border-border bg-white p-1" />
              ) : (
                <span className="text-xs text-muted-foreground">لا رمز مرفوع.</span>
              )}
              <input
                type="file"
                accept="image/png,image/webp,image/jpeg"
                className="text-xs"
                onChange={(e) => onSymbolPick(e.target.files?.[0] ?? null)}
              />
              {symbol && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => start(async () => {
                    const r = await clearAccreditationSymbolAction();
                    if (r.ok) { setSymbol(null); toast.success("أُزيل الرمز"); router.refresh(); } else toast.error(r.error);
                  })}
                >
                  إزالة
                </Button>
              )}
            </div>
            {/* ‏هذا التحذير هو كل ما يملكه الكود: لا يستطيع تمييز رمزٍ أصليّ من رسمٍ مطابق. */}
            <p className="mt-1.5 rounded bg-orange-50 px-2 py-1.5 text-[11px] leading-5 text-orange-900">
              ⚠️ ارفع <span className="font-semibold">ملفّ الرمز كما أرسلته الجهة</span> فقط.
              قواعد GAC (‏TN 6.0 §4.2) تمنع استنساخ الرمز أو إعادة رسمه، والنظام لا يستطيع
              التمييز — المسؤولية على من يرفع.
            </p>
          </div>
        </CardContent>
        <CardContent>
          <Button onClick={saveIdentity} disabled={pending} variant="gold">حفظ بيانات الترخيص والاعتماد</Button>
        </CardContent>
      </Card>

      {/* ————— النطاق ————— */}
      <Card>
        <CardHeader>
          <CardTitle>نطاق الاعتماد — أيّ الفحوص مشمولة؟</CardTitle>
          <p className="text-sm text-muted-foreground">
            الاعتماد ليس صفةً للمختبر بل لطرقٍ بعينها. فحصٌ غير مُعلَّم هنا يُطبع على وثيقته
            <span className="font-semibold text-navy"> تمييزٌ صريح بأنه خارج النطاق</span>،
            وهو ما تشترطه القواعد حين تجتمع فحوصٌ معتمدة وغير معتمدة في تقرير واحد.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {BUILT_TEST_KEYS.map((k) => {
            const row = draft[k];
            return (
              <div key={k} className="grid items-center gap-2 rounded-md border border-border/60 p-2 sm:grid-cols-[auto_1fr_1fr_9rem_9rem]">
                <label className="-my-1 flex items-center gap-2 py-1 text-sm font-medium text-navy">
                  <input type="checkbox" checked={row.on} onChange={(e) => setScope(k, { on: e.target.checked })} />
                  <span className="min-w-28">{TEST_KEY_AR[k] ?? k}</span>
                </label>
                <Input
                  dir="ltr" placeholder="الطريقة كما في الوثيقة (ASTM …)" disabled={!row.on}
                  value={row.standard} onChange={(e) => setScope(k, { standard: e.target.value })}
                />
                <span className="hidden sm:block" />
                <Input type="date" dir="ltr" disabled={!row.on} value={row.valid_from} onChange={(e) => setScope(k, { valid_from: e.target.value })} />
                <Input type="date" dir="ltr" disabled={!row.on} value={row.valid_to} onChange={(e) => setScope(k, { valid_to: e.target.value })} />
              </div>
            );
          })}
          <p className="text-[11px] text-muted-foreground">
            اترك التاريخين فارغين ليتبع الفحصُ مدّةَ الشهادة نفسها. والحفظ يستبدل القائمة كاملةً:
            ما تُلغي تعليمه يُحذف من النطاق فورًا.
          </p>
          <div>
            <Button onClick={saveScope} disabled={pending} variant="gold">حفظ النطاق</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}
