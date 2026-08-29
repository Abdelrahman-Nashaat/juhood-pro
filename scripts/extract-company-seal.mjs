/**
 * ‏استخراجُ ختم الشركة من تقرير المالك المُصدَر فعلًا — **ختمُه هو، لا صورةٌ مُصنَّعة.**
 *
 * ‏الختمُ علامةٌ قانونية تُصوَّر ولا تُصنَع برمجيًّا. ومصدرُه هنا الصفحةُ الأولى من
 * ‏تقرير قرص التحميل في `_spec_source/real_reports/` — وثيقةُ
 * ‏جهود برو نفسِها، بإذنٍ صريح من صاحب الحساب لوضعه في وثائق شركته.
 *
 * ‏والخطوات ثلاث: قصٌّ بإحداثيّاتٍ مقيسة على تصييرٍ ٤× للصفحة الأولى، ثمّ جعلُ الأبيض
 * ‏شفّافًا (مربّعٌ أبيض حول الختم يفضح أنّه لصق)، ثمّ تشذيبٌ وتصغيرٌ تحت حدّ ٣٠٠ك.
 *
 *   node scripts/pdf-to-png.mjs <real-report.pdf> <dir> 4
 *   node scripts/extract-company-seal.mjs <dir>/p1.png _spec_source/assets/company-seal.png
 *   node scripts/set-company-seal.mjs _spec_source/assets/company-seal.png
 */
import sharp from 'sharp';
const [src, out] = process.argv.slice(2);

// ‏١) قصٌّ دقيق حول الختم في صفحة تقرير المالك المُصدَر (٤×).
const cropped = await sharp(src).extract({ left: 88, top: 2900, width: 476, height: 433 }).png().toBuffer();

// ‏٢) الأبيض يصير شفافًا: الختم يُطبع فوق تذييل الوثيقة، ومربّعٌ أبيض حوله يفضح أنّه لصق.
const { data, info } = await sharp(cropped).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
for (let i = 0; i < data.length; i += info.channels) {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  const light = Math.min(r, g, b);
  if (light > 218) data[i + 3] = 0;                    // ‏خلفيةٌ بيضاء ⇒ شفّاف تمامًا
  else if (light > 175) data[i + 3] = Math.round((218 - light) / 43 * 255); // ‏حوافُّ ناعمة
}
const keyed = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
  .png().toBuffer();

// ‏٣) تشذيبُ الفراغ الشفّاف، ثمّ حجمٌ معقول: يُضمَّن في كل صفحة تُطبع.
await sharp(keyed).trim({ threshold: 1 }).resize({ width: 420, withoutEnlargement: true })
  .png({ compressionLevel: 9, palette: true }).toFile(out);

const m = await sharp(out).metadata();
const bytes = (await import('node:fs')).statSync(out).size;
console.log(JSON.stringify({ out, w: m.width, h: m.height, kb: Math.round(bytes / 1024), hasAlpha: m.hasAlpha }));
