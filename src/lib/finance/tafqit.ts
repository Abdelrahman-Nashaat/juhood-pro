/**
 * تفقيط — Saudi Riyal amount in Arabic words, for the printed tax invoice.
 *
 * Covers 0 → billions with riyals + halalas, with number–noun agreement (تمييز العدد):
 *   1  → «ريال سعودي واحد»            2  → «ريالان سعوديان»
 *   3–10  → «ريالات سعودية»           11–99 → «ريالًا سعوديًّا» (منصوب)
 *   multiples of 100/1000 → «ريال سعودي» (مضاف)، والمثنى المضاف يفقد نونه: «مئتا/ألفا ريال»
 * Halala is feminine → «هللة واحدة / هللتان / ثلاث هللات / خمسون هللة».
 * Deterministic + pure so it is unit-tested.
 */

const ONES = [
  "", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة",
  "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر",
  "سبعة عشر", "ثمانية عشر", "تسعة عشر",
];
// Feminine forms for a feminine counted noun (هللة): units invert gender, teens are feminine.
const ONES_F = [
  "", "واحدة", "اثنتان", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع",
  "عشر", "إحدى عشرة", "اثنتا عشرة", "ثلاث عشرة", "أربع عشرة", "خمس عشرة", "ست عشرة",
  "سبع عشرة", "ثماني عشرة", "تسع عشرة",
];
// In compounds (21, 31, …) feminine «واحدة/اثنتان» become «إحدى/اثنتان».
const UNIT_F_COMPOUND = ["", "إحدى", "اثنتان", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع"];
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

/** 1–99 in words agreeing with a FEMININE counted noun (for halalas). */
function femUnder100(n: number): string {
  if (n < 20) return ONES_F[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${UNIT_F_COMPOUND[o]} و${TENS[t]}` : TENS[t];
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

/** Riyal amount with correct tamyiz. */
function riyalPhrase(n: number): string {
  if (n === 0) return "صفر ريال سعودي";
  const lastTwo = n % 100;

  if (lastTwo === 1) {
    // «…ومئة وريال سعودي واحد» — the single riyal is the counted noun, «واحد» follows it.
    const head = n > 1 ? `${integerToArabic(n - 1)} و` : "";
    return `${head}ريال سعودي واحد`;
  }
  if (lastTwo === 2) {
    const head = n > 2 ? `${integerToArabic(n - 2)} و` : "";
    return `${head}ريالان سعوديان`;
  }
  if (lastTwo === 0) {
    // Exact hundreds/thousands: tamyiz is a singular مضاف إليه, and a trailing dual loses its ن.
    const words = integerToArabic(n)
      .replace(/مئتان$/, "مئتا")
      .replace(/ألفان$/, "ألفا")
      .replace(/مليونان$/, "مليونا")
      .replace(/ملياران$/, "مليارا");
    return `${words} ريال سعودي`;
  }
  const words = integerToArabic(n);
  if (lastTwo >= 3 && lastTwo <= 10) return `${words} ريالات سعودية`;
  return `${words} ريالًا سعوديًّا`; // 11–99 → منصوب
}

/** Halala amount (1–99, feminine counted noun). */
function halalaPhrase(h: number): string {
  if (h === 1) return "هللة واحدة";
  if (h === 2) return "هللتان";
  if (h <= 10) return `${femUnder100(h)} هللات`;
  return `${femUnder100(h)} هللة`;
}

/** Full تفقيط string for an SAR amount, e.g. 1495.50 → "فقط ألف وأربعمئة وخمسة وتسعون ريالًا سعوديًّا وخمسون هللة لا غير". */
export function tafqitSAR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0;
  let riyals = Math.floor(safe + 1e-9);
  let halalas = Math.round((safe - riyals) * 100);
  // Carry: rounding the fraction can yield 100 halalas (e.g. 2.999 → 100) — that is one whole
  // riyal, not «١٠٠ هللة» (femUnder100(100) would read TENS[10] = undefined). Roll it up.
  if (halalas >= 100) { riyals += Math.floor(halalas / 100); halalas %= 100; }
  const halalaWords = halalas > 0 ? ` و${halalaPhrase(halalas)}` : "";
  return `فقط ${riyalPhrase(riyals)}${halalaWords} لا غير`;
}
