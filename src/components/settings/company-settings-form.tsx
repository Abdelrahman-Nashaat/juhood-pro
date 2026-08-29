"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveCompanySettingsAction, uploadCompanyLogoAction, clearCompanyLogoAction, type CompanySettingsInput } from "@/lib/actions/zatca";
import { uploadCompanyStampAction, clearCompanyStampAction } from "@/lib/actions/company";
import { STAMP_ALT_AR } from "@/lib/company/stamp";

type CompanySettings = {
  name_ar: string | null; name_en: string | null; vat_number: string | null; cr_number: string | null;
  building_no: string | null; street: string | null; district: string | null; city: string | null;
  postal_code: string | null; additional_no: string | null; zatca_industry: string | null;
  phone: string | null; email: string | null; website: string | null;
  slogan_ar: string | null; report_footer_ar: string | null; logo_url: string | null; stamp_url: string | null;
};

const FIELDS = ["name_ar","name_en","vat_number","cr_number","building_no","street","district","city","postal_code","additional_no","zatca_industry","phone","email","website","slogan_ar","report_footer_ar"] as const;
type FieldKey = (typeof FIELDS)[number];

export function CompanySettingsForm({ settings }: { settings: CompanySettings | null }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [form, setForm] = React.useState<Record<FieldKey, string>>(
    () => Object.fromEntries(FIELDS.map((k) => [k, settings?.[k] ?? ""])) as Record<FieldKey, string>,
  );
  const set = (k: FieldKey, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function submit() {
    start(async () => {
      const res = await saveCompanySettingsAction(form as unknown as CompanySettingsInput);
      if (res.ok) { toast.success("تم حفظ إعدادات الشركة"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  const vatOk = /^3\d{13}3$/.test(form.vat_number.trim());

  return (
    <Card>
      <CardHeader>
        <CardTitle>بيانات الشركة والعنوان الوطني</CardTitle>
        <p className="text-sm text-muted-foreground">تُستخدم في الفاتورة الضريبية وفي ملف UBL المرسَل لهيئة الزكاة والضريبة — يجب أن تكون مكتملة قبل التفعيل.</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <Section title="التعريف">
          <Field label="اسم الشركة (عربي)"><Input value={form.name_ar} onChange={(e) => set("name_ar", e.target.value)} /></Field>
          <Field label="اسم الشركة (إنجليزي)"><Input dir="ltr" value={form.name_en} onChange={(e) => set("name_en", e.target.value)} /></Field>
          <Field label="الرقم الضريبي (15 رقمًا)" hint={form.vat_number && !vatOk ? "يجب أن يبدأ وينتهي بالرقم 3 وطوله 15" : undefined}>
            <Input dir="ltr" value={form.vat_number} onChange={(e) => set("vat_number", e.target.value)} className={form.vat_number && !vatOk ? "border-destructive" : undefined} />
          </Field>
          <Field label="السجل التجاري"><Input dir="ltr" value={form.cr_number} onChange={(e) => set("cr_number", e.target.value)} /></Field>
          {/* ‏كان هنا حقلٌ واحد «رقم ترخيص/اعتماد المختبر» يخلط شيئين مختلفين: رخصةَ
              ‏المزاولة وشهادةَ الاعتماد. وقد فُصلا إلى صفحةٍ خاصّة بقواعدهما وتواريخ
              ‏سريانهما ونطاقهما — لأن قيمةً خاطئة هناك تُنتج ادّعاءً كاذبًا على وثيقة
              ‏رسمية، وخلطُها بحقل الهاتف يجعلها تُملأ بنفس خفّته. */}
          <div className="flex flex-col justify-end gap-1.5 sm:col-span-2">
            <Link href="/settings/accreditation" className="-my-1 inline-flex w-fit items-center gap-1.5 py-1 text-sm font-medium text-navy underline underline-offset-4 hover:text-gold-600">
              الترخيص والاعتماد ونطاقه ←
            </Link>
            <p className="text-[11px] text-muted-foreground">رقم رخصة المختبر · اعتماد GAC/‏SAC ورمزه ونطاقه · رقم أرامكو — ومعاينة حيّة لمكان ظهور كلٍّ منها.</p>
          </div>
          <Field label="النشاط (Industry)"><Input value={form.zatca_industry} onChange={(e) => set("zatca_industry", e.target.value)} /></Field>
        </Section>

        <Section title="العنوان الوطني الموحّد">
          <Field label="رقم المبنى"><Input dir="ltr" value={form.building_no} onChange={(e) => set("building_no", e.target.value)} /></Field>
          <Field label="الشارع"><Input value={form.street} onChange={(e) => set("street", e.target.value)} /></Field>
          <Field label="الحي"><Input value={form.district} onChange={(e) => set("district", e.target.value)} /></Field>
          <Field label="المدينة"><Input value={form.city} onChange={(e) => set("city", e.target.value)} /></Field>
          <Field label="الرمز البريدي"><Input dir="ltr" value={form.postal_code} onChange={(e) => set("postal_code", e.target.value)} /></Field>
          <Field label="الرقم الإضافي"><Input dir="ltr" value={form.additional_no} onChange={(e) => set("additional_no", e.target.value)} /></Field>
        </Section>

        <Section title="التواصل">
          <Field label="الهاتف"><Input dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="البريد الإلكتروني"><Input dir="ltr" value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="الموقع الإلكتروني"><Input dir="ltr" value={form.website} onChange={(e) => set("website", e.target.value)} /></Field>
        </Section>

        <Section title="الهوية والتقارير (تظهر في التقارير والشهادات والفواتير)">
          <Field label="الشعار النصي (السلوقان)"><Input value={form.slogan_ar} onChange={(e) => set("slogan_ar", e.target.value)} placeholder="جودة نختبرها.. وثقة نبني عليها" /></Field>
          <Field label="تذييل التقارير" hint={undefined}>
            <Input value={form.report_footer_ar} onChange={(e) => set("report_footer_ar", e.target.value)} placeholder="نص يظهر أسفل كل تقرير مطبوع (اختياري)" />
          </Field>
        </Section>

        <LogoUploader current={settings?.logo_url ?? null} />

        <StampUploader current={settings?.stamp_url ?? null} />

        <Button onClick={submit} disabled={pending || !form.name_ar.trim()} className="self-start">
          {pending ? "جارٍ الحفظ…" : "حفظ الإعدادات"}
        </Button>
      </CardContent>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-navy">{title}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-destructive">{hint}</p>}
    </div>
  );
}

/** Company logo: preview + upload (≤300KB PNG/JPG/WebP → stored as data URI) + reset to default. */
function LogoUploader({ current }: { current: string | null }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onFile = (file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const res = await uploadCompanyLogoAction(fd);
      if (res.ok) { toast.success("تم تحديث الشعار"); router.refresh(); }
      else toast.error(res.error);
      if (inputRef.current) inputRef.current.value = "";
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-navy">شعار الشركة</p>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current ?? "/logo.png"} alt="شعار الشركة الحالي" className="h-16 w-16 rounded-xl border border-border object-cover" />
        <div className="flex flex-col gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="text-sm"
            aria-label="رفع شعار جديد"
            disabled={pending}
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
          <p className="text-xs text-muted-foreground">PNG / JPG / WebP حتى 300KB — يُستخدم في كل التقارير والشهادات والفواتير.</p>
          {current && (
            <button
              type="button"
              disabled={pending}
              /* ‏٢٤×٢٤ حدًّا أدنى (WCAG 2.5.8): كان ٤٩×١٦ فأمسكته الكنسة أوّلَ تشغيلٍ بعد
                 ‏تثبيت الختم — الزرّ لا يُصيَّر إلّا حين توجد صورة، فلم يُكنَس قبل اليوم قطّ.
                 ‏والشعارُ أخوه: نفس المقاس، ونفس العيب لو رُفعت صورةٌ له. */
              className="-mx-1 self-start rounded px-1 py-1.5 text-xs text-destructive hover:underline"
              onClick={() => start(async () => {
                const res = await clearCompanyLogoAction();
                if (res.ok) { toast.success("عاد الشعار الافتراضي"); router.refresh(); }
                else toast.error(res.error);
              })}
            >
              إزالة الشعار المخصّص (العودة للافتراضي)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * ‏ختم الشركة الرسمي: رفع الصورة الحقيقية وإزالتها.
 *
 * ‏لا صورة افتراضية ولا إطار «مكان الختم» — الحالة الفارغة تقول صراحةً إن الوثائق
 * ‏تُطبع بلا ختم، لأن الختم علامة قانونية تُصوَّر من الأصل ولا تُصنع برمجيًّا. وهو
 * ‏الفرق عن الشعار أعلاه: للشعار بديلٌ افتراضي، وللختم لا بديل.
 */
function StampUploader({ current }: { current: string | null }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onFile = (file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const res = await uploadCompanyStampAction(fd);
      if (res.ok) { toast.success("تم رفع ختم الشركة — سيظهر على الوثائق المعتمدة"); router.refresh(); }
      else toast.error(res.error);
      if (inputRef.current) inputRef.current.value = "";
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-navy">ختم الشركة الرسمي</p>
      <div className="flex flex-wrap items-center gap-4">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt={STAMP_ALT_AR} className="h-20 w-20 rounded-lg border border-border bg-white object-contain p-1" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed border-border text-center text-[10px] leading-tight text-muted-foreground">
            لا يوجد ختم
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="text-sm"
            aria-label="رفع صورة ختم الشركة"
            disabled={pending}
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
          <p className="text-xs text-muted-foreground">
            PNG / WebP / JPG حتى 300KB — يُفضَّل PNG بخلفية شفافة. يظهر أسفل يسار{" "}
            <b>الوثائق المعتمدة وحدها</b>: التقارير والكشوف بعد الاعتماد، والشهادات السارية.
          </p>
          {!current && (
            <p className="text-xs text-orange-600">
              لم يُرفع ختم بعد — تُطبع الوثائق بلا ختم. الختم علامة رسمية تُصوَّر من الأصل ولا تُنشأ برمجيًّا.
            </p>
          )}
          {current && (
            <button
              type="button"
              disabled={pending}
              /* ‏٢٤×٢٤ حدًّا أدنى (WCAG 2.5.8): كان ٤٩×١٦ فأمسكته الكنسة أوّلَ تشغيلٍ بعد
                 ‏تثبيت الختم — الزرّ لا يُصيَّر إلّا حين توجد صورة، فلم يُكنَس قبل اليوم قطّ.
                 ‏والشعارُ أخوه: نفس المقاس، ونفس العيب لو رُفعت صورةٌ له. */
              className="-mx-1 self-start rounded px-1 py-1.5 text-xs text-destructive hover:underline"
              onClick={() => start(async () => {
                const res = await clearCompanyStampAction();
                if (res.ok) { toast.success("أُزيل الختم — تُطبع الوثائق بلا ختم"); router.refresh(); }
                else toast.error(res.error);
              })}
            >
              إزالة الختم
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
