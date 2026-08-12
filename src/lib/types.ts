import type { Database } from "@/lib/supabase/database.types";

// ===== Identity / RBAC =====
export type AppRole = Database["public"]["Enums"]["app_role"];
export type Employee = Database["public"]["Tables"]["employees"]["Row"];
export type Permission = Database["public"]["Tables"]["permissions"]["Row"];

// ===== Operations =====
export type Client = Database["public"]["Tables"]["clients"]["Row"];
export type Project = Database["public"]["Tables"]["projects"]["Row"];
export type Borehole = Database["public"]["Tables"]["boreholes"]["Row"];
export type ServiceRequest = Database["public"]["Tables"]["service_requests"]["Row"];
export type Sample = Database["public"]["Tables"]["samples"]["Row"];
export type Test = Database["public"]["Tables"]["tests"]["Row"];
export type Equipment = Database["public"]["Tables"]["equipment"]["Row"];
export type Calibration = Database["public"]["Tables"]["calibrations"]["Row"];
export type TestEquipment = Database["public"]["Tables"]["test_equipment"]["Row"];
export type TestLink = Database["public"]["Tables"]["test_links"]["Row"];
export type CompanySettings = Database["public"]["Tables"]["company_settings"]["Row"];

// ===== Reports (Phase 5 report engine) =====
export type Report = Database["public"]["Tables"]["reports"]["Row"];
export type ReportTest = Database["public"]["Tables"]["report_tests"]["Row"];
export type ReportAttachment = Database["public"]["Tables"]["report_attachments"]["Row"];
// report_type / status are text+CHECK columns (not pg enums) → closed app-side sets:
export type ReportType = "single_test" | "soil_study";
export type ReportStatus = "draft" | "in_review" | "approved" | "rejected";

// ===== Financials =====
export type Invoice = Database["public"]["Tables"]["invoices"]["Row"];
export type InvoiceItem = Database["public"]["Tables"]["invoice_items"]["Row"];
export type InstallmentPlan = Database["public"]["Tables"]["installment_plans"]["Row"];
export type Installment = Database["public"]["Tables"]["installments"]["Row"];
export type Payment = Database["public"]["Tables"]["payments"]["Row"];

// ===== Certification =====
export type Certificate = Database["public"]["Tables"]["certificates"]["Row"];
export type CertificateScan = Database["public"]["Tables"]["certificate_scans"]["Row"];

// ===== Enums =====
export type CertificateStatus = Database["public"]["Enums"]["certificate_status"];
export type ClientType = Database["public"]["Enums"]["client_type"];
export type ProjectStatus = Database["public"]["Enums"]["project_status"];
export type RequestStatus = Database["public"]["Enums"]["request_status"];
export type RequestPriority = Database["public"]["Enums"]["request_priority"];
export type SampleType = Database["public"]["Enums"]["sample_type"];
export type SampleStatus = Database["public"]["Enums"]["sample_status"];
export type TestStatus = Database["public"]["Enums"]["test_status"];

// `test_key` is free text in the DB; this is the app-side closed set of built modules.
export type TestKey =
  | "moisture" | "proctor" | "sieve" | "atterberg"
  | "field_density" | "cbr" | "plate_load" | "chemical"
  | "spt";

