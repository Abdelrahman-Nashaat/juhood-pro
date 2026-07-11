import Link from "next/link";

/** Root 404 for URLs outside the app shell (renders inside the root layout only). */
export default function RootNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f6f3] p-6">
      <div className="max-w-md text-center">
        <p className="text-5xl">🧭</p>
        <h1 className="mt-3 text-xl font-bold text-[#01122C]">الصفحة غير موجودة</h1>
        <p className="mt-2 text-sm leading-7 text-gray-600">الرابط الذي فتحته غير صحيح أو أن الصفحة نُقلت.</p>
        <Link
          href="/dashboard"
          className="mt-4 inline-block rounded-lg bg-[#01122C] px-6 py-2.5 text-sm font-bold text-[#C9A24B]"
        >
          الانتقال للوحة التحكم
        </Link>
      </div>
    </main>
  );
}
