import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runTestCalc } from "@/lib/tests/run";
import { KNOWN_FIXTURES } from "@/lib/tests/known-fixtures";
import type { TestKey } from "@/lib/types";

/**
 * ‏**حارسُ القراءة يجب أن يوافق نوعَ ما يقرأ — وإلّا حذف الحقلَ بلا صوت.**
 *
 * ‏كتب كشفُ حدود أتربرغ `s(summary.uscs)`، و`s()` تُرجع `null` لأيّ كائن،
 * ‏و`summary.uscs` كائنٌ `{ symbol, nameAr }`. فسقط الشرطُ دائمًا و**لم يُطبع صفَّا
 * ‏التصنيف قطّ** — وهو طلبُ المالك رقم ٢٠ بعينه. لا خطأ في الطرفية، ولا فراغٌ في
 * ‏مكانه: الصفُّ يُحذف كأنّه لم يُطلب.
 *
 * ‏ولا يكفي أن يُصلَح موضعُه: النمطُ ممكنٌ في كلّ قراءةٍ محروسة. فهذا الفحص يقابل
 * ‏**نوعَ القيمة وقت التشغيل** (من تشغيل وحدة الحساب على بيانات «الجواب المعروف»)
 * ‏بـ**الحارس المكتوب في مصدر الكشف**، ويسقط عند أوّل تنافر.
 */

/*
 * ‏**المدى — مقروءًا لا مفترَضًا، ومنسوبًا إلى وحدته.**
 *
 * ‏نسختُه الأولى طابقت `summary.x` وحدَها: **٤٧ قراءةً من ٩٠**. وبقيّتُها تقرأ من
 * ‏عناصر الصفوف (`iv.uscs` · `p.rd` · `r.label`) ومن المدخلات الخام (`raw?.blows`) —
 * ‏وهي المواضعُ نفسُها التي وقع فيها العيب. وخُضرةٌ تُقرأ «كلُّ قراءةٍ محروسة سليمة»
 * ‏وتعني «كلُّ قراءةٍ من `summary`» هي عينُ عمى المدى في `a11y-sweep`.
 *
 * ‏ثم وسّعتُه بخريطةِ أنواعٍ **واحدةٍ بالمفتاح** فأعطى ثلاثةَ إنذاراتٍ كاذبة: `uscs`
 * ‏في كشف الجسّة سلسلةٌ يكتبها الفنيّ، وهو في أتربرغ كائنٌ من محرّك التصنيف —
 * ‏فاتّحد النوعان وأُدين الصحيح. فصار النَّسَبُ إلى الوحدة: يُقطَّع المصدر عند حدود
 * ‏مكوّناته، وتُقاس أنواعُ كلّ مكوّنٍ من بيانةِ **وحدته هو**.
 *
 * ‏**وحدُّه المعلَن:** لا يُحكَم على مفتاحٍ لا تُخرجه بيانةُ وحدته (فرعٌ لم يُسلَك)،
 * ‏ولا تُطابَق القراءةُ بفهرس (`r.values[ci]`) ولا بمتغيّرٍ محسوب.
 */

const DIR = __dirname;

/** ‏التعليقات تُنزع قبل المطابقة: أوّل تشغيلٍ أمسك `s(summary.uscs)` المكتوبة **داخل شرح
 * ‏`sIn`** — وصفَ العيب لا العيب. وتركُها كان يعني إطفاءَ فحصٍ يعمل لأجل تعليق. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/**
 * ‏اسمُ المكوّن ⇐ مفتاحُ الوحدة. `Record<TestKey, …>` غيرُ جزئيّ عمدًا: وحدةُ فحصٍ
 * ‏جديدةٌ تكسر البناء حتى يُنسَب كشفُها إليها، فلا يبقى كشفٌ خارج المقياس بصمت.
 */
const COMPONENT_OF: Record<TestKey, string> = {
  moisture: "MoistureWorksheet",
  proctor: "ProctorWorksheet",
  sieve: "SieveWorksheet",
  atterberg: "AtterbergWorksheet",
  field_density: "FieldDensityWorksheet",
  cbr: "CbrWorksheet",
  plate_load: "PlateLoadWorksheet",
  chemical: "ChemicalWorksheet",
  spt: "SptWorksheet",
};
const KEY_OF_COMPONENT = new Map(Object.entries(COMPONENT_OF).map(([k, c]) => [c, k as TestKey]));

type Read = { file: string; owner: TestKey | null; guard: "s" | "n"; obj: string; key: string };

/** ‏يُقطَّع الملفّ عند `export function XWorksheet` فتُنسَب كلُّ قراءةٍ إلى كشفها. */
function guardedReads(): Read[] {
  const out: Read[] = [];
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".tsx"))) {
    const text = stripComments(readFileSync(join(DIR, f), "utf8"));
    const bounds = [...text.matchAll(/export function ([A-Za-z0-9_]+)\s*\(/g)].map((m) => ({
      at: m.index!,
      owner: KEY_OF_COMPONENT.get(m[1]) ?? null,
    }));
    const ownerAt = (i: number): TestKey | null => {
      let owner: TestKey | null = null;
      for (const b of bounds) { if (b.at > i) break; owner = b.owner; }
      return owner;
    };
    for (const m of text.matchAll(/\b([sn])\(\s*([A-Za-z_$][A-Za-z_0-9$]*)\??\.([A-Za-z_0-9]+)\s*\)/g)) {
      out.push({ file: f, owner: ownerAt(m.index!), guard: m[1] as "s" | "n", obj: m[2], key: m[3] });
    }
  }
  return out;
}