// Trust tier for any computed value (see the Formula Trust Model). Only Tier A may be certified.
export type TrustTier = "A" | "B" | "C";
export type InvoiceStatus = Database["public"]["Enums"]["invoice_status"];
export type InstallmentStatus = Database["public"]["Enums"]["installment_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];

// ===== Permission keys (mirror of 0001/0002 seed) =====
export type PermissionKey =
  | "requests.create" | "requests.edit" | "requests.delete"
  | "tests.enter" | "tests.review"
  | "reports.create" | "reports.edit" | "reports.delete" | "reports.approve"
  | "clients.manage" | "projects.manage" | "equipment.manage"
  | "finance.view" | "finance.manage"
  | "employees.manage" | "audit.view";

// ===== Arabic labels =====
export const ROLE_LABELS_AR: Record<AppRole, string> = {
  manager: "مدير",
  engineer: "مهندس",
  technician: "فني",
  accountant: "محاسب",
};

export const CLIENT_TYPE_AR: Record<ClientType, string> = {
  individual: "فرد",
  company: "شركة",
  government: "جهة حكومية",
  consultant: "استشاري",
  contractor: "مقاول",
};

export const PROJECT_STATUS_AR: Record<ProjectStatus, string> = {
  active: "نشط",
  completed: "مكتمل",
  on_hold: "معلّق",
  cancelled: "ملغي",
};

export const REQUEST_STATUS_AR: Record<RequestStatus, string> = {
  new: "جديد",
  in_progress: "قيد التنفيذ",
  under_review: "قيد المراجعة",
  completed: "مكتمل",
  delivered: "مُسلّم",
  cancelled: "ملغي",
};

export const REQUEST_PRIORITY_AR: Record<RequestPriority, string> = {
  low: "منخفضة",
  normal: "عادية",
  high: "عالية",
  urgent: "عاجلة",
};

export const SAMPLE_TYPE_AR: Record<SampleType, string> = {
  disturbed: "مقلقلة",
  undisturbed: "غير مقلقلة",
  rock_core: "عينة صخرية (Core)",
  water: "مياه",
  aggregate: "ركام",
  concrete: "خرسانة",
  asphalt: "أسفلت",
  other: "أخرى",
};

export const SAMPLE_STATUS_AR: Record<SampleStatus, string> = {
  received: "مستلمة",
  assigned: "مُسنَدة",
  in_progress: "قيد الاختبار",
  tested: "مُختبَرة",
  reported: "صدر تقريرها",
  disposed: "مُتلَفة",
};

export const TEST_STATUS_AR: Record<TestStatus, string> = {
  pending: "قيد الانتظار",
  in_progress: "قيد التنفيذ",
  completed: "مكتمل",
  reviewed: "مُراجَع",
  approved: "معتمد",
  rejected: "مرفوض",
};

export const TEST_KEY_AR: Record<TestKey, string> = {
  moisture: "محتوى الرطوبة",
  proctor: "اختبار الدك (بروكتور)",
  sieve: "التحليل المنخلي (التدرّج الحبيبي)",
  atterberg: "حدود أتربرغ",
  field_density: "الكثافة الحقلية",
  cbr: "نسبة تحمّل كاليفورنيا (CBR)",
  plate_load: "قرص التحميل (تحميل الصفيحة)",
  chemical: "التحليل الكيميائي",
  spt: "الاختراق القياسي (SPT)",
};

export const TEST_KEY_EN: Record<TestKey, string> = {
  moisture: "Moisture Content",
  proctor: "Proctor Compaction",
  sieve: "Sieve Analysis",
  atterberg: "Atterberg Limits",
  field_density: "Field Density",
  cbr: "California Bearing Ratio",
  plate_load: "Plate Load Test",
  chemical: "Chemical Analysis",
  spt: "Standard Penetration Test",
};

export const INVOICE_STATUS_AR: Record<InvoiceStatus, string> = {
  draft: "مسودة",
  issued: "صادرة",
  partially_paid: "مدفوعة جزئياً",
  paid: "مدفوعة",
  overdue: "متأخرة",
  cancelled: "ملغاة",
};

export const INSTALLMENT_STATUS_AR: Record<InstallmentStatus, string> = {
  pending: "مستحقة",
  partial: "مدفوعة جزئياً",
  paid: "مدفوعة",
  overdue: "متأخرة",
};

export const PAYMENT_METHOD_AR: Record<PaymentMethod, string> = {
  cash: "نقداً",
  bank_transfer: "تحويل بنكي",
  cheque: "شيك",
  card: "بطاقة",
  pos: "نقاط بيع",
  other: "أخرى",
};

export const CERTIFICATE_STATUS_AR: Record<CertificateStatus, string> = {
  valid: "سارية ومعتمدة",
  revoked: "ملغاة",
  superseded: "محدّثة بنسخة أحدث",
};

// ===== Status → badge tone (consumed by the <Badge> component) =====
export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger" | "gold";

export const REQUEST_STATUS_TONE: Record<RequestStatus, BadgeTone> = {
  new: "info",
  in_progress: "warning",
  under_review: "gold",
  completed: "success",
  delivered: "success",
  cancelled: "danger",
};

export const INVOICE_STATUS_TONE: Record<InvoiceStatus, BadgeTone> = {
  draft: "neutral",
  issued: "info",
  partially_paid: "warning",
  paid: "success",
  overdue: "danger",
  cancelled: "neutral",
};

export const PRIORITY_TONE: Record<RequestPriority, BadgeTone> = {
  low: "neutral",
  normal: "info",
  high: "warning",
  urgent: "danger",
};

export const CERTIFICATE_STATUS_TONE: Record<CertificateStatus, BadgeTone> = {
  valid: "success",
  revoked: "danger",
  superseded: "neutral",
};

export const REPORT_TYPE_AR: Record<ReportType, string> = {
  single_test: "تقرير اختبار مفرد",
  soil_study: "دراسة تربة مُجمَّعة",
};

export const REPORT_STATUS_AR: Record<ReportStatus, string> = {
  draft: "مسودة",
  in_review: "قيد المراجعة",
  approved: "معتمد",
  rejected: "مرفوض",
};

export const REPORT_STATUS_TONE: Record<ReportStatus, BadgeTone> = {
  draft: "neutral",
  in_review: "gold",
  approved: "success",
  rejected: "danger",
};

export const EQUIPMENT_CATEGORY_AR: Record<string, string> = {
  balance: "ميزان",
  oven: "فرن تجفيف",
  proving_ring: "حلقة تحميل (Proving Ring)",
  sieve_set: "مجموعة مناخل",
  compaction_mold: "قالب دك",
  load_frame: "إطار تحميل",
  sand_cone: "مخروط رملي",
  nuclear_gauge: "جهاز نووي",
  ph_meter: "جهاز pH",
  cbr_apparatus: "جهاز CBR",
  casagrande: "جهاز كازاجراندي",
  titration: "أدوات معايرة كيميائية",
  spt_hammer: "مطرقة الاختراق القياسي (SPT)",
  split_spoon: "آخذة مشقوقة (Split-Spoon)",
  other: "أخرى",
};

export const TEST_STATUS_TONE: Record<TestStatus, BadgeTone> = {
  pending: "neutral",
  in_progress: "warning",
  completed: "info",
  reviewed: "gold",
  approved: "success",
  rejected: "danger",
};
