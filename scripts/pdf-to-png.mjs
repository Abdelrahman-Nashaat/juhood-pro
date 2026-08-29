/**
 * ‏تحويل PDF إلى صور — **أداةُ نظرٍ بالعين، لا اختبار.**
 *
 * ‏كلُّ ما يخرج للعميل من هذا النظام ورقةٌ أو ملفُّ PDF، وأدواتُنا كلُّها تقرأ DOM أو
 * ‏تعدّ عناصر — ولا واحدةٌ منها **تنظر في الورقة**. وقد كلّفنا ذلك مرارًا: عرضُ ٢١٧مم
 * ‏على ورقة ٢١٠، ورمزُ QR مطبوعٌ لا يُقرأ، و«1/5» وسهمان مطبوعان في وثيقةٍ ساكنة —
 * ‏ثلاثتُها كانت خضراءَ في كل مقياس، ولم تظهر إلّا بالنظر.
 *
 *   node scripts/pdf-to-png.mjs <file.pdf> <out-dir> [scale=2]
 *
 * ‏وتُستعمل أيضًا على تقريرَي المالك الحقيقيَّين في `_spec_source/real_reports/` — وهما
 * ‏المرجعُ الذي تُقاس عليه وثيقتُنا.
 */
import { pdf } from "pdf-to-img";
import { mkdirSync, writeFileSync } from "node:fs";

const [src, outDir, scaleArg] = process.argv.slice(2);
if (!src || !outDir) {
  console.error("‏الاستعمال: node scripts/pdf-to-png.mjs <file.pdf> <out-dir> [scale]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const doc = await pdf(src, { scale: Number(scaleArg) || 2 });
let n = 0;
for await (const page of doc) {
  n += 1;
  writeFileSync(`${outDir}/p${n}.png`, page);
}
console.log(`✔ ${n} صفحة → ${outDir}`);
