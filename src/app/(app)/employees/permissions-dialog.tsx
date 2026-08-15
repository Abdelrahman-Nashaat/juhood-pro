"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ROLE_LABELS_AR, type AppRole } from "@/lib/types";
import { setPermissionAction, type PermState } from "@/lib/actions/employees";

type Perm = { key: string; description: string; category: string };

const CATEGORY_AR: Record<string, string> = {
  requests: "الطلبات",
  tests: "الاختبارات",
  reports: "التقارير",
  clients: "العملاء",
  operations: "العمليات",
  finance: "المالية",
  admin: "الإدارة",
};

export function PermissionsDialog({
  employeeId, employeeName, employeeRole, permissions, roleDefaults, overrides, open, onOpenChange,
}: {
  employeeId: string;
  employeeName: string;
  employeeRole: AppRole;
  permissions: Perm[];
  roleDefaults: string[];
  overrides: Record<string, boolean>;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const defaultsSet = React.useMemo(() => new Set(roleDefaults), [roleDefaults]);

  const grouped = React.useMemo(() => {
    const map: Record<string, Perm[]> = {};
    for (const p of permissions) (map[p.category] ??= []).push(p);
    return map;
  }, [permissions]);

  function stateOf(key: string): PermState {
    if (key in overrides) return overrides[key] ? "allow" : "deny";
    return "inherit";
  }

  function change(key: string, state: PermState) {
    start(async () => {
      const res = await setPermissionAction(employeeId, key, state);
      if (res.ok) { toast.success("تم تحديث الصلاحية"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>صلاحيات {employeeName}</DialogTitle>
          <DialogDescription>
            الدور: <Badge tone="gold">{ROLE_LABELS_AR[employeeRole]}</Badge> — «افتراضي» يتبع صلاحيات الدور، ويمكنك تجاوزه بالسماح أو المنع لكل صلاحية.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          {Object.entries(grouped).map(([cat, perms]) => (
            <div key={cat}>
              <p className="mb-2 font-display text-sm font-bold text-navy">{CATEGORY_AR[cat] ?? cat}</p>
              <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {perms.map((p) => {
                  const isDefault = defaultsSet.has(p.key);
                  const st = stateOf(p.key);
                  return (
                    <div key={p.key} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm text-navy">{p.description}</p>
                        <p className="text-[11px] text-muted-foreground">
                          الافتراضي للدور: {isDefault ? "مسموح" : "ممنوع"}
                        </p>
                      </div>
                      <Select value={st} onValueChange={(v) => change(p.key, v as PermState)} disabled={pending}>
                        <SelectTrigger aria-label={`حالة الصلاحية: ${p.description}`} className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="inherit">افتراضي ({isDefault ? "مسموح" : "ممنوع"})</SelectItem>
                          <SelectItem value="allow">سماح</SelectItem>
                          <SelectItem value="deny">منع</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>إغلاق</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
