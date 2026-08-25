import * as React from "react";
import { bandClipPath, servicesLine, type LetterheadCompany } from "@/lib/company/letterhead-band";
import { CompanyStamp } from "@/components/company/company-stamp";

/**
 * ‏ترويسة وتذييل الورق الرسميّ لجهود برو — سطحٌ واحد تشترك فيه كل وثيقة تخرج للعميل.
 *
 * ‏قبل هذا كان لكل وثيقة ترويستها المكتوبة يدويًّا: مربّع شعار ٤٨×٤٨ وسطرا اسم وثلاثة
 * ‏أسطر تواصل، **بلا أي شبه بورقة المختبر**. والمالك يحكم على المخرَج: «هذا الإختبارات
 * ‏مش كويسه» جاءت ومعها ورقتاه مرفقتين. الهندسة والقياسات في `@/lib/company/letterhead`.
 *
 * ‏والشعار المرفوع في الإعدادات يسبق المرفق: `logo_url` صورة يرفعها المدير، وحين لا
 * ‏يرفع شيئًا يبقى رمز الشركة المستخرَج من قالبها نفسه — وهو علامتها لا قيمةٌ مخترَعة.
 */

const NAVY = "#01122C";

/**
 * ‏الشريط يُلغي حشوة حاويته ليمسّ حافّتيها كما يمسّ شريطُه حافّتَي ورقته. والحشوة تختلف
 * ‏بين سطح وآخر (`p-8` في التقرير، `p-8 sm:p-10` في الشهادة)، فتُمرَّر ولا تُفترض:
 * ‏قيمةٌ مفترَضة تترك فجوةً بيضاء عند الحافّة على سطحٍ واحد فقط، وهي أصعب ما يُلحَظ.
 */
const BLEED = "-mx-8";

export function LetterheadBand({ company, bleed = BLEED }: { company: LetterheadCompany; bleed?: string }) {
  const services = servicesLine(company.report_footer_ar);
  return (
    <div className={`lh-band ${bleed} relative h-[92px] print:h-[86px]`}>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{ background: NAVY, clipPath: bandClipPath(false) }}
      />
      <div className="relative flex h-full items-start justify-center gap-3 pt-2.5">
        {/* ‏النصّ نصٌّ لا صورة: يُنسخ ويُقرأ بقارئ الشاشة ويُبحث فيه. */}
        <div className="text-center leading-tight">
          <p className="font-display text-[19px] font-bold tracking-tight text-white">
            {company.name_ar ?? "شركة جهود برو المحدودة"}
          </p>
          <p className="text-[12px] tracking-[0.14em] text-gold" dir="ltr">
            {company.name_en ?? "Johood Pro Company Limited"}
          </p>
          {services && <p className="mt-0.5 text-[9.5px] font-semibold text-white/95">{services}</p>}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={company.logo_url ?? "/brand/monogram.png"}
          alt=""
          aria-hidden
          className="h-[52px] w-auto object-contain"
        />
      </div>
    </div>
  );
}

/**
 * ‏التذييل: الشريط مقلوبًا، وفيه العنوان والهاتف والموقع، والختم أسفل اليسار.
 *
 * ‏والختم على **الحافّة اليسرى بعينها** لا على «نهاية السطر»: موضعه على ورقة المالك
 * ‏ثابتٌ من الورق نفسه، فلو انقلب باتجاه الكتابة لانتقل إلى الجهة الأخرى بلا سبب.
 * ‏ويجلس على لوحٍ أبيض لأن حبره كحليّ — وكحليٌّ على كحليّ لا يُقرأ. هكذا هو في قالبه.
 */
