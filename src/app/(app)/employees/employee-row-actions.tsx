"use client";

import * as React from "react";
import { MoreHorizontal, Pencil, ShieldCheck } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { EmployeeForm } from "./employee-form";
import { PermissionsDialog } from "./permissions-dialog";
import type { AppRole, Employee } from "@/lib/types";

type Perm = { key: string; description: string; category: string };

export function EmployeeRowActions({
  employee, permissions, roleDefaults, overrides,
}: {
  employee: Employee;
  permissions: Perm[];
  roleDefaults: string[];
  overrides: Record<string, boolean>;
}) {
  const [editOpen, setEditOpen] = React.useState(false);
  const [permOpen, setPermOpen] = React.useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="إجراءات"><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setEditOpen(true); }}>
            <Pencil className="h-4 w-4" /> تعديل
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setPermOpen(true); }}>
            <ShieldCheck className="h-4 w-4" /> الصلاحيات
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <EmployeeForm mode="edit" employee={employee} open={editOpen} onOpenChange={setEditOpen} />
      <PermissionsDialog
        employeeId={employee.id}
        employeeName={employee.full_name}
        employeeRole={employee.role as AppRole}
        permissions={permissions}
        roleDefaults={roleDefaults}
        overrides={overrides}
        open={permOpen}
        onOpenChange={setPermOpen}
      />
    </>
  );
}
