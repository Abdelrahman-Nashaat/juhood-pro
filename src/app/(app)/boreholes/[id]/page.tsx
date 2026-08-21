import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/utils";
import {
  SAMPLE_TYPE_AR, TEST_KEY_AR, TEST_STATUS_AR, TEST_STATUS_TONE,
  type SampleType, type TestKey, type TestStatus,
} from "@/lib/types";
import type { SptIntervalResult } from "@/lib/tests/spt";
import { BoreholeForm, type BoreholeRow, type ProjectOption } from "../borehole-form";
import { StrataEditor, type Stratum } from "./strata-editor";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("boreholes").select("code").eq("id", id).maybeSingle();
  return { title: pageTitle("جسّة", data?.code) };
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-navy">{value ?? "—"}</p>
    </div>
  );
}

export default async function BoreholePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("projects.manage") ?? false;

  const supabase = await createClient();
  const { data: borehole } = await supabase
    .from("boreholes")
    .select("*, projects(id, name_ar, code, clients(id, name_ar))")
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (!borehole) notFound();

  const [{ data: strata }, { data: samples }, { data: tests }, { data: projectRows }] = await Promise.all([
    supabase.from("borehole_strata").select("*").eq("borehole_id", id).is("deleted_at", null).order("depth_from"),
    supabase.from("samples").select("id, code, sample_type, depth_from, depth_to, description")
      .eq("borehole_id", id).is("deleted_at", null).order("depth_from"),
    supabase.from("tests").select("id, test_key, status, standard, computed, performed_date")
      .eq("borehole_id", id).is("deleted_at", null).order("created_at"),
    supabase.from("projects").select("id, name_ar, code").is("deleted_at", null),
  ]);

  const projects = (projectRows ?? []) as ProjectOption[];
  const sptTest = tests?.find((t) => t.test_key === "spt");
  const sptIntervals = ((sptTest?.computed as { intervals?: SptIntervalResult[] } | null)?.intervals ?? []) as SptIntervalResult[];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`الجسّة ${borehole.code}`}
        description={borehole.projects ? `${borehole.projects.name_ar}${borehole.projects.clients ? ` — ${borehole.projects.clients.name_ar}` : ""}` : undefined}
        backHref="/boreholes"
        backLabel="الجسّات"
      >
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/boreholes/${id}/log`}><Printer className="h-4 w-4" /> طباعة سجلّ الجسّة</Link>
          </Button>
          {canManage && (
            <BoreholeForm
              mode="edit"
              borehole={borehole as unknown as BoreholeRow}
              projects={projects}
              trigger={<Button size="sm" variant="outline"><Pencil className="h-4 w-4" /> تعديل</Button>}
            />
          )}
        </div>
      </PageHeader>

      <Card>
        <CardHeader><CardTitle>بيانات الحفر</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {/*
            ‏`-my-1.5 … py-1.5`: سطرُ نصٍّ واحد ارتفاعه ١٩px، ودون ٢٤ في WCAG 2.5.8. الحشوة
            ‏تكبّر **هدف اللمس** والهامش السالب يلغي أثرها في التخطيط — فلا يتحرّك شيء بصريًّا.
            ‏(نفس النمط المستعمل في `/samples/[id]` و`/boreholes/[id]/log`.)
          */}
          <Info label="المشروع" value={borehole.projects ? <Link href={`/projects/${borehole.projects.id}`} className="-my-1.5 inline-block py-1.5 hover:text-gold-600">{borehole.projects.name_ar}</Link> : "—"} />
          <Info label="الموقع" value={borehole.location} />
          <Info label="العمق الكلي" value={borehole.total_depth != null ? `${borehole.total_depth} م` : null} />
          <Info label="منسوب المياه الجوفية" value={borehole.water_table_depth != null ? `${borehole.water_table_depth} م` : null} />
          <Info label="منسوب سطح الأرض" value={borehole.ground_elevation != null ? `${borehole.ground_elevation} م` : null} />
          <Info label="طريقة الحفر" value={borehole.drilling_method} />
          <Info label="تاريخ الحفر" value={formatDate(borehole.drilled_date)} />
          <Info label="الإحداثيات" value={borehole.latitude != null && borehole.longitude != null ? <span dir="ltr">{borehole.latitude}, {borehole.longitude}</span> : null} />
        </CardContent>
      </Card>

      <StrataEditor
        boreholeId={id}
        strata={(strata ?? []) as Stratum[]}
        totalDepth={borehole.total_depth}
        canManage={canManage}
      />

      <Card>
        <CardHeader><CardTitle>الاختراق القياسي (SPT)</CardTitle></CardHeader>
        <CardContent>
          {sptIntervals.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              لا توجد قراءات SPT لهذه الجسّة بعد. أنشئ اختبار «الاختراق القياسي» واربطه بالجسّة من صفحة الاختبارات.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>العمق (م)</TableHead>
                  <TableHead>N</TableHead>
                  <TableHead>N₆₀</TableHead>
                  <TableHead>(N₁)₆₀</TableHead>
                  <TableHead>الوصف</TableHead>
                  <TableHead>القوام / الكثافة</TableHead>
                  <TableHead>الاسترجاع</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sptIntervals.map((iv, i) => (
                  <TableRow key={i}>
                    <TableCell dir="ltr" className="text-sm">{iv.depth_from_m} – {iv.depth_to_m}</TableCell>
                    <TableCell dir="ltr" className={`text-sm font-semibold ${iv.refusal ? "text-destructive" : ""}`}>{iv.n_display}</TableCell>
                    <TableCell dir="ltr" className="text-sm text-muted-foreground">{iv.n60 ?? "—"}</TableCell>
                    <TableCell dir="ltr" className="text-sm text-muted-foreground">{iv.n1_60 ?? "—"}</TableCell>
                    <TableCell className="text-sm">{iv.description_ar ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{iv.consistency_ar ?? "—"}</TableCell>
                    <TableCell dir="ltr" className="text-sm text-muted-foreground">{iv.recovery_pct != null ? `${iv.recovery_pct}%` : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>العيّنات المستخرجة</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الكود</TableHead>
                  <TableHead>النوع</TableHead>
                  <TableHead>العمق (م)</TableHead>
                  <TableHead>الوصف</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!samples || samples.length === 0) && <TableEmpty colSpan={4}>لا توجد عيّنات مرتبطة بهذه الجسّة.</TableEmpty>}
                {samples?.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.code}</TableCell>
                    <TableCell className="text-sm">{SAMPLE_TYPE_AR[s.sample_type as SampleType]}</TableCell>
                    <TableCell dir="ltr" className="text-sm">
                      {s.depth_from != null || s.depth_to != null ? `${s.depth_from ?? "—"} – ${s.depth_to ?? "—"}` : "—"}
                    </TableCell>
                    <TableCell className="text-sm">{s.description ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>اختبارات الجسّة</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الاختبار</TableHead>
                  <TableHead>المواصفة</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>التاريخ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!tests || tests.length === 0) && <TableEmpty colSpan={4}>لا توجد اختبارات مرتبطة مباشرةً بالجسّة.</TableEmpty>}
                {tests?.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm">
                      <Link href={`/tests/${t.id}`} className="text-navy hover:text-gold-600">
                        {TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}
                      </Link>
                    </TableCell>
                    <TableCell dir="ltr" className="font-mono text-xs">{t.standard ?? "—"}</TableCell>
                    <TableCell><Badge tone={TEST_STATUS_TONE[t.status as TestStatus]}>{TEST_STATUS_AR[t.status as TestStatus]}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(t.performed_date)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {borehole.notes && (
        <Card>
          <CardHeader><CardTitle>ملاحظات</CardTitle></CardHeader>
          <CardContent><p className="whitespace-pre-wrap text-sm text-navy">{borehole.notes}</p></CardContent>
        </Card>
      )}
    </div>
  );
}
