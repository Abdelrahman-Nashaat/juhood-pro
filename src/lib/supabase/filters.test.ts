import { describe, expect, it } from "vitest";
import { orIlike, pgrstValue } from "./filters";

const BS = String.fromCharCode(92);

describe("orIlike — نصّ المستخدم قيمةٌ لا نحو", () => {
  it("الفاصلة تبقى داخل القيمة ولا تفتح شرطًا جديدًا", () => {
    const f = orIlike(["code", "location"], "x,y");
    expect(f).toBe('code.ilike."%x,y%",location.ilike."%x,y%"');
    // ‏شرطان اثنان لا ثلاثة: عدّ الفواصل **خارج** الاقتباس هو المعيار.
    expect(f.split('",').length).toBe(2);
  });

  it("محاولة حقن شرطٍ إضافي تبقى نصًّا يُبحَث عنه", () => {
    expect(orIlike(["code"], "zzz%,id.not.is.null")).toBe('code.ilike."%zzz%,id.not.is.null%"');
  });

  it("علامة الاقتباس داخل النصّ تُهرَّب فلا تُنهي القيمة", () => {
    expect(pgrstValue('say "hi"')).toBe(`"say ${BS}"hi${BS}""`);
  });

  it("الشرطة المائلة العكسية تُهرَّب أوّلًا فلا تُهرِّب اقتباسًا مُهرَّبًا", () => {
    expect(pgrstValue(BS + '"')).toBe(`"${BS}${BS}${BS}""`);
  });

  it("النصّ العاديّ لا يتغيّر معناه — الإصلاح لا يكسر ما كان يعمل", () => {
    expect(orIlike(["code", "name_ar"], "BH-0")).toBe('code.ilike."%BH-0%",name_ar.ilike."%BH-0%"');
  });
});
