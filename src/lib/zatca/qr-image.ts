import "server-only";
import QRCode from "qrcode";

/**
 * Render the ZATCA Phase-2 QR as a PNG data URL. The QR content is the base64 TLV string exactly
 * as produced by the signer / returned in the cleared invoice — scanners decode it to the 9 tags.
 * Unlike the certificate QR (which bakes a verify URL), this encodes the TLV verbatim.
 *
 * ‏**والرمزُ المطبوع على الفاتورة لم يكن يُفكّ.** قِسته على الإنتاج بفاكٍّ حقيقيّ:
 * ‏الصورةُ المولَّدة ١٥٠×١٥٠ لحمولةٍ من ٥٤٠ محرفًا، **فلا تُفكّ عند أيّ تكبير**.
 *
 * ‏والعلّةُ ليست الصغرَ وحدَه بل **فرضَ عرضٍ بالبكسل**: `width` يجعل المكتبة تُحجّم
 * ‏الصورة إلى مقاسٍ قد لا يكون مضاعفًا صحيحًا لعدد المربّعات، فتذوب الحوافّ. وقياسٌ
 * ‏مباشر يُظهر أنّ الفكّ **غيرُ مطّرد** مع العرض: طولُ ١٢٠٠ يُفكّ عند ٥٢٠ و٧٦٠ ويسقط
 * ‏عند ٦٤٠. أي أنّ «كبِّر العرض» ليس إصلاحًا بل صدفةٌ أخرى.
 *
 * ‏فالتصييرُ الآن بـ`scale` — **بكسلاتٌ صحيحة لكلّ مربّع**، فلا تحجيمَ ولا ذوبان.
 * ‏قِيس على خمسة أطوال (٢٠٠ … ١٨٠٠ محرفًا) في ثلاث درجات: **خمسَ عشرةَ حالة، كلُّها
 * ‏تُفكّ**. والمقاسُ المعروض شأنُ CSS لا شأنُ التوليد.
 *
 * ‏والهامشُ ٤ مربّعات كما يوجب معيار QR (كان ١).
 *
 * ‏(تغييرُ تصييرٍ لا يمسّ منطق ZATCA: التوقيعُ والإرسال والحالة كما هي.)
 */

/** ‏بكسلاتٌ لكلّ مربّع. ٦ تُعطي ~٥١٠px لحمولة الزكاة المعتادة — وضوحٌ يكفي للورق. */
const SCALE = 6;
/** ‏المنطقة الهادئة بالمربّعات — أربعةٌ كما يوجب المعيار. */
const QUIET_MODULES = 4;

export async function zatcaQrDataUrl(tlvBase64: string): Promise<string> {
  return QRCode.toDataURL(tlvBase64, {
    scale: SCALE,
    margin: QUIET_MODULES,
    errorCorrectionLevel: "M",
    color: { dark: "#01122C", light: "#FFFFFF" },
  });
}
