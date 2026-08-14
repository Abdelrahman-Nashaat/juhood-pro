import { describe, it, expect } from "vitest";
import {
  createErrorThrottle, fingerprintOf, newErrorRef,
  MAX_PER_FINGERPRINT, MAX_PER_WINDOW, THROTTLE_WINDOW_MS,
} from "./fingerprint";

describe("fingerprintOf", () => {
  it("الخطأ نفسه بمعرّفات صفوف مختلفة = مجموعة واحدة", () => {
    const a = fingerprintOf("reports.mirror_failed", 'insert failed for report 3f6c1a52-2b7e-4d21-9a10-0b8e5c7d4f11');
    const b = fingerprintOf("reports.mirror_failed", 'insert failed for report 9a1b2c3d-4e5f-6071-8293-a4b5c6d7e8f9');
    expect(a).toBe(b);
  });

  it("الأرقام المتغيّرة لا تُنشئ مجموعة جديدة", () => {
    expect(fingerprintOf("e", "timeout after 3011ms")).toBe(fingerprintOf("e", "timeout after 91ms"));
  });

  it("حدثان مختلفان لا يندمجان مهما تشابهت الرسالة", () => {
    expect(fingerprintOf("a", "same")).not.toBe(fingerprintOf("b", "same"));
  });

  it("المسار جزء من الهوية — الخطأ نفسه في صفحتين مشكلتان", () => {
    expect(fingerprintOf("e", "m", "/reports/[id]")).not.toBe(fingerprintOf("e", "m", "/tests/[id]"));
  });

  it("ثابتة الطول وقابلة لفهرس نصّي", () => {
    expect(fingerprintOf("e", "m")).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("newErrorRef", () => {
  it("شكل يُملى في الهاتف: أربعة-أربعة، بلا محارف ملتبسة", () => {
    for (let i = 0; i < 200; i++) {
      const ref = newErrorRef();
      expect(ref).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      expect(ref).not.toMatch(/[01OI]/);
    }
  });

  it("لا يتكرّر عمليًّا", () => {
    const s = new Set(Array.from({ length: 500 }, () => newErrorRef()));
    expect(s.size).toBe(500);
  });
});

describe("createErrorThrottle", () => {
  it("يمرّر حتى السقف ثم يمنع داخل النافذة نفسها", () => {
    const t = createErrorThrottle();
    const now = 1_000_000;
    for (let i = 0; i < MAX_PER_FINGERPRINT; i++) expect(t.allow("fp1", now)).toBe(true);
    expect(t.allow("fp1", now)).toBe(false);
  });

  it("بصمة مخنوقة لا تخنق غيرها — عطل ثانٍ يبقى مرئيًّا", () => {
    const t = createErrorThrottle();
    const now = 1_000_000;
    for (let i = 0; i < MAX_PER_FINGERPRINT + 5; i++) t.allow("noisy", now);
    expect(t.allow("quiet", now)).toBe(true);
  });

  it("النافذة تنتهي فيعود المرور", () => {
    const t = createErrorThrottle();
    const now = 1_000_000;
    for (let i = 0; i < MAX_PER_FINGERPRINT + 1; i++) t.allow("fp1", now);
    expect(t.allow("fp1", now)).toBe(false);
    expect(t.allow("fp1", now + THROTTLE_WINDOW_MS + 1)).toBe(true);
  });

  it("سقف عام يوقف عاصفة بصمات متفرّقة", () => {
    const t = createErrorThrottle();
    const now = 1_000_000;
    for (let i = 0; i < MAX_PER_WINDOW; i++) expect(t.allow(`fp${i}`, now)).toBe(true);
    expect(t.allow("fp-brand-new", now)).toBe(false);
  });
});
