import { NextResponse } from "next/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Download the signed / ZATCA-cleared UBL XML (the legally-operative artifact). finance.view. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.view")) return new NextResponse("Forbidden", { status: 403 });

  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("invoices")
    .select("invoice_number, zatca_xml")
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (!inv?.zatca_xml) return new NextResponse("لم تُعتمد الفاتورة بعد.", { status: 404 });

  const filename = `${inv.invoice_number ?? id}.xml`;
  return new NextResponse(inv.zatca_xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
