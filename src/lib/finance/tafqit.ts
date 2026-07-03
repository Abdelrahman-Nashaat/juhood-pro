/**
 * تفقيط — Saudi Riyal amount in Arabic words, for the printed tax invoice.
 *
 * Covers 0 → billions with riyals + halalas. Grammar is kept deliberately simple and universally
 * readable ("ريال سعودي" / "هللة" in the nominative singular); full case/gender agreement
 * (tamyiz) is a documented M6 refinement. Deterministic + pure so it is unit-tested.
 */

const ONES = [
  "", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة",
  "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر",
  "سبعة عشر", "ثمانية عشر", "تسعة عشر",
];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUNDREDS = ["", "مئة", "مئتان", "ثلاثمئة", "أربعمئة", "خمسمئة", "ستمئة", "سبعمئة", "ثمانمئة", "تسعمئة"];

function under1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rem) {
    if (rem < 20) parts.push(ONES[rem]);
    else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      parts.push(o ? `${ONES[o]} و${TENS[t]}` : TENS[t]);
    }
  }
  return parts.join(" و");
}

const SCALES = [
  { div: 1_000_000_000, one: "مليار", two: "ملياران", few: "مليارات" },
  { div: 1_000_000, one: "مليون", two: "مليونان", few: "ملايين" },
  { div: 1_000, one: "ألف", two: "ألفان", few: "آلاف" },
];

function integerToArabic(n: number): string {
  if (n === 0) return "صفر";
  const parts: string[] = [];
  let rem = n;
  for (const s of SCALES) {
    const count = Math.floor(rem / s.div);
    rem %= s.div;
    if (count === 0) continue;
    if (count === 1) parts.push(s.one);
    else if (count === 2) parts.push(s.two);
    else if (count <= 10) parts.push(`${under1000(count)} ${s.few}`);
    else parts.push(`${under1000(count)} ${s.one}`);
  }
  if (rem) parts.push(under1000(rem));
  return parts.join(" و");
}

/** Full تفقيط string for an SAR amount, e.g. 1495.50 → "فقط ألف وأربعمئة وخمسة وتسعون ريال سعودي وخمسون هللة لا غير". */
export function tafqitSAR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
  const riyals = Math.floor(safe + 1e-9);
  const halalas = Math.round((safe - riyals) * 100);
  const riyalWords = `${integerToArabic(riyals)} ريال سعودي`;
  const halalaWords = halalas > 0 ? ` و${integerToArabic(halalas)} هللة` : "";
  return `فقط ${riyalWords}${halalaWords} لا غير`;
}
