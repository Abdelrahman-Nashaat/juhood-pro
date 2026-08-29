import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @resvg/resvg-js ships a native (.node) binding that the bundler can't inline —
  // keep it (and other native/heavy server libs) as a runtime require in server code.
  // ‏و`@sparticuz/chromium` **يجب** أن يبقى خارج التحزيم: هو يقرأ ثنائيَّ المتصفّح من
  // ‏مجلّده على القرص (`.../@sparticuz/chromium/bin`)، وأيُّ مُحزِّم ينقله يكسر المسار.
  // ‏وقيسَ على الإنتاج قبل هذا السطر: «The input directory .../bin does not exist».
  // ‏و`puppeteer-core` معه لأنّه يحمل بروتوكولًا ومسارات مؤقّتة لا تُحزَّم.
  serverExternalPackages: ["@resvg/resvg-js", "@sparticuz/chromium", "puppeteer-core"],

  /*
   * ‏`127.0.0.1` و`localhost` مضيفان مختلفان في نظر المتصفّح والمخدّم كليهما. وNext يعامل
   * ‏طلب موارد التطوير القادم من مضيف غير مذكور هنا معاملة الطلب عابر الأصل، فتصل صفحة
   * ‏HTML سليمة بينما لا تصل حِزم JS — صفحةٌ تبدو صحيحة ولا يعمل فيها زرّ. وهذا بالضبط
   * ‏شكل «التحقّق المحلّي لا يعمل ولا أعرف لماذا»: كل قياس على الخادم يقول سليم.
   *
   * ‏فيُذكَر المضيفان معًا: الأدوات تستعمل أحدهما والإنسان يكتب الآخر، ولا يصحّ أن يكون
   * ‏الفرق بينهما عطلًا صامتًا.
   */
  allowedDevOrigins: ["localhost", "127.0.0.1"],

  /*
   * ‏بناء staging يسكن مجلَّدًا خاصًّا به: مفاتيح `NEXT_PUBLIC_*` تُخبَز وقت البناء، فبناءٌ
   * ‏واحد مشترك يعني أن آخر أمر شُغِّل هو ما يقرّر أي قاعدة يخاطبها الخادم — وهي أسوأ صورة
   * ‏للالتباس: بيئتان بمظهر واحد.
   */
  distDir: process.env.E2E_STAGING === "1" ? ".next-staging" : ".next",

  /*
   * ‏خطّ مخطّطات المطبوع يُحزَم مع دوال الخادم صراحةً. `resvg` لا يقبل إلّا مسار ملفّ،
   * ‏ولا يستدلّ متتبِّعُ Next على ملفٍّ يُبنى مسارُه في وقت التشغيل — فيُنشَر بلا خطّ،
   * ‏فتخرج عربية كل مخطّطٍ مربّعاتٍ سوداء عند العميل بينما هي سليمة على جهاز المطوّر.
   */
  outputFileTracingIncludes: {
    "/**": ["./src/assets/fonts/*.ttf"],
    /*
     * ‏وثنائيُّ المتصفّح لمسار الـPDF. إخراجُه من التحزيم وحدَه لا يكفي: متتبِّعُ Next
     * ‏يتبع الاستيرادات، و`@sparticuz/chromium` يقرأ أرشيفًا مضغوطًا من مجلّد `bin`
     * ‏وقتَ التشغيل — فلا استيراد يدلّ عليه، فلا يُنشَر. وقيسَ على الإنتاج مرّتين:
     * ‏نفسُ الرسالة قبل الإخراج وبعده، والفارقُ أنّ الحزمة صارت تُحمَّل من
     * `/var/task/node_modules/...` ‏ومجلّدُ `bin` وحدَه هو الغائب.
     */
    "/reports/[id]/export/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
};

export default nextConfig;
