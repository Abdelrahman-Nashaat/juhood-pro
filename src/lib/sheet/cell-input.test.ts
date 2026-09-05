import { describe, it, expect } from "vitest";
import { parseCellNumber, parseClipboardGrid, toClipboardGrid } from "./cell-input";
import { toNumber } from "@/lib/field-import/to-raw";

/**
 * ‏**نفسُ المنتج لا يُعطي جوابين للمدخل الواحد.**
 *
 * ‏كان المطبِّعُ اثنين: المستوردُ يقبل `1٫67` والشاشةُ ترفضها صامتةً. فالفنّيُّ الذي يكتب
 * ‏بلوحةٍ عربية يمرّ من بابٍ ويُردّ من آخر بلا أن يعرف لماذا.
 */
describe("مطبِّعٌ واحد", () => {
  it("‏الفاصلة العشرية العربية والأرقام العربية-الهندية والفارسية وفاصلة الآلاف", () => {
    expect(parseCellNumber("1٫67")).toBe(1.67);
    expect(parseCellNumber("١٫٦٧")).toBe(1.67);
    expect(parseCellNumber("١٤٥٧")).toBe(1457);
    expect(parseCellNumber("۱۴۵۷")).toBe(1457);
    expect(parseCellNumber("1,234.5")).toBe(1234.5);
    expect(parseCellNumber("1٬234٫5")).toBe(1234.5);
    expect(parseCellNumber(" 2105 ")).toBe(2105);
  });

  /*
   * ‏الصفرُ المخترَع هو عينُ العطب الذي رفع نسبة دكٍّ راسبة إلى «مطابق» في إكسل المختبر.
   * ‏ما ليس رقمًا يعود فراغًا، فيقف عند المخطّط برسالةٍ لا يمرّ في الحساب.
   */
  it("‏ما ليس رقمًا يعود null لا صفرًا ولا NaN", () => {
    for (const bad of ["BASECOURSE", "", "  ", "#DIV/0!", "—", null, undefined, "1.2.3"]) {
      expect(parseCellNumber(bad), String(bad)).toBeNull();
    }
  });

  /*
   * ‏**الملتبسُ يُرفض ولا يُخمَّن.** كان الحذفُ الأعمى للفواصل والمسافات يُنتج:
   *   "1,67" → 167   ‏(خطأٌ مئةَ ضعف في قياسٍ يدخل شهادة)
   *   "1 2"  → 12
   *   "1,2,3" → 123
   * ‏وكلُّها صامتة. وقاعدتنا أنّ قيمةً خاطئةً واثقة أسوأ من فراغ.
   */
  it("‏الفاصلة العشرية الأوروبية تُقرأ عشرية لا آلافًا — ١٫٦٧ لا ١٦٧", () => {
    expect(parseCellNumber("1,67")).toBe(1.67);
    expect(parseCellNumber("0,5")).toBe(0.5);
    expect(parseCellNumber("-2,25")).toBe(-2.25);
    // ‏وأيُّ عددٍ من الأرقام غيرِ الثلاثة يقطع احتمالَ الآلاف، فالقراءةُ واحدة.
    expect(parseCellNumber("1,23")).toBe(1.23);
    expect(parseCellNumber("1,2345")).toBe(1.2345);
  });

  it("‏والمجمَّعُ بالآلاف يبقى كما كان — ثلاثةُ أرقام بعد كلّ فاصل", () => {
    expect(parseCellNumber("1,457")).toBe(1457);
    expect(parseCellNumber("12 345")).toBe(12345);
    expect(parseCellNumber("1,234,567.8")).toBe(1234567.8);
  });

  it("‏وما لا قراءةَ واحدةً له يُرفَض", () => {
    for (const bad of ["1 2", "1,2,3", "12,34,567", "1 234 56", "١ ٢", "1,234,56"]) {
      expect(parseCellNumber(bad), bad).toBeNull();
    }
  });

  it("‏والأُسّيّ يمرّ — تُنتجه بعض التصديرات", () => {
    expect(parseCellNumber("1.2e-3")).toBeCloseTo(0.0012, 10);
  });

  /*
   * ‏الحارسُ الحاسم: `to-raw.toNumber` هو ما يقرأ به المستورد. فلو انفصل التنفيذان
   * ‏عاد الانحرافُ نفسُه بابًا آخر — والفحصُ هنا يقارن **المخرجات** لا الشيفرة.
   */
  it("‏والمستوردُ والشاشةُ يقرآن بالمطبِّع نفسِه", () => {
    for (const v of ["1٫67", "١٤٥٧", "1,457", " 2105 ", "BASECOURSE", "", "0", "-3.5"]) {
      expect(toNumber(v), v).toEqual(parseCellNumber(v));
    }
  });
});

describe("لصقُ كتلةٍ من إكسل", () => {
  it("‏أعمدةٌ بـTab وصفوفٌ بسطرٍ جديد", () => {
    expect(parseClipboardGrid("2105\t6519\t3040\n2131\t6455\t3070")).toEqual([
      ["2105", "6519", "3040"],
      ["2131", "6455", "3070"],
    ]);
  });

  /*
   * ‏هذه هي الحالة التي تُزيح الأعمدة: خليّةٌ فيها سطرٌ جديد يلفّها إكسل باقتباس.
   * ‏وتحليلٌ بـ`split("\n")` يشطرها صفَّين فينزلق كلُّ ما بعدها إلى الحقل الخطأ **بصمت**.
   */
  it("‏خليّةٌ بين اقتباسين فيها سطرٌ جديد تبقى خليّةً واحدة", () => {
    expect(parseClipboardGrid('a\t"سطر\nثانٍ"\tb\nc\td\te')).toEqual([
      ["a", "سطر\nثانٍ", "b"],
      ["c", "d", "e"],
    ]);
  });

  it("‏الاقتباسُ المضاعف داخل خليّة يعود واحدًا", () => {
    expect(parseClipboardGrid('"قال ""نعم"""')).toEqual([['قال "نعم"']]);
  });

  it("‏سطرٌ ختاميّ فارغ ليس صفًّا", () => {
    expect(parseClipboardGrid("1\t2\n3\t4\n")).toHaveLength(2);
  });

  it("‏CRLF لا يترك حرفًا معلّقًا في آخر الخليّة", () => {
    expect(parseClipboardGrid("1\t2\r\n3\t4")).toEqual([["1", "2"], ["3", "4"]]);
  });
});

describe("نسخٌ إلى إكسل", () => {
  it("‏يلفّ ما فيه فاصلٌ أو سطرٌ جديد، ويعود كما كان", () => {
    const rows = [["a", "فيه\tفاصل"], ["سطر\nثانٍ", null]];
    expect(parseClipboardGrid(toClipboardGrid(rows))).toEqual([
      ["a", "فيه\tفاصل"],
      ["سطر\nثانٍ", ""],
    ]);
  });

  it("‏الفراغُ يبقى فراغًا لا نصَّ null", () => {
    expect(toClipboardGrid([[null, 1]])).toBe("\t1");
  });
});
