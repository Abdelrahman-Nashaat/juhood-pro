import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { CHART_FONT_PATH, CHART_FONT_FAMILY, chartFontOptions } from "./chart-font";
import { GREEK_FALLBACK_PATH } from "./chart-font";

/**
 * ‏**ما الذي يحرسه هذا الملفّ.**
 *
 * ‏كانت عربيةُ كلّ مخطّطٍ في تصدير Word مربّعاتٍ سوداء أو حروفًا مفكَّكة مقلوبة، وخمسُ
 * ‏مئةِ اختبارٍ خضراء لا تراها: كلُّها تقيس **أرقامًا**، ولا شيءَ فيها ينظر إل **صورة**.
 *
 * ‏فالاختبار هنا يرسم فعلًا ويعدّ الحبر، وله **ضبطٌ سالب**: نفسُ النصّ بلا أيّ خطّ
 * ‏لا يُنتج حبرًا يُذكر. فإن «نجح» الضبطُ السالب يومًا، فالقياسُ لا يقيس شيئًا.
 */

const AR = "الكثافة الجافة ρd — نسبة الدك";

function inkPixels(font: Record<string, unknown>): number {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="80">` +
    `<text x="10" y="50" font-family="${CHART_FONT_FAMILY}" font-size="28" fill="#000">${AR}</text></svg>`;
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 600 }, font }).render();
  const buf = png.asPng();
  // ‏عدّ البايتات وحدها يخدع (ضغط PNG)؛ نقيس مساحة ما رُسم فعلًا.
  const bbox = new Resvg(svg, { fitTo: { mode: "width", value: 600 }, font }).innerBBox();
  return bbox ? Math.round(bbox.width * bbox.height) : (buf.length, 0);
}

describe("خطّ مخطّطات المطبوع", () => {
  it("‏ملفّ الخطّ محزومٌ في المستودع وليس معتمدًا على خطوط المضيف", () => {
    expect(existsSync(CHART_FONT_PATH), `الخطّ مفقود: ${CHART_FONT_PATH}`).toBe(true);
    const magic = readFileSync(CHART_FONT_PATH).subarray(0, 4);
    // ‏TrueType يبدأ بـ00 01 00 00؛ وأيُّ شيءٍ آخر يعني ملفًّا تالفًا أو صفحةَ خطأ نُزِّلت.
    expect([...magic], "الملفّ ليس TrueType سليمًا").toEqual([0x00, 0x01, 0x00, 0x00]);
    expect(existsSync(GREEK_FALLBACK_PATH), "خطّ الرجوع اليونانيّ مفقود").toBe(true);
  });

  it("‏لا يعتمد على خطوط النظام — وإلّا اختلف الإنتاج عن جهاز المطوّر", () => {
    const { font } = chartFontOptions();
    expect(font.loadSystemFonts, "تحميلُ خطوط النظام مُفعَّل — وهو الرهان الذي خسرناه أصلًا").toBe(false);
    expect((font.fontFiles as string[]).length).toBeGreaterThanOrEqual(2);
  });

  it("‏يرسم العربية فعلًا — وبلا خطٍّ لا يرسم شيئًا (ضبطٌ سالب)", () => {
    const withFont = inkPixels(chartFontOptions().font);
    const withoutFont = inkPixels({ fontFiles: [], loadSystemFonts: false });
    expect(withFont, "لم يُرسم نصٌّ عربيّ رغم وجود الخطّ").toBeGreaterThan(2000);
    expect(withoutFont, "الضبط السالب رسم نصًّا بلا خطّ — فالقياس لا يقيس شيئًا").toBeLessThan(withFont / 4);
  });
});
