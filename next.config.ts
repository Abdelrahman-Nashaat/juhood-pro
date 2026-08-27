import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @resvg/resvg-js ships a native (.node) binding that the bundler can't inline —
  // keep it (and other native/heavy server libs) as a runtime require in server code.
  serverExternalPackages: ["@resvg/resvg-js"],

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
  },
};

export default nextConfig;
