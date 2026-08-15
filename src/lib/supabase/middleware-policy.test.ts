import { describe, it, expect } from "vitest";
import { decide, fetchWithTimeout, hasAuthCookie, isPublic, skipsAuth } from "./middleware-policy";

/** ‏نداء لا يردّ أبدًا — يرفض عند القطع وحده، كخادم متعثّر تمامًا. */
const neverResponds: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
  });

describe("fetchWithTimeout", () => {
  it("‏يقطع الاتصال بعد المهلة بدل أن ينتظره — هذا ما يمنع الـ504", async () => {
    let seen: AbortSignal | undefined;
    const f = fetchWithTimeout(20, (input, init) => {
      seen = init?.signal ?? undefined;
      return neverResponds(input, init);
    });
    await expect(f("https://example.invalid")).rejects.toThrow();
    expect(seen?.aborted).toBe(true);
  });

  it("‏يمرّر الطلب كما هو حين يردّ الخادم في الوقت", async () => {
    const f = fetchWithTimeout(1_000, async () => new Response("ok"));
    await expect((await f("https://example.invalid")).text()).resolves.toBe("ok");
  });

  it("‏لا يبتلع إشارة المنادي: القطع من أيّ الجهتين يقطع", async () => {
    const caller = new AbortController();
    const f = fetchWithTimeout(60_000, neverResponds);
    const p = f("https://example.invalid", { signal: caller.signal });
    caller.abort(new Error("ألغاه المنادي"));
    await expect(p).rejects.toThrow("ألغاه المنادي");
  });
});

describe("skipsAuth", () => {
  it("‏يُعفي المسارات التي لا تحتاج مستخدمًا من نداء الشبكة", () => {
    expect(skipsAuth("/verify")).toBe(true);
    expect(skipsAuth("/verify/abc123")).toBe(true);
    expect(skipsAuth("/api/health")).toBe(true);
    expect(skipsAuth("/api/cron/calibration-alerts")).toBe(true);
  });

  it("‏لا يُعفي /login: هو عامّ لكنه يحوّل الداخل أصلًا إلى لوحته", () => {
    expect(skipsAuth("/login")).toBe(false);
    expect(isPublic("/login")).toBe(true);
  });

  it("‏لا يُعفي /auth: مسار تبادل الرمز يضبط الكعكات", () => {
    expect(skipsAuth("/auth/callback")).toBe(false);
    expect(isPublic("/auth/callback")).toBe(true);
  });

  it("‏لا يبتلع مسارًا يبدأ بالاسم نفسه دون حدّ الشرطة", () => {
    expect(skipsAuth("/verifying-secrets")).toBe(false);
    expect(isPublic("/loginx")).toBe(false);
  });

  it("‏لا يُعفي صفحات التطبيق", () => {
    expect(skipsAuth("/dashboard")).toBe(false);
    expect(skipsAuth("/tests/abc")).toBe(false);
  });
});

describe("hasAuthCookie", () => {
  it("‏يتعرّف على كعكة الجلسة ومقاطعها", () => {
    expect(hasAuthCookie(["sb-abcdefgh-auth-token"])).toBe(true);
    expect(hasAuthCookie(["sb-abcdefgh-auth-token.0", "sb-abcdefgh-auth-token.1"])).toBe(true);
  });

  it("‏غيابها يعني «مجهول يقينًا» فلا يُسأل الخادم", () => {
    expect(hasAuthCookie([])).toBe(false);
    expect(hasAuthCookie(["theme", "preview-access"])).toBe(false);
    // ‏كعكة Supabase أخرى ليست جلسة
    expect(hasAuthCookie(["sb-abcdefgh-provider-token"])).toBe(false);
  });
});

describe("decide", () => {
  it("‏المستخدم يمرّ، وعلى /login يُساق إلى لوحته", () => {
    expect(decide("user", "/tests/abc")).toEqual({ kind: "continue" });
    expect(decide("user", "/login")).toEqual({ kind: "to-dashboard" });
  });

  it("‏المجهول يمرّ على العامّ ويُردّ عن المحميّ", () => {
    expect(decide("anonymous", "/verify/abc")).toEqual({ kind: "continue" });
    expect(decide("anonymous", "/login")).toEqual({ kind: "continue" });
    expect(decide("anonymous", "/dashboard")).toEqual({ kind: "to-login" });
  });

  it("‏«لا نعلم» تُغلق لا تفتح — تعذُّر التحقّق ليس إذنًا", () => {
    expect(decide("unknown", "/dashboard")).toEqual({ kind: "to-login" });
    expect(decide("unknown", "/certificates/abc")).toEqual({ kind: "to-login" });
  });

  it("‏و«لا نعلم» على /login تمرّ، وإلّا دارت إعادة التوجيه على نفسها", () => {
    expect(decide("unknown", "/login")).toEqual({ kind: "continue" });
  });
});
