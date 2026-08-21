import { describe, expect, it } from "vitest";
import { subjectCodeOnly, testSubject } from "./test-subject";

/**
 * ‏الانحدار الذي أنشأ هذا الملف: قائمة الاختبارات كانت تعرض رمز العيّنة وحده، فكل فحص
 * ‏اختراق قياسي (SPT) — ولا عيّنة له بحكم النموذج — يظهر `—` بلا مُميِّز. على بيئة الاختبار
 * ‏كانت ١١ من ١٧ صفًّا كذلك، وكلّها تحمل جسّةً ومشروعًا في القاعدة لم يكونا يُقرآن.
 */
describe("testSubject — ما يُعرِّف الاختبار في القائمة", () => {
  it("فحص الجسّة (SPT) بلا عيّنة يُعرَّف بجسّته ومشروعه، لا بشرطة", () => {
    const s = testSubject({
      samples: null,
      boreholes: { id: "bh-1", code: "BH-09", projects: { name_ar: "مشروع الكحيلي" } },
      service_requests: null,
    });
    expect(s.kind).toBe("borehole");
    expect(s.code).toBe("BH-09");
    expect(s.context).toBe("مشروع الكحيلي");
    expect(s.href).toBe("/boreholes/bh-1");
  });

  it("العيّنة أخصّ من الجسّة والطلب — فهي الرمز حين توجد", () => {
    const s = testSubject({
      samples: { id: "sm-1", code: "JPR-S-2026-00010" },
      boreholes: { id: "bh-1", code: "BH-09", projects: { name_ar: "مشروع الكحيلي" } },
      service_requests: { id: "rq-1", serial: "JPR-2026-00001", title: "فحص ردميات" },
    });
    expect(s.kind).toBe("sample");
    expect(s.code).toBe("JPR-S-2026-00010");
    expect(s.context).toBe("فحص ردميات");
    expect(s.href).toBe("/samples/sm-1");
  });

  it("بلا عيّنة ولا جسّة يبقى الطلب مُعرِّفًا", () => {
    const s = testSubject({
      samples: null,
      boreholes: null,
      service_requests: { id: "rq-1", serial: "JPR-2026-00001", title: "فحص ردميات" },
    });
    expect(s.kind).toBe("request");
    expect(s.code).toBe("JPR-2026-00001");
    expect(s.href).toBe("/requests/rq-1");
  });

  it("لا شيء في القاعدة ⇒ لا رمز — ولا يُختلق واحد", () => {
    expect(testSubject({}).code).toBeNull();
    expect(testSubject({}).kind).toBe("none");
    expect(testSubject({}).href).toBeNull();
  });

  it("رمزٌ فارغ أو مسافات لا يُعدّ رمزًا فيسقط إلى ما بعده", () => {
    const s = testSubject({
      samples: { id: "sm-1", code: "   " },
      boreholes: { id: "bh-1", code: "BH-03", projects: { name_ar: null } },
    });
    expect(s.kind).toBe("borehole");
    expect(s.code).toBe("BH-03");
    expect(s.context).toBeNull();
  });

  it("جسّة بلا اسم مشروع تستعير عنوان الطلب سياقًا بدل أن تبقى بلا تمييز", () => {
    const s = testSubject({
      boreholes: { id: "bh-1", code: "BH-03", projects: null },
      service_requests: { id: "rq-1", serial: "JPR-2026-00001", title: "دراسة جيوتقنية" },
    });
    expect(s.context).toBe("دراسة جيوتقنية");
  });
});

describe("subjectCodeOnly — الترتيب نفسه، مشدودًا إلى `testSubject` لا منسوخًا عنه", () => {
  /*
   * ‏المدخلات الثمانية كلّها (٢³): حاضرٌ/غائب لكلٍّ من العيّنة والجسّة والطلب. أيّ تغييرٍ
   * ‏في أولويّة أحدهما دون الآخر يُسقط هذا الاختبار فورًا.
   */
  const CASES = [false, true];
  for (const s of CASES) for (const b of CASES) for (const r of CASES) {
    it(`عيّنة=${s} جسّة=${b} طلب=${r} ⇒ الرمزان متطابقان`, () => {
      const source = {
        samples: s ? { id: "s1", code: "S-1" } : null,
        boreholes: b ? { id: "b1", code: "BH-1", projects: null } : null,
        service_requests: r ? { id: "r1", serial: "REQ-1", title: null } : null,
      };
      expect(subjectCodeOnly(source)).toBe(testSubject(source).code);
    });
  }

  it("رمزٌ فارغٌ أو مسافات لا يُعدّ رمزًا — فيسقط إلى ما بعده", () => {
    expect(subjectCodeOnly({
      samples: { code: "   " },
      boreholes: { code: "BH-9" },
    })).toBe("BH-9");
  });
});