/** ‏كلُّ مفتاحٍ يظهر في `summary` أو `raw` لوحدةٍ بعينها — إلى العمق — وأنواعُه المرصودة. */
function typesPerModule(): Map<TestKey, Map<string, Set<string>>> {
  const all = new Map<TestKey, Map<string, Set<string>>>();
  for (const [key, fx] of Object.entries(KNOWN_FIXTURES)) {
    const run = runTestCalc(key, fx.raw);
    expect(run.ok, `${key}: تعذّر الحساب — فالأنواع تُقاس على تسعة كشوف لا ثمانية`).toBe(true);
    if (!run.ok) continue;
    const types = new Map<string, Set<string>>();
    const walk = (v: unknown, depth: number) => {
      if (v == null || depth > 6 || typeof v !== "object") return;
      if (Array.isArray(v)) { for (const el of v) walk(el, depth + 1); return; }
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        /*
         * ‏`citations` **لا يُمشى فيه**: خريطةٌ مفاتيحُها أسماءُ الحقول نفسِها وقيمُها
         * ‏نصوصُ المصادر (`{ rc: "…", n60: "…" }`). فلو حُسبت لَاتَّحد نوعُ كلّ حقلٍ
         * ‏رقميٍّ بالسلسلة وأُدين حارسُه الصحيح — وقد وقع: `n(summary.rc)` و`n(iv.n60)`
         * ‏و`n(iv.n1_60)` أُنذر عليها وهي سليمة. الإنذارُ الكاذب يُطفئ الفحص.
         */
        if (k === "citations") continue;
        if (val != null) {
          const t = Array.isArray(val) ? "array" : typeof val;
          if (!types.has(k)) types.set(k, new Set());
          types.get(k)!.add(t);
        }
        walk(val, depth + 1);
      }
    };
    walk(run.result.summary, 0);
    walk(fx.raw, 0);
    all.set(key as TestKey, types);
  }
  return all;
}

describe("حارسُ قراءة قيمةٍ يوافق نوعَها", () => {
  const reads = guardedReads();

  it("‏المدى مقيسٌ: القراءات المحروسة كلُّها، ومنسوبةً إلى كشوفها", () => {
    expect(reads.length, "لا قراءاتٍ — تغيّر شكلُ الكشوف والمطابقةُ صارت عمياء").toBeGreaterThan(80);
    expect(
      reads.filter((r) => r.obj !== "summary").length,
      "لا قراءةَ من عنصر صفٍّ ولا من المدخلات الخام — عاد المدى ضيّقًا",
    ).toBeGreaterThan(30);
    /*
     * ‏**كلُّ كشفٍ يُعثَر عليه في المصدر** — وإلّا فقراءاتُه تُنسب إلى جاره أو تسقط.
     * ‏أمّا أن يخلوَ كشفٌ من قراءةٍ محروسة فليس عيبًا: كشفا الكثافة الحقلية وقرص
     * ‏التحميل يأخذان ملخّصًا **مُنمَّطًا** فلا يحتاجان حارسًا أصلًا — سبعةٌ من تسعة
     * ‏تُقاس هنا، والاثنان يحرسهما المُصرِّف. والعددُ مكتوبٌ ليُنتبَه إن هبط.
     */
    const sourceText = readdirSync(DIR)
      .filter((x) => x.endsWith(".tsx"))
      .map((x) => readFileSync(join(DIR, x), "utf8"))
      .join("\n");
    for (const [key, comp] of Object.entries(COMPONENT_OF)) {
      expect(sourceText.includes(`export function ${comp}(`), `${key}: لا مكوّن باسم ${comp}`).toBe(true);
    }
    const owners = new Set(reads.map((r) => r.owner).filter(Boolean));
    expect(owners.size, `كشوفٌ ذاتُ قراءاتٍ محروسة: ${[...owners].join("، ")}`).toBe(7);
  });

  it("‏لا حارسَ يقرأ نوعًا لا تُرجعه قيمةُ وحدته أبدًا", () => {
    const perModule = typesPerModule();
    const faults: string[] = [];
    for (const r of reads) {
      if (!r.owner) continue; // ‏معينٌ مشترك خارج أيّ كشف — لا وحدةَ تُقاس عليها
      const seen = perModule.get(r.owner)?.get(r.key);
      if (!seen || seen.size === 0) continue; // ‏لا بيانةَ تُخرجه — لا حكم
      const want = r.guard === "s" ? "string" : "number";
      if (!seen.has(want)) {
        faults.push(
          `${r.owner} (${r.file}): \`${r.guard}(${r.obj}.${r.key})\` — والقيمة ${[...seen].join("/")} ` +
            `لا ${want}؛ الحارسُ يُرجع null فيُحذف الحقل بصمت`,
        );
      }
    }
    const uniq = [...new Set(faults)];
    expect(uniq, uniq.join("\n")).toEqual([]);
  });
});
