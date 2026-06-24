"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function VerifyForm({ defaultValue }: { defaultValue?: string }) {
  const router = useRouter();
  const [code, setCode] = React.useState(defaultValue ?? "");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = code.trim();
    if (v) router.push(`/verify/${encodeURIComponent(v)}`);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="أدخل رقم الشهادة، مثال: JPR-CERT-2026-00001"
        className="h-12 text-center font-mono sm:text-start"
        dir="ltr"
        aria-label="رقم الشهادة"
      />
      <Button type="submit" size="lg" className="h-12 shrink-0">
        <Search className="h-4 w-4" /> تحقّق
      </Button>
    </form>
  );
}
