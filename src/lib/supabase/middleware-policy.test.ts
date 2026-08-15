import { describe, it, expect } from "vitest";
import { decide, hasAuthCookie, isPublic, skipsAuth } from "./middleware-policy";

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
