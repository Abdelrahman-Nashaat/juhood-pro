import { describe, it, expect, vi, afterEach } from "vitest";
import { describeDbError, errorMessage, errorStack, log, redact, truncate } from "./log";

afterEach(() => vi.restoreAllMocks());

describe("redact", () => {
  it("قيم المفاتيح السرّية لا تُكتب — بأي تسمية شائعة", () => {
    const out = redact({
      SUPABASE_SERVICE_ROLE_KEY: "sb_x", authorization: "Bearer y", Cookie: "a=b",
      apiKey: "k", api_key: "k", password: "p", SENTRY_DSN: "https://x@y/1",
      privateKey: "-----BEGIN", signature: "sig", safe: "مرئي",
    }) as Record<string, unknown>;
    for (const k of Object.keys(out)) {
      if (k === "safe") continue;
      expect(out[k], `${k} تسرّب`).toBe("[redacted]");
    }
    expect(out.safe).toBe("مرئي");
  });

  it("التعتيم يصل إلى المفاتيح المتداخلة لا السطح فقط", () => {
    const out = redact({ a: { b: { token: "t", ok: 1 } } }) as { a: { b: { token: string; ok: number } } };
    expect(out.a.b.token).toBe("[redacted]");
    expect(out.a.b.ok).toBe(1);
  });

  it("خطأ المزوّد يفقد details/hint — قد يحملان قيم صفوف", () => {
    const out = redact({
      code: "23505", message: "duplicate key",
      details: "Key (email)=(hamza@example.com) already exists.",
      hint: "table public.clients",
    }) as Record<string, unknown>;
    expect(out).toEqual({ code: "23505", message: "duplicate key" });
    expect(JSON.stringify(out)).not.toContain("example.com");
  });

  it("Error يتحوّل إلى شكل قابل للتخزين", () => {
    const e = new Error("boom");
    const out = redact(e) as { name: string; message: string; stack: string | null };
    expect(out.name).toBe("Error");
    expect(out.message).toBe("boom");
    expect(typeof out.stack).toBe("string");
  });

  it("النصوص الطويلة تُقصّ مع بيان ما حُذف", () => {
    const out = redact({ s: "x".repeat(900) }) as { s: string };
    expect(out.s.length).toBeLessThan(600);
    expect(out.s).toContain("+400");
  });

  it("المصفوفات الطويلة تُقصّ", () => {
    const out = redact({ xs: Array.from({ length: 50 }, (_, i) => i) }) as { xs: unknown[] };
    expect(out.xs).toHaveLength(21);
    expect(String(out.xs[20])).toContain("+30");
  });

  it("العمق محدود — بنية متداخلة بلا نهاية لا تُفجّر السجلّ", () => {
    const deep = { a: { b: { c: { d: { e: { f: 1 } } } } } };
    expect(JSON.stringify(redact(deep))).toContain("[depth]");
  });
});

describe("log", () => {
  it("سطر JSON واحد يحمل المستوى والحدث", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log("error", "test.event", { a: 1 });
    const parsed = JSON.parse(spy.mock.calls[0][0] as string);
    expect(parsed.lvl).toBe("error");
    expect(parsed.evt).toBe("test.event");
    expect(parsed.a).toBe(1);
    expect(typeof parsed.t).toBe("string");
  });

  it("بنية دائرية لا تُسقط المسجّل", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const a: Record<string, unknown> = { name: "x" };
    a.self = a;
    expect(() => log("error", "test.circular", { a })).not.toThrow();
    expect(spy).toHaveBeenCalled();
  });

  it("المستوى يختار قناة الإخراج الصحيحة", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const info = vi.spyOn(console, "log").mockImplementation(() => {});
    log("warn", "w");
    log("info", "i");
    expect(warn).toHaveBeenCalledOnce();
    expect(info).toHaveBeenCalledOnce();
  });
});

describe("errorMessage / errorStack / truncate", () => {
  it("يقرأ الرسالة من أي شكل خطأ", () => {
    expect(errorMessage(new Error("a"))).toBe("a");
    expect(errorMessage("b")).toBe("b");
    expect(errorMessage({ message: "c" })).toBe("c");
    expect(errorMessage({ x: 1 })).toBe('{"x":1}');
  });

  /*
   * ‏استعلامُ العدّ بـ`head: true` لا يُرجع جسمًا، فيُخرج `supabase-js` عند الخطأ
   * ‏`{ message: "" }` وحدَها. وكانت الحادثة تصل صندوق الأخطاء **بسطرٍ فارغ**، فيعلم
   * ‏المدير أنّ شيئًا وقع ولا يعلم ماذا. القاعدة: رسالةٌ فارغة ليست رسالة.
   */
  it("رسالةٌ فارغة تنزل إلى تمثيل الكائن — لا تُعاد فراغًا", () => {
    expect(errorMessage({ message: "" })).toBe('{"message":""}');
    expect(errorMessage({ message: "   " })).toBe('{"message":"   "}');
    expect(errorMessage({ message: "", code: "42703" })).toBe('{"message":"","code":"42703"}');
    expect(errorMessage({ message: null })).toBe('{"message":null}');
  });

  /*
   * ‏صندوقُ الأخطاء يُقرأ ليُتصرَّف: «منعٌ بصلاحية» يُصلحه المدير بنقرة، و«عطلُ قاعدة»
   * ‏يمرّ من تلقائه، و«استعلامٌ خاطئ» عيبُ برمجةٍ يُبلَّغ. والحالةُ وحدَها تفصلها حين
   * ‏يخلو خطأُ `head: true` من رسالة.
   */
  it("خطأُ القاعدة يحمل حالتَه — ولا يُترك «بلا رسالة»", () => {
    expect(describeDbError({ error: { message: "" }, status: 403, statusText: "Forbidden" }).message)
      .toBe("استعلامٌ فشل بلا رسالة — الحالة 403 Forbidden");
    expect(describeDbError({ error: { message: "" } }).message)
      .toBe("استعلامٌ فشل بلا رسالة — الحالة بلا حالة");
    expect(describeDbError({ error: { message: "column x does not exist" }, status: 400, statusText: "Bad Request" }).message)
      .toBe("column x does not exist — الحالة 400 Bad Request");
  });

  it("لا مكدّس لما ليس Error", () => {
    expect(errorStack({ message: "x" })).toBeNull();
    expect(errorStack(new Error("x"))).toBeTypeOf("string");
  });

  it("القصّ لا يمسّ ما هو أقصر من الحدّ", () => {
    expect(truncate("abc", 10)).toBe("abc");
  });
});
