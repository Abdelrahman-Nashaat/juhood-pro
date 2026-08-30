import { describe, it, expect } from "vitest";
import QRCode from "qrcode";
import sharp from "sharp";
import jsQR from "jsqr";

/**
 * ‏**«رمزٌ مطبوع» ادّعاءٌ لا يُصدَّق إلّا بفكٍّ ناجح.**
 *
 * ‏رمزُ الفاتورة كان يُولَّد ١٥٠×١٥٠ لحمولةٍ من ٥٤٠ محرفًا، فلا يفكّه فاكٌّ عند أيّ
 * ‏تكبير — وكان أخضرَ في كلّ مقياسٍ عندنا لأنّ أحدًا لم يحاول قراءته. وهذه ثاني مرّة
 * ‏يخرج فيها رمزٌ ميّت على وثيقةٍ تُسلَّم لعميل.
 *
 * ‏والفحصُ **يفكّ ما نولّده**، لا يفحص المقاس ولا يعدّ البكسلات.
 *
 * ‏و`zatcaQrDataUrl` نفسُها `server-only` فلا تُستورَد في vitest؛ تُعاد الخيارات من
 * ‏الثوابت المعلَنة في الوحدة، وتُقاس. ويُثبَّت هنا **الفرقُ** بين الطريقتين: الطريقة
 * ‏القديمة (فرضُ عرضٍ بالبكسل) تسقط، والجديدة (بكسلاتٌ صحيحة لكلّ مربّع) تصمد.
 */

const SCALE = 6;
const QUIET_MODULES = 4;

async function decode(url: string): Promise<string | null> {
  const buf = Buffer.from(url.split(",")[1], "base64");
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null;
}

const COLOR = { dark: "#01122C", light: "#FFFFFF" } as const;

/** ‏الطريقةُ الجديدة — بكسلاتٌ صحيحة لكلّ مربّع. */
const byScale = (payload: string) =>
  QRCode.toDataURL(payload, { scale: SCALE, margin: QUIET_MODULES, errorCorrectionLevel: "M", color: COLOR });

/** ‏الطريقةُ التي كانت تُطبع — عرضٌ مفروضٌ بالبكسل. */
const byWidth = (payload: string, width: number) =>
  QRCode.toDataURL(payload, { width, margin: 1, errorCorrectionLevel: "M", color: COLOR });

describe("رمز الفاتورة — يُفكّ فعلًا", () => {
  it("‏ما كان يُطبع (١٥٠px لحمولة ٥٤٠ محرفًا) لا يُفكّ", async () => {
    expect(await decode(await byWidth("A".repeat(540), 150))).toBeNull();
  }, 20_000);

  /*
   * ‏وخمسةُ أطوال لا طولٌ واحد: الحمولةُ تطول بطول اسم البائع ورقمه الضريبيّ، فإصلاحٌ
   * ‏يصحّ عند ٥٤٠ ويسقط عند ٩٠٠ ليس إصلاحًا. وهذا هو الفرق بين إغلاق الحالة وإغلاق الصنف.
   */
  it.each([200, 540, 900, 1200, 1800])("‏حمولة %i محرفًا تُفكّ وتعود كما هي", async (len) => {
    const payload = "A".repeat(len);
    expect(await decode(await byScale(payload))).toBe(payload);
  }, 30_000);
});
