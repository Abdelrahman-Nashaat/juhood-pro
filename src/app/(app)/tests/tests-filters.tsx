"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { TEST_KEY_AR, TEST_STATUS_AR, type TestKey, type TestStatus } from "@/lib/types";

const STATUSES = Object.keys(TEST_STATUS_AR) as TestStatus[];

/** URL-driven filters for the tests list: sample-code search + status + type. */
export function TestsFilters({ testKeys }: { testKeys: TestKey[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = React.useState(sp.get("q") ?? "");
  const status = sp.get("status") ?? "all";
  const type = sp.get("type") ?? "all";

  const push = (patch: Record<string, string>) => {
    const params = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v && v !== "all") params.set(k, v);
      else params.delete(k);
    }
    params.delete("page"); // any filter change restarts at page 1
    router.push(`/tests${params.size ? `?${params}` : ""}`);
  };

  const hasFilters = !!(sp.get("q") || sp.get("status") || sp.get("type"));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form
        className="relative"
        onSubmit={(e) => { e.preventDefault(); push({ q: q.trim() }); }}
      >
        <Search className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="بحث بالعينة أو الجسّة أو المشروع…"
          aria-label="بحث بالعينة أو الجسّة أو المشروع أو الطلب"
          className="w-44 pe-8 sm:w-56"
        />
      </form>
      <Select value={status} onValueChange={(v) => push({ status: v })}>
        <SelectTrigger className="w-36" aria-label="تصفية بالحالة"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">كل الحالات</SelectItem>
          {STATUSES.map((s) => <SelectItem key={s} value={s}>{TEST_STATUS_AR[s]}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={type} onValueChange={(v) => push({ type: v })}>
        <SelectTrigger className="w-40" aria-label="تصفية بنوع الاختبار"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">كل الأنواع</SelectItem>
          {testKeys.map((k) => <SelectItem key={k} value={k}>{TEST_KEY_AR[k]}</SelectItem>)}
        </SelectContent>
      </Select>
      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={() => { setQ(""); router.push("/tests"); }}>
          <X className="h-4 w-4" /> مسح
        </Button>
      )}
    </div>
  );
}
