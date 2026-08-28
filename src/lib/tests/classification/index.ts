// Shared USCS (ASTM D2487) + AASHTO (M145 / ASTM D3282) soil classification engine.
// Pure functions; consumed by the Atterberg module (and any test with gradation + LL/PI).
// Citations: ASTM D2487-17e1 Table 1; A-line PI=0.73(LL−20), U-line PI=0.9(LL−8);
// AASHTO M145 GI=(F−35)[0.2+0.005(LL−40)]+0.01(F−15)(PI−10) (FHWA / Memphis / TransCalc).

import { roundTo } from "../num";

export type ClassificationInput = {
  fines: number;            // % passing No.200
  gravel: number;           // % gravel (of total)
  sand: number;             // % sand (of total)
  cu?: number | null;
  cc?: number | null;
  ll?: number | null;       // liquid limit
  pi?: number | null;       // plasticity index
  p10?: number | null;      // % passing No.10 (AASHTO A-1/A-3)
  p40?: number | null;      // % passing No.40
  organic?: boolean;
};

export type ClassificationResult = {
  uscs: { symbol: string; nameAr: string } | null;
  aashto: { group: string; groupIndex: number; ratingAr: string } | null;
};

export const aLine = (ll: number) => 0.73 * (ll - 20);
export const uLine = (ll: number) => 0.9 * (ll - 8);

/** Whether fines plot as clay (C), silt (M), or the CL-ML hatched zone — on the plasticity chart. */
function finesClass(ll: number, pi: number): "C" | "M" | "CL-ML" {
  const onAbove = pi >= aLine(ll);
  if (pi < 4) return "M";
  if (pi <= 7) return onAbove ? "CL-ML" : "M";
  return onAbove ? "C" : "M";
}

const COARSE_NAME: Record<string, string> = {
  GW: "حصى جيّد التدرّج", GP: "حصى رديء التدرّج", GM: "حصى طَميي", GC: "حصى طيني",
  SW: "رمل جيّد التدرّج", SP: "رمل رديء التدرّج", SM: "رمل طَميي", SC: "رمل طيني",
};
/*
 * ‏**الاسمِ مفصولٌ إلى موصوفٍ وصفة — لأنَّ العربيّة تؤخّر النعت.**
 *
 * ‏كانت الأسماء سلاسلَ واحدةً تُسبَق بـ«رملي » أو «حصوي »، فيخرج على الورقة
 * ‏«رملي طين منخفض اللدونة» — ترتيبٌ إنجليزيٌّ (`Sandy lean clay`) منقولٌ كما هو،
 * ‏وليس عربيًّا. والصواب «طين رملي منخفض اللدونة»: النعت بعد منعوته.
 *
 * ‏ولم يُرَ الخللُ طوال الوقت لأنَّ الاسم لم يكن يُطبَع أصلًا — صفّا التصنيف كانا
 * ‏يسقطان من الكشف بصمت. فلمّا ظهَرا ظهَر معهما هذا.
 */
const FINE_NAME: Record<string, { head: string; qual?: string }> = {
  CL: { head: "طين", qual: "منخفض اللدونة" },
  CH: { head: "طين", qual: "عالي اللدونة" },
  ML: { head: "طَمي" },
  MH: { head: "طَمي", qual: "مرن" },
  "CL-ML": { head: "طين", qual: "طَميي" },
  OL: { head: "طين/طَمي", qual: "عضوي" },
  OH: { head: "طين/طَمي", qual: "عضوي عالي اللدونة" },
  PT: { head: "خُث (Peat)" },
};

/** ‏يُركّب اسمُ التربة الناعمة والنعتُ بعد منعوته لا قبله. */
function fineName(symbol: string, coarseAdj?: string): string {
  const parts = FINE_NAME[symbol];
  if (!parts) return symbol;
  return [parts.head, coarseAdj, parts.qual].filter(Boolean).join(" ");
}

