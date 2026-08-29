/**
 * ‏فكُّ رمز QR من **صفحةٍ مطبوعة فعلًا** — لا من الصورة قبل الطباعة.
 *
 * ‏سببُه واقعة: رمزٌ خرج عند `x=2pt` من حافّة الورقة **مقصوصًا من يساره ومعه نقشُ
 * ‏التموضع السفليّ**، فلم يفكّه فاكٌّ أصلًا — وكان أخضر في كل مقياسٍ عندنا لأنّ أحدًا
 * ‏لم يحاول قراءته من الورقة. «رمزٌ مطبوع» ادّعاءٌ لا يُصدَّق إلّا بفكٍّ ناجح.
 *
 *   node scripts/pdf-to-png.mjs <doc.pdf> <dir> 4
 *   node scripts/decode-printed-qr.mjs <dir>/p1.png [more.png…]
 */
import jsQR from "jsqr";
import sharp from "sharp";

const files = process.argv.slice(2);
if (!files.length) { console.error("‏الاستعمال: node scripts/decode-printed-qr.mjs <page.png>…"); process.exit(2); }

let found = 0;
for (const f of files) {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const res = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  if (res) { found += 1; console.log(`✔ ${f} → ${res.data}`); }
  else console.log(`— ${f}: لا رمز مقروء في هذه الصفحة`);
}
console.log(found > 0 ? `\n✔ فُكَّ ${found} رمزًا.` : "\n✗ لم يُفكّ أيُّ رمز.");
process.exit(found > 0 ? 0 : 1);
