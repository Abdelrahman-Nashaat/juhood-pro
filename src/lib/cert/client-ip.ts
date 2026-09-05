/**
 * ‏**دلوُ تحديد المعدّل لصفحة التحقّق — من أين يُقرأ عنوانُ الزائر.**
 *
 * ‏كان يُقرأ `x-forwarded-for` ويُؤخذ أوّلُ عنوانٍ فيه. وقلتُ في التخطيط إنّ هذا الرأس
 * ‏«يقبل الحقن» — وهو صحيحٌ **عمومًا** وغيرُ دقيقٍ على منصّتنا: Vercel **تُعيد كتابته**
 * ‏بعنوان العميل. فالخطرُ الحقيقيّ ليس الرأسَ بل **من ينادي الدالّة**: ما دامت
 * `verify_certificate` ‏ممنوحةً لـ`anon` فالمهاجم لا يحتاج رأسًا أصلًا — ينادي الـRPC
 * ‏مباشرةً ويمرّر `p_ip` ما شاء. ولذلك سُحبت المنحة، وصار العنوان يُشتقّ هنا وحده.
 *
 * ‏والترتيب مقصود:
 *  ‏· `x-vercel-forwarded-for` — تضعه المنصّة، ويبقى صحيحًا حتى مع وسيطٍ إضافيّ أمامها.
 *  ‏· `x-real-ip` — بديلٌ تضعه المنصّة كذلك.
 *  ‏· `x-forwarded-for` — آخرًا، وأوّلُ مدخلٍ فيه.
 *
 * ‏**ويُقاس أيُّها يصل فعلًا** على staging قبل الاعتماد عليه — لا يُفترض. ولذلك تُرجع
 * `resolveClientIp` ‏**الرأسَ الذي أجاب** مع القيمة، فيمكن لفحصٍ أن يقول أيَّها استُعمل
 * ‏بدل أن نخمّن.
 *
 * ‏**وIPv6 يُطوى إلى `/64`**: المشغّلون يمنحون المشترك الواحد `/64` كاملة (بل أوسع)،
 * ‏فعدُّ العنوان الكامل يجعل كلَّ طلبٍ دلوًا جديدًا — أي لا حدَّ إطلاقًا. وهذا عيبٌ صامت:
 * ‏الحدُّ يبدو قائمًا وهو لا يعدّ شيئًا.
 */

export type IpSource =
  | "x-vercel-forwarded-for"
  | "x-real-ip"
  | "x-forwarded-for"
  | "none";

export type ResolvedIp = {
  /** ‏الدلو كما يُخزَّن ويُعدّ. `null` حين لا يصل عنوانٌ إطلاقًا. */
  bucket: string | null;
  /** ‏أيُّ رأسٍ أجاب — يُقاس ولا يُفترض. */
  source: IpSource;
};

/** ‏أقلُّ ما نحتاجه من `Headers` — فتُختبر الدالّة بكائنٍ عاديّ. */
export type HeaderReader = { get(name: string): string | null };

const ORDER: Exclude<IpSource, "none">[] = [
  "x-vercel-forwarded-for",
  "x-real-ip",
  "x-forwarded-for",
];

/**
 * ‏يطبّع عنوانًا واحدًا: يزيل الأقواس والمنفذ والمسافات، ويطوي السادس إلى `/64`.
 * ‏يُرجع `null` لما ليس عنوانًا — فلا يصير نصٌّ عشوائيّ دلوًا صالحًا.
 */
export function normalizeIp(raw: string): string | null {
  let s = raw.trim();
  if (!s) return null;

  // ‏`[::1]:443` — الأقواس تعني سادسًا بمنفذ.
  const bracket = /^\[([^\]]+)\](?::\d+)?$/.exec(s);
  if (bracket) s = bracket[1];
  // ‏`1.2.3.4:5678` — رابعٌ بمنفذ. (السادس بلا أقواس يحمل نقطتين كثيرة، فلا يلتبس.)
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(s)) s = s.slice(0, s.lastIndexOf(":"));

  s = s.toLowerCase();

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) {
    // ‏رابعٌ صحيح: كلُّ ثُمانيّةٍ ≤ ٢٥٥. `999.1.1.1` ليس عنوانًا.
    return s.split(".").every((o) => Number(o) <= 255) ? s : null;
  }

  if (s.includes(":")) return ipv6Prefix64(s);
  return null;
}

/**
 * ‏يطوي عنوانًا سادسًا إلى بادئة `/64`، بعد فكّ الاختصار `::`.
 * ‏ويُرجع `null` لما لا يُفكّ — لا يُخمَّن.
 */
function ipv6Prefix64(s: string): string | null {
  if (!/^[0-9a-f:]+$/.test(s)) return null;
  const halves = s.split("::");
  if (halves.length > 2) return null;

  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (head.some((g) => g.length > 4) || tail.some((g) => g.length > 4)) return null;

  let groups: string[];
  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 0) return null;
    groups = [...head, ...Array<string>(fill).fill("0"), ...tail];
  } else {
    if (head.length !== 8) return null;
    groups = head;
  }
  if (groups.some((g) => g === "" || !/^[0-9a-f]{1,4}$/.test(g))) return null;

  // ‏أوّلُ أربع مجموعات = ٦٤ بتًّا. تُكتب بلا أصفارٍ بادئة ليكون الدلو واحدًا مهما كُتب العنوان.
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * ‏يستخرج دلوَ العنوان من رؤوس الطلب.
 *
 * ‏لا يُرجع نصًّا افتراضيًّا عند الغياب: `null` تعني «لا عنوان»، ويقرّر المستدعي ماذا
 * ‏يفعل بها. وقيمةٌ افتراضية هنا كانت ستجمع الجميع في دلوٍ واحد بلا أن يقول أحدٌ ذلك.
 */
export function resolveClientIp(h: HeaderReader): ResolvedIp {
  for (const name of ORDER) {
    const raw = h.get(name);
    if (!raw) continue;
    // ‏الرأسُ قد يحمل سلسلةَ وسطاء — أوّلُ مدخلٍ هو العميل.
    for (const part of raw.split(",")) {
      const ip = normalizeIp(part);
      if (ip) return { bucket: ip, source: name };
    }
  }
  return { bucket: null, source: "none" };
}
