/**
 * Physical geometry of the sample-label sheets, in millimetres.
 *
 * ⚠️ **Nothing here is proof that labels land on die-cut boundaries.** No automated test
 * can check that — it needs one sheet through the real printer with the real paper.
 * What the tests below *can* prove is that every slot is inside the A4 page and that no
 * two slots overlap, which is the class of error that produces a whole ruined sheet. The
 * `?guides=1` outline print exists so the first sheet can be held against the stock
 * before anything sticky is wasted.
 *
 * Avery dimensions are the manufacturer's published template values. They are the two
 * most widely stocked A4 label sheets, deliberately, so the lab can use paper it may
 * already own instead of ordering something first.
 */

export type LabelPreset = {
  id: string;
  nameAr: string;
  descAr: string;
  /** ما الورق المقصود — لاصق مقصوص مسبقًا أم ورق عادي يُقَص ويُربَط. */
  media: "adhesive" | "plain";
  /** هامش الصفحة من الأعلى ومن اليسار (مم). */
  marginTop: number;
  marginLeft: number;
  labelWidth: number;
  labelHeight: number;
  columns: number;
  rows: number;
  /** المسافة بين ملصق وآخر (مم) — أفقيًّا ورأسيًّا. */
  gapX: number;
  gapY: number;
};

export const PAGE_WIDTH_MM = 210;
export const PAGE_HEIGHT_MM = 297;

export const LABEL_PRESETS: LabelPreset[] = [
  {
    id: "avery-l7160",
    nameAr: "٢١ ملصقًا لاصقًا (63.5 × 38.1 مم)",
    descAr: "‏Avery L7160 / J8160 — أشيع ورق ملصقات A4 في السوق. للعلب والعبوات المغلقة.",
    media: "adhesive",
    marginTop: 15.1,
    marginLeft: 7.2,
    labelWidth: 63.5,
    labelHeight: 38.1,
    columns: 3,
    rows: 7,
    gapX: 2.5,
    gapY: 0,
  },
  {
    id: "avery-l7165",
    nameAr: "٨ ملصقات كبيرة (99.1 × 67.7 مم)",
    descAr: "‏Avery L7165 / J8165 — ملصق كبير يتّسع لخطّ يد إضافي على الموقع.",
    media: "adhesive",
    marginTop: 13,
    marginLeft: 4.65,
    labelWidth: 99.1,
    labelHeight: 67.7,
    columns: 2,
    rows: 4,
    gapX: 2.5,
    gapY: 0,
  },
  {
    /*
     * ورق عادي يُقَص ويُربَط. ليس بديلًا احتياطيًّا بل الخيار الصحيح لأكياس التربة:
     * الكيس مبلول ومغبَّر، واللاصق الورقي عليه يسقط — والبطاقة المربوطة هي المتعارف
     * عليه في أعمال الجسّات والتربة. ولا يحتاج شراء أي ورق خاصّ للبدء اليوم.
     */
    id: "tag-a4-8",
    nameAr: "٨ بطاقات تُقَص وتُربَط (92 × 65 مم)",
    descAr: "ورق A4 عادي — للأكياس المبلولة والمغبَّرة حيث لا يثبت اللاصق. تُقَص وتُربَط بخيط.",
    media: "plain",
    marginTop: 9.5,
    marginLeft: 10,
    labelWidth: 92,
    labelHeight: 65,
    columns: 2,
    rows: 4,
    gapX: 6,
    gapY: 6,
  },
];

export const DEFAULT_PRESET_ID = "avery-l7160";

export function findPreset(id: string | undefined | null): LabelPreset {
  return LABEL_PRESETS.find((p) => p.id === id) ?? LABEL_PRESETS[0];
}

export function labelsPerSheet(p: LabelPreset): number {
  return p.columns * p.rows;
}

export type Slot = { top: number; left: number; width: number; height: number };

/** موضع الملصق رقم `index` داخل الورقة (صفر-أساس)، بالمليمتر من أعلى الصفحة ويسارها. */
export function slotAt(p: LabelPreset, index: number): Slot {
  const col = index % p.columns;
  const row = Math.floor(index / p.columns) % p.rows;
  return {
    left: p.marginLeft + col * (p.labelWidth + p.gapX),
    top: p.marginTop + row * (p.labelHeight + p.gapY),
    width: p.labelWidth,
    height: p.labelHeight,
  };
}

/** يُقسّم قائمة الملصقات إلى ورقات. لا ورقة بلا ملصق واحد على الأقل. */
export function paginate<T>(items: T[], p: LabelPreset): T[][] {
  const per = labelsPerSheet(p);
  const sheets: T[][] = [];
  for (let i = 0; i < items.length; i += per) sheets.push(items.slice(i, i + per));
  return sheets;
}
