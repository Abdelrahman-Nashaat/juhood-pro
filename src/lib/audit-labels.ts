/** Arabic display labels for audit_log rows (shared by the dashboard activity feed and /audit). */

export const AUDIT_ACTION_AR: Record<string, string> = {
  insert: "إنشاء",
  update: "تعديل",
  soft_delete: "حذف",
  restore: "استرجاع",
  delete: "حذف نهائي",
  denied: "محاولة مرفوضة",
  zatca_onboard: "ربط وحدة فوترة (اختبار)",
  zatca_production_onboard: "ربط وحدة فوترة (إنتاج)",
  zatca_issue: "اعتماد فاتورة لدى الزكاة",
  report_export_docx: "تصدير تقرير Word",
  report_export_xlsx: "تصدير تقرير Excel",
  report_print: "طباعة تقرير",
  test_print: "طباعة كشف اختبار",
  invoice_print: "طباعة فاتورة",
  traceability_correction: "تصحيح أثر القياس بعد الاعتماد",
};

export const AUDIT_ENTITY_AR: Record<string, string> = {
  clients: "عميل",
  projects: "مشروع",
  service_requests: "طلب اختبار",
  samples: "عينة",
  tests: "اختبار",
  test_links: "ربط اختبارات",
  test_equipment: "أجهزة اختبار",
  reports: "تقرير",
  report_attachments: "مرفق تقرير",
  report_templates: "قالب تقرير",
  invoices: "فاتورة",
  invoice_items: "بند فاتورة",
  payments: "سند قبض",
  installment_plans: "خطة أقساط",
  installments: "قسط",
  certificates: "شهادة",
  certificate_scans: "مسح شهادة",
  employees: "موظف",
  employee_permissions: "صلاحيات موظف",
  role_permissions: "صلاحيات دور",
  equipment: "جهاز",
  calibrations: "معايرة",
  company_settings: "إعدادات الشركة",
  zatca_egs_units: "وحدة فوترة إلكترونية",
  zatca_submissions: "إرسال زاتكا",
  zatca: "الفوترة الإلكترونية",
  notifications: "إشعار",
  attachments: "مرفق",
};

/** Route for a clickable audit entity, or null when the entity has no detail page. */
export function auditEntityHref(entityType: string, entityId: string | null): string | null {
  if (!entityId) return null;
  switch (entityType) {
    case "clients": return `/clients/${entityId}`;
    case "service_requests": return `/requests/${entityId}`;
    case "tests": return `/tests/${entityId}`;
    case "reports": return `/reports/${entityId}`;
    case "certificates": return `/certificates/${entityId}`;
    case "invoices": return `/finance/invoices/${entityId}`;
    case "equipment": return `/equipment/${entityId}`;
    default: return null;
  }
}