export function LetterFooterBand({
  company, endorsed, docRef, bleed = BLEED,
}: {
  company: LetterheadCompany;
  /**
   * ‏مُعرّف الوثيقة — يُطبع في الشريط فيتكرّر على **كل** صفحة، وهو ما يوجبه
   * ‏ISO 17025 §7.8.2.1(b): تعريفٌ على كل صفحة يربطها بالتقرير الذي تنتمي إليه.
   * ‏صفحةٌ ثالثة تسقط من دبّوسها بلا رقمٍ عليها لا يُعرَف تقريرها.
   */
  docRef?: string | null;
  bleed?: string;
  /** ‏هل تحمل هذه الوثيقة اعتمادًا؟ الختم لا يُطبع على مسوّدة — انظر `@/lib/company/stamp`. */
  endorsed: boolean;
}) {
  const hasStamp = Boolean((company.stamp_url ?? "").trim()) && endorsed;
  return (
    <div className={`lh-band ${bleed} relative mt-6 h-[86px] print:h-[80px]`}>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{ background: NAVY, clipPath: bandClipPath(true) }}
      />
      <div className="relative flex h-full items-end justify-center pb-2">
        {/* ‏كل سطر مشروط بوجوده: حقلٌ ناقص يُحذف ولا يُملأ بقيمة افتراضية — وهي القاعدة
            ‏التي منعت الهاتف القديم من العودة إلى وثيقةٍ تُسلَّم. */}
        <div className="text-center leading-tight">
          {company.address && <p className="text-[11.5px] font-bold text-white">{company.address}</p>}
          {company.phone && (
            <p className="text-[13px] font-semibold tracking-[0.12em] text-white" dir="ltr">
              <bdi dir="ltr">{company.phone}</bdi>
            </p>
          )}
          {company.website && (
            <p className="text-[11px] text-white/90" dir="ltr">
              <bdi dir="ltr">{company.website}</bdi>
            </p>
          )}
          {/* ‏هويّة المختبر الرسمية — يبحث عنها مراجعُ البلدية على الورقة نفسها.
              ‏وكلٌّ مشروط بوجوده: رقم ترخيصٍ مخترَع أسوأ من غيابه بما لا يُقاس. */}
          {/* ‏كلٌّ مشروط بوجوده، والفواصل تُحسب من الموجود فعلًا — وإلّا طُبع «·» معلّقٌ
              ‏يدلّ على حقلٍ يُفترض أنّه هناك وليس. و`lab_license_no` لا `accreditation_no`:
              ‏الثاني مهجور منذ 0030 لأنّه كان يخلط رخصة المزاولة بشهادة الاعتماد. */}
          {(() => {
            const parts: React.ReactNode[] = [];
            if (company.cr_number) parts.push(<>س.ت <bdi dir="ltr">{company.cr_number}</bdi></>);
            if (company.lab_license_no) parts.push(<>ترخيص المختبر <bdi dir="ltr">{company.lab_license_no}</bdi></>);
            if (company.aramco_vendor_no) parts.push(<>أرامكو <bdi dir="ltr">{company.aramco_vendor_no}</bdi></>);
            if (parts.length === 0) return null;
            return (
              <p className="text-[9.5px] text-white/75">
                {parts.map((n, i) => (
                  <span key={i}>{i > 0 ? " · " : ""}{n}</span>
                ))}
              </p>
            );
          })()}
        </div>
      </div>
      {/* ‏`right-3` لا `start-3`: موضعه على ورقة المالك ثابتٌ في الطرف المقابل للختم،
          ‏وموضعٌ على ورق لا ينقلب باتجاه الكتابة. والمنطقيّ كان يضعه فوق الختم فيحجبه. */}
      <p className="absolute bottom-2 right-3 text-[11px] font-bold text-white">للتواصل والإستفسار</p>
      {docRef && (
        <p dir="ltr" className="absolute bottom-2 left-44 font-mono text-[9px] tracking-wide text-white/85">
          {docRef}
        </p>
      )}
      {hasStamp && (
        /* ‏١١٨×١٠٤pt في ملفّه ≈ ١٥٧×١٣٩px. واللوح الأبيض تحته ليس زينة: حبر الختم كحليّ،
           ‏وكحليٌّ على كحليٍّ لا يُقرأ — وهكذا هو في قالبه حرفًا بحرف. */
        /* ‏داخل حدود الشريط لا فوقه. ختمُ المالك يعلو شريطه، وحاكيتُه أوّلًا — فظهرت
           ‏**شظيّةٌ من الختم في أعلى يسار كل صفحةٍ تالية**: التذييل الجاري يُرسَم على كل
           ‏صفحة، وما يفيض عنه يُرسَم خارجها. شظيّةٌ في كل صفحة أسوأ من ختمٍ أصغر قليلًا. */
        <div className="absolute bottom-1 left-2 rounded-sm bg-white p-0.5">
          <CompanyStamp stampUrl={company.stamp_url ?? null} endorsed={endorsed} className="h-[72px] w-auto object-contain" />
        </div>
      )}
    </div>
  );
}

