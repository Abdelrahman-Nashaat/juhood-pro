import type { Metadata } from "next";
import { Tajawal, Cairo } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Arabic-first UI font + display font for headings
const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "جهود برو | Juhood Pro — مختبر اختبار التربة ومواد البناء",
  description:
    "نظام إدارة مختبر شركة جهود برو لاختبار التربة ومواد البناء: طلبات، اختبارات جيوتقنية، تقارير معتمدة، وتحقق بالباركود. «جودة نختبرها.. وثقة نبني عليها».",
  applicationName: "Juhood Pro",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${tajawal.variable} ${cairo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