export function classifyUSCS(i: ClassificationInput): { symbol: string; nameAr: string } | null {
  const F = i.fines;
  const plus200 = 100 - F;
  const gravel = i.gravel, sand = i.sand;

  if (F >= 50) {
    // fine-grained — needs LL/PI
    if (i.ll == null || i.pi == null) return null;
    const ll = i.ll, pi = i.pi;
    let symbol: string;
    if (i.organic) symbol = ll >= 50 ? "OH" : "OL";
    else if (ll < 50) { const fc = finesClass(ll, pi); symbol = fc === "C" ? "CL" : fc === "CL-ML" ? "CL-ML" : "ML"; }
    else symbol = pi >= aLine(ll) ? "CH" : "MH";
    // name modifiers from coarse content (tie → sand, per the gravel > sand rule below)
    let name =
      plus200 >= 30
        ? fineName(symbol, gravel > sand ? "حصوي" : "رملي")
        : fineName(symbol);
    if (plus200 >= 15 && plus200 < 30) name += gravel > sand ? " مع حصى" : " مع رمل";
    return { symbol, nameAr: name };
  }

  // coarse-grained — D2487: gravels require % gravel > % sand; the exact tie is a SAND.
  const isGravel = gravel > sand;
  const G = isGravel ? "G" : "S";
  // D2487 cannot assign W vs P without both Cu and Cc — branches that need the call return null instead of guessing "P".
  const gradationKnown = i.cu != null && i.cc != null;
  const wellGraded = gradationKnown && (isGravel ? i.cu! >= 4 : i.cu! >= 6) && i.cc! >= 1 && i.cc! <= 3;
  const gradeSym = `${G}${wellGraded ? "W" : "P"}`;

  let symbol: string;
  if (F < 5) {
    if (!gradationKnown) return null;
    symbol = gradeSym; // clean
  } else if (F > 12) {
    if (i.ll == null || i.pi == null) return null;
    const fc = finesClass(i.ll, i.pi);
    symbol = fc === "C" ? `${G}C` : fc === "M" ? `${G}M` : `${G}C-${G}M`;
  } else {
    // 5–12% fines → dual symbol
    if (i.ll == null || i.pi == null || !gradationKnown) return null;
    const fc = finesClass(i.ll, i.pi);
    const finesSym = fc === "C" ? `${G}C` : `${G}M`;
    symbol = `${gradeSym}-${finesSym}`;
  }

  const base = COARSE_NAME[symbol.split("-")[0]] ?? symbol;
  let name = base;
  // "with sand"/"with gravel" if the OTHER coarse type ≥15% of total
  if (isGravel && sand >= 15) name += " مع رمل";
  else if (!isGravel && gravel >= 15) name += " مع حصى";
  return { symbol, nameAr: name };
}

export function classifyAASHTO(i: ClassificationInput): { group: string; groupIndex: number; ratingAr: string } | null {
  const F = i.fines;
  if (i.ll == null || i.pi == null) {
    // A-3 / A-1 may still apply for non-plastic granular, but be conservative
    if (!(F <= 35)) return null;
  }
  const ll = i.ll ?? 0, pi = i.pi ?? 0;

  let group: string;
  let isA2_67 = false;
  if (F <= 35) {
    // granular — left-to-right elimination (A-1/A-3 need No.10/No.40; fall through to A-2 if absent)
    if (i.p10 != null && i.p40 != null && i.p10 <= 50 && i.p40 <= 30 && F <= 15 && pi <= 6) group = "A-1-a";
    else if (i.p40 != null && i.p40 <= 50 && F <= 25 && pi <= 6) group = "A-1-b";
    else if (i.p40 != null && i.p40 >= 51 && F <= 10 && pi === 0) group = "A-3";
    else if (ll <= 40 && pi <= 10) group = "A-2-4";
    else if (ll >= 41 && pi <= 10) group = "A-2-5";
    else if (ll <= 40 && pi >= 11) { group = "A-2-6"; isA2_67 = true; }
    else { group = "A-2-7"; isA2_67 = true; }
  } else {
    // silt-clay
    if (ll <= 40 && pi <= 10) group = "A-4";
    else if (ll >= 41 && pi <= 10) group = "A-5";
    else if (ll <= 40 && pi >= 11) group = "A-6";
    else group = pi <= ll - 30 ? "A-7-5" : "A-7-6";
  }

  // Group Index
  const zeroGI = ["A-1-a", "A-1-b", "A-2-4", "A-2-5", "A-3"];
  let gi: number;
  if (zeroGI.includes(group)) gi = 0;
  else if (isA2_67) gi = 0.01 * (F - 15) * (pi - 10);
  else gi = (F - 35) * (0.2 + 0.005 * (ll - 40)) + 0.01 * (F - 15) * (pi - 10);
  gi = Math.max(0, Math.round(gi));

  const ratingAr = gi <= 1 ? "ممتاز إلى جيّد كطبقة أساس" : gi <= 4 ? "جيّد" : gi <= 9 ? "متوسط" : gi <= 19 ? "ضعيف" : "ضعيف جدًا";
  return { group: `${group}(${gi})`, groupIndex: gi, ratingAr };
}

export function classifySoil(i: ClassificationInput): ClassificationResult {
  return { uscs: classifyUSCS(i), aashto: classifyAASHTO(i) };
}

export { roundTo };