/**
 * ‏غلاف الوثيقة المطبوعة: يضع الترويسة في `<thead>` والتذييل في `<tfoot>` فيكرّرهما
 * ‏المتصفّح على **كل** صفحة A4 — وهو سلوك ورق المالك المُعَدّ سلفًا بالضبط.
 *
 * ‏هذه الحيلة كانت في وثيقة التقرير وحدها؛ وكشف الاختبار — وهو **نوع الورقة التي أرسلها
 * ‏المالك نفسه** — كان `<div>` مسطّحًا، فترويسته تُطبع مرّة واحدة وتخلو بقيّة الصفحات.
 */
export function PrintedDocument({
  id, company, endorsed, docRef, children, className = "",
}: {
  /** ‏معرّف السطح — **يجب** أن يكون مُدرَجًا في كتلة `print-color-adjust` بـ`globals.css`. */
  id: string;
  company: LetterheadCompany;
  endorsed: boolean;
  /** ‏مُعرّف الوثيقة، يتكرّر في تذييل كل صفحة — انظر `LetterFooterBand`. */
  docRef?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <BleedToPaperEdge id={id} />
      <div
        id={id}
        data-print-root
        className={`mx-auto max-w-[820px] overflow-hidden rounded-lg border border-border bg-white p-8 shadow-sm print:border-0 print:shadow-none ${className}`}
      >
        <table className="w-full">
          <thead>
            <tr><td><LetterheadBand company={company} /></td></tr>
          </thead>
          <tbody>
            <tr><td className="doc-body">{children}</td></tr>
          </tbody>
          <tfoot>
            <tr><td><LetterFooterBand company={company} endorsed={endorsed} docRef={docRef} /></td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/**
 * ‏شدُّ وثيقةٍ **لا** تستعمل `PrintedDocument` إلى مقاس الورقة.
 *
 * ‏وثيقتان في النظام لهما ترويستهما وتذييلهما بلا الجدول المتكرّر: **الشهادة**
 * ‏و**التقرير المُجمَّع**. وكلتاهما بقيت `max-w-[820px]` بلا أيّ قيدِ طباعة — أي
 * ‏**٢١٧مم على ورقةٍ ٢١٠مم**، وهو العطب نفسه الذي أُصلح لـ`PrintedDocument` ولم
 * ‏يُصلَح لهما، لأن الإصلاح لحق بالمكوّن لا بالمقاس.
 *
 * ‏وثمنُه لم يكن جماليًّا: على التقرير المُجمَّع خرج **رمز الـQR** إلى `x=2pt` من
 * ‏حافّة الورقة فقُصّ عموده الأيسر، **ولم يفكّه فاكٌّ من صفحةٍ منقّطة عند 300 و600
 * ‏نقطة**. رمزٌ مطبوع لا يُمسح هو ورقةٌ ميتة — وهو بالضبط ما تعد به الوثيقة.
 * ‏وعلى الشهادة كان الفيض رأسيًّا: هوامش `@page` تأكل 32مم من الارتفاع فتُدفع
 * ‏ورقةٌ ثانية لا تحمل إلا شريط التذييل.
 *
 * ‏فالهامش يصير **حشوةَ الوثيقة** لا هامشَ الصفحة: بذلك يمسّ الشريطان الحافّة كما
 * ‏في ورق المالك، ويبقى للنصّ هامشُه.
 */
export function PaperClamp({ id, padY = "10mm", padX = "12mm" }: { id: string; padY?: string; padX?: string }) {
  return (
    <style>{`
      @media print {
        @page { size: A4; margin: 0; }
        #${id} {
          width: 210mm !important; max-width: 210mm !important;
          margin: 0 !important; padding: ${padY} ${padX} !important;
          border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
          box-sizing: border-box; overflow: hidden !important;
        }
        /* ‏الشريطُ يمسّ الحافّة: يُلغي حشوة الوثيقة بإزاحةٍ سالبة بمقدارها. */
        #${id} .lh-band, #${id} .paper-bleed {
          margin-inline: -${padX} !important; width: calc(100% + ${padX} * 2) !important;
        }
        #${id} table { table-layout: fixed; width: 100%; }
        #${id} td, #${id} th { overflow-wrap: anywhere; }
      }
    `}</style>
  );
}

/**
 * ‏يجعل الشريطين يمسّان حافّة **الورقة** لا حافّة الإطار.
 *
 * ‏`globals.css` يفرض `@page { margin: 16mm 12mm }` على كل طباعة، فيخرج الشريط محاطًا
 * ‏بإطارٍ أبيض — بينما شريط المالك يمسّ الحافّة، لأن ورقه مطبوعٌ لا مُصمَّم في متصفّح.
 * ‏و`@page` لا يقبل مُحدِّدًا، فالطريق الوحيد لتخصيصه لمسارٍ واحد هو عنصر `<style>` يأتي
 * ‏بعد التنسيق العام في ترتيب المستند — وهي الحيلة نفسها التي تستعملها ورقة الملصقات.
 *
 * ‏ولمّا صار هامش الصفحة صفرًا، انتقل الهامش الجانبيّ إلى **متن** الوثيقة وحده
 * ‏(`.doc-body`)، وأُلغيت إزاحة الشريطين السالبة التي كانت تُلغي حشوة الإطار على الشاشة.
 */
function BleedToPaperEdge({ id }: { id: string }) {
  return (
    <style>{`
      @media print {
        @page { size: A4; margin: 0; }
        /* ‏عرضٌ صريح بمقاس الورقة — لا \`max-width: none\`.
           ‏الإطار كان \`max-w-[820px]\`، و820px عند 96dpi = **217مم**، وعرض A4 210مم
           ‏وبهوامشه الطابعة 186مم. أي أن كل وثيقة مطبوعة كانت أعرض من ورقتها فتُقصّ من
           ‏حافّتها — وظهر ذلك في كشف قرص التحميل: عمود «عدّاد ٢» يسقط من الورقة كاملًا.
           ‏ولا يراه أحد على الشاشة، لأن الشاشة تعرض 820px بلا حرج. */
        #${id} {
          width: 210mm !important; max-width: 210mm !important;
          margin: 0 !important; padding: 0 !important;
          border-radius: 0 !important; box-sizing: border-box;
          /* ‏لا فيض: كل ما يخرج عن الإطار يُرسَم على الصفحة التالية عند الطباعة. */
          overflow: hidden !important;
        }
        /*
         * ‏table-layout: fixed لا max-width وحدها: الجدول التلقائيّ يتّسع إلى **حدّ
         * ‏محتواه الأدنى** ويتجاهل max-width حين يتجاوزه. وهذا ما كان يدفع كشف قرص
         * ‏التحميل خارج الورقة فيسقط عمود «عدّاد ٢» كاملاً من الطباعة — بينما الشاشة
         * ‏تعرضه سليمًا لأنّها لا تعرف حدًّا للعرض. النصّ يلتفّ ولا تسقط خانة.
         */
        #${id} table { table-layout: fixed; width: 100%; }
        #${id} td, #${id} th { overflow-wrap: anywhere; }
        #${id} .lh-band { margin-inline: 0 !important; }
        #${id} .doc-body { display: block; padding: 6mm 13mm 0; }
        /*
         * ‏كثافة الطباعة وحدها — لا تمسّ الشاشة.
         *
         * ‏ورقة المالك تسع الفحص كلّه في **صفحة واحدة**، وكنّا نأخذ ثلاثًا للشيء
         * ‏نفسه. والفرق ليس ورقًا فحسب: كشفان من ثلاث ورقات يُحفظان ويُرسلان
         * ‏ويُقلّبان أصعب ممّا يُقرأ كشفان في ورقة. والحشوة على الشاشة تبقى كما هي
         * ‏لأنّ الفنيّ يلمسها بإصبعه — مقاس الهدف للمس لا شأن له بالورق.
         */
        #${id} .doc-body td, #${id} .doc-body th { padding: 2.2px 4px !important; line-height: 1.22 !important; }
      }
    `}</style>
  );
}
