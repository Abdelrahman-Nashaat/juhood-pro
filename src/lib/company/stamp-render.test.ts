import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CompanyStamp } from "@/components/company/company-stamp";
import { CertificateDocument } from "@/app/(app)/certificates/[id]/certificate-document";
import { STAMP_ALT_AR } from "./stamp";

/**
 * ‏لماذا اختبار **تصيير** لا اختبار الدالة النقيّة وحدها:
 *
 * ‏ما دام `stamp_url` فارغًا على الإنتاج، تبدو كل الأسطح متطابقة سواءٌ وُصِّلت الخاصّيتان
 * ‏توصيلًا صحيحًا أو لم تُوصَّلا أصلًا — **الصمت ليس تغطية**. فحصُ الدالة يثبت الشرط،
 * ‏ولا يثبت أن الوثيقة تمرّره. وهذا الفحص يمرّ على وثيقة حقيقية (الشهادة) بالحالات
 * ‏الثلاث، فيكسر إن فُصل السلك يومًا.
 *
 * ‏ورفعُ ختمٍ تجريبي على الإنتاج ليُمشى عليه بصريًّا ممنوع: الختم علامة قانونية، ونافذةُ
 * ‏دقائق تطبع فيها وثيقةٌ حقيقية ختمًا مصطنعًا ليست ثمنًا مقبولًا لفحصٍ يُغني عنه هذا.
 */

const STAMP = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
const hasStamp = (html: string) => html.includes(`alt="${STAMP_ALT_AR}"`);

describe("CompanyStamp — العنصر المشترك", () => {
  it("‏يرسم الصورة بنصٍّ بديل حين اجتمع الختم والاعتماد", () => {
    const html = renderToStaticMarkup(createElement(CompanyStamp, { stampUrl: STAMP, endorsed: true }));
    expect(hasStamp(html)).toBe(true);
    expect(html).toContain(STAMP);
  });

  it("‏لا يرسم شيئًا على مسوّدة ولا حين لا ختم — لا مربّع ولا إطار بديل", () => {
    expect(renderToStaticMarkup(createElement(CompanyStamp, { stampUrl: STAMP, endorsed: false }))).toBe("");
    expect(renderToStaticMarkup(createElement(CompanyStamp, { stampUrl: null, endorsed: true }))).toBe("");
  });
});

describe("الشهادة المطبوعة — سطحٌ حقيقي، لا نموذج", () => {
  const base = {
    qr: "data:image/png;base64,QQ==",
    barcode: "data:image/png;base64,QQ==",
    verifyUrl: "https://juhood-pro.vercel.app/verify/0123456789abcdef0123456789abcdef",
  };
  const cert = (status: "valid" | "revoked") => ({
    cert_number: "JPR-CERT-2026-00099",
    subject_serial: "JPR-S-2026-00001",
    title: "اختبار الكثافة الحقلية",
    status,
    issued_at: "2026-07-13T09:00:00.000Z",
    content_hash: "a".repeat(64),
    revoke_reason: status === "revoked" ? "تصحيح تاريخ التنفيذ" : null,
    revoked_at: status === "revoked" ? "2026-07-20T09:00:00.000Z" : null,
    snapshot: { client_name: "مؤسسة الكحيلي", company: { name_ar: "شركة جهود برو المحدودة", phone: "00966 0511451505" } },
  });

  it("‏شهادة سارية + ختمٌ مرفوع ⇒ يُطبع الختم", () => {
    const html = renderToStaticMarkup(
      createElement(CertificateDocument, { ...base, cert: cert("valid"), stampUrl: STAMP, endorsed: true }),
    );
    expect(hasStamp(html)).toBe(true);
  });

  it("‏شهادة **ملغاة** ⇒ لا ختم، ولو كان مرفوعًا — ختمُ الشركة على وثيقةٍ سحبتها أسوأ الاتجاهين", () => {
    const html = renderToStaticMarkup(
      createElement(CertificateDocument, { ...base, cert: cert("revoked"), stampUrl: STAMP, endorsed: false }),
    );
    expect(hasStamp(html)).toBe(false);
    expect(html).toContain("ملغاة");
  });

  it("‏هاتف المختبر معزول اتجاهيًّا — وإلا طُبِع مقلوبًا على شهادة معتمدة", () => {
    const html = renderToStaticMarkup(
      createElement(CertificateDocument, { ...base, cert: cert("valid"), stampUrl: null, endorsed: true }),
    );
    expect(html).toContain('<bdi dir="ltr">00966 0511451505</bdi>');
  });

  it("‏لا ختم مرفوع ⇒ تُطبع الشهادة كاملةً بلا ختم ولا أثر لمكانه", () => {
    const html = renderToStaticMarkup(
      createElement(CertificateDocument, { ...base, cert: cert("valid"), stampUrl: null, endorsed: true }),
    );
    expect(hasStamp(html)).toBe(false);
    expect(html).toContain("JPR-CERT-2026-00099");
  });
});
