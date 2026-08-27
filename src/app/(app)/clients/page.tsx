import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CLIENT_TYPE_AR } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { ClientForm } from "./client-form";
import { ClientRowActions } from "./client-row-actions";

export const metadata = { title: "العملاء | جهود برو" };

const PAGE_SIZE = 25;

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q, page: pageParam } = await searchParams;
  const term = q?.replace(/[,()%*]/g, "").trim();
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("clients.manage") ?? false;

  const supabase = await createClient();
  let query = supabase.from("clients").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  if (term) {
    query = query.or(
      `name_ar.ilike.%${term}%,name_en.ilike.%${term}%,code.ilike.%${term}%,phone.ilike.%${term}%,cr_number.ilike.%${term}%`
    );
  }
  const { data: clients, count, error } = await query;
  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (p > 1) params.set("page", String(p));
    return `/clients${params.size ? `?${params}` : ""}`;
  };

  return (
    <div>
      <PageHeader title="العملاء" description="إدارة عملاء المختبر وبياناتهم وحساباتهم">
        {canManage && (
          <ClientForm
            canSetAmount={ctx?.can("finance.manage") ?? false}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> عميل جديد
              </Button>
            }
          />
        )}
      </PageHeader>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <form className="relative w-full sm:max-w-xs" action="/clients">
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              name="q"
              defaultValue={q ?? ""}
              placeholder="بحث بالاسم أو الكود أو الهاتف…"
              className="pe-9"
            />
          </form>
          <p className="text-sm text-muted-foreground">
            {count ?? clients?.length ?? 0} عميل{term ? ` — نتائج البحث عن «${term}»` : ""}
          </p>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الكود</TableHead>
              <TableHead>اسم العميل</TableHead>
              <TableHead>النوع</TableHead>
              <TableHead>المدينة</TableHead>
              <TableHead>الهاتف</TableHead>
              <TableHead>تاريخ الإضافة</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error && (
              <TableEmpty colSpan={7}>تعذّر تحميل العملاء — أعد تحميل الصفحة.</TableEmpty>
            )}
            {!error && (!clients || clients.length === 0) && (
              <TableEmpty colSpan={7}>
                {term ? "لا توجد نتائج مطابقة." : "لا يوجد عملاء بعد. ابدأ بإضافة عميل جديد."}
              </TableEmpty>
            )}
            {clients?.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">{c.code}</TableCell>
                <TableCell>
                  <Link href={`/clients/${c.id}`} className="font-semibold text-navy hover:text-gold-600">
                    {c.name_ar}
                  </Link>
                  {c.name_en && <p className="text-xs text-muted-foreground" dir="ltr">{c.name_en}</p>}
                </TableCell>
                <TableCell>
                  <Badge tone="neutral">{CLIENT_TYPE_AR[c.client_type]}</Badge>
                </TableCell>
                <TableCell className="text-sm">{c.city ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">{c.phone ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(c.created_at)}</TableCell>
                <TableCell>
                  <ClientRowActions client={c} canManage={canManage} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ListPagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={makeHref} />
      </Card>
    </div>
  );
}
