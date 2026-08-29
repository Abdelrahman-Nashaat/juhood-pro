import Link from "next/link";

/**
 * Root 404 for URLs outside the app shell (renders inside the root layout only).
 *
 * ‏**ومن يهبط هنا ليس موظّفًا بالضرورة.** هذه الصفحة تُصيَّر خارج غلاف التطبيق — أي
 * ‏لمن فتح رابطًا عامًّا مكسورًا: عميلٌ مسح رمزًا من ورقةٍ متآكلة، أو أخطأ حرفًا في
 * ‏عنوان التحقّق. وكان بابُها الوحيد «لوحة التحكم» — فيُدفَع إلى شاشة تسجيل دخولٍ لا
 * ‏حساب له فيها، وهو إنما جاء يسأل: هل هذه الشهادة صحيحة؟ فبابان: واحدٌ للموظّف
 * ‏وواحدٌ للزائر.
 */
export default function RootNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f6f3] p-6">
      <div className="max-w-md text-center">
        <p className="text-5xl">🧭</p>
        <h1 className="mt-3 text-xl font-bold text-[#01122C]">الصفحة غير موجودة</h1>
        <p className="mt-2 text-sm leading-7 text-gray-600">الرابط الذي فتحته غير صحيح أو أن الصفحة نُقلت.</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/verify"
            className="inline-block rounded-lg bg-[#01122C] px-6 py-2.5 text-sm font-bold text-[#C9A24B]"
          >
            التحقّق من شهادة
          </Link>
          <Link
            href="/dashboard"
            className="inline-block rounded-lg border border-[#01122C]/25 px-6 py-2.5 text-sm font-bold text-[#01122C]"
          >
            الانتقال للوحة التحكم
          </Link>
        </div>
      </div>
    </main>
  );
}
