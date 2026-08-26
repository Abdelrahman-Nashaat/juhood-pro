# -*- coding: utf-8 -*-
"""‏تحليلُ ما طُبع فعلًا — لا ما صُيّر في المتصفّح.

‏كلّ فحصٍ سابق للـQR كان على مستوى DOM أو RPC: «الصورة موجودة» و«الرابط مُصرَّح به».
‏وهذا لا يقول شيئًا عمّا **يشفّره المربّع**. رمزٌ يحمل مضيفًا ميّتًا أو يُطبع أصغر من
‏حدّ المسح يجتاز كلّ تلك الفحوص وهو ورقٌ ميّت. فهنا: يُنقَّط الـPDF إلى صورة، ويُفكّ
‏الرمز بـOpenCV، ويُقاس مقاسه على الورق بالمليمتر.

‏ويُعدّ الصفحات ويقرأ **آخر صفحة**: عيبُنا الأخير كان صفحةً رابعة فيها ٥٠٢ حرفًا.

  python scripts/verify-final-round.py
"""
import base64
import re, json, os, re, sys
import fitz  # PyMuPDF
import numpy as np
import cv2

OUT = os.environ.get("FINAL_OUT", "_review/final-round")
A4_W_MM, A4_H_MM = 210.0, 297.0
OLD_PHONE_PATTERNS = ["55 929 9897", "559299897", "55٩٢٩", "9299897"]
# ‏أدنى مقاس عمليّ لرمزٍ يُمسح بهاتف عن ورق (ISO/IEC 18004 + دليل Denso): ~15مم.
QR_MIN_MM = 15.0
# ‏الهامش غير القابل للطباعة في طابعات المكتب ~4–6مم. رمزٌ أقرب من ذلك يُقصّ.
QR_EDGE_MIN_MM = 6.0

def page_qrs(page, dpi_ladder=(400, 600, 900)):
    """‏كلُّ رمزٍ يُفكّ من **الصفحة كاملةً منقّطة** — لا من مستطيل صورةٍ مُستخرَج.

    ‏الصيغةُ الأولى كانت تقصّ عند `get_image_rects` ثم تفكّ. وقد كذب عليها المستطيل:
    ‏أعاد موضعًا لا يطابق ما يُرى على الورق، فقُصَّت الصورة عند مكانٍ خطأ. **والورقةُ
    ‏هي المرجع**: ما لا يُفكّ من صفحةٍ منقّطة كما تخرج من الطابعة لا يُمسح بهاتف.

    ‏وسلّمُ الدقّة ومعه `detectAndDecode` احتياطًا **ليسا تساهلًا**: قِيس أن
    `detectAndDecodeMulti` ‏يفشل عند ٣٠٠ و٤٠٠ نقطة على رمزٍ سليمٍ يفكّه `detectAndDecode`
    ‏عند ٣٠٠. فلولا ذلك لأدان الفاحصُ وثيقةً سليمة — وإدانةٌ كاذبة تُفقد الثقة بالأداة
    ‏كما يُفقدها الصمتُ الكاذب.
    """
    det = cv2.QRCodeDetector()
    for dpi in dpi_ladder:
        pix = page.get_pixmap(dpi=dpi)
        arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        arr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR) if pix.n == 3 else cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)

        quads, texts = [], []
        ok, ts, pts, _ = det.detectAndDecodeMulti(arr)
        if ok:
            for t, q in zip(ts, pts):
                if t: texts.append(t); quads.append(q)
        if not texts:
            t1, q1, _ = det.detectAndDecode(arr)
            if t1 and q1 is not None: texts.append(t1); quads.append(q1.reshape(-1, 2))
        if not texts:
            continue

        out = []
        for t, q in zip(texts, quads):
            q = np.asarray(q).reshape(-1, 2)
            xs, ys = q[:, 0], q[:, 1]
            k = 25.4 / dpi
            mm = round(float(max(xs.max() - xs.min(), ys.max() - ys.min())) * k, 1)
            # ‏أدنى مسافةٍ إلى حافّة الورق — رمزٌ يلامس الحافّة يُقصّ في أي طابعة.
            edge_mm = round(float(min(xs.min(), ys.min(),
                                      pix.width - xs.max(), pix.height - ys.max())) * k, 1)
            out.append((t, mm, edge_mm))
        return out
    return []

meas = json.load(open(f"{OUT}/measurements.json", encoding="utf-8"))
by_file = {r["f"]: r for r in meas["rows"]}

bad, rows = 0, []
for name in sorted(os.listdir(OUT)):
    if not name.endswith(".pdf"): continue
    doc = fitz.open(f"{OUT}/{name}")
    label = by_file.get(name, {}).get("label", name)
    declared = (by_file.get(name, {}).get("declared") or [None])[0]

    pages = doc.page_count
    last_txt = doc[pages - 1].get_text().strip()
    # ‏عرض الورقة بالنقاط → مليمتر (72pt = 25.4mm)
    w_mm = round(doc[0].rect.width * 25.4 / 72, 1)

    all_txt = "".join(p.get_text() for p in doc)
    flat = re.sub(r"[\s‎‏‪-‮]", "", all_txt)
    old_phone = [p for p in OLD_PHONE_PATTERNS if re.sub(r"\s", "", p) in flat]

    decoded, qr_mm = [], []
    for pno in range(pages):
        for t, mm, edge_mm in page_qrs(doc[pno]):
            decoded.append((pno + 1, t, mm, edge_mm)); qr_mm.append(mm)

    issues, notes = [], []
    if abs(w_mm - A4_W_MM) > 1.0: issues.append(f"عرض {w_mm}مم ≠ A4")
    if old_phone: issues.append(f"الرقم القديم مطبوع! {old_phone}")
    # ‏آخر صفحةٍ تحمل التواقيع وعلامة النهاية = صفحةُ توقيعٍ مشروعة، ولو كانت قصيرة.
    # ‏وآخر صفحةٍ تحمل الشريطين وحدهما = فيض. الفرق مضمونٌ لا عدد أحرف: عتبةُ ٧٠٠ حرفٍ
    # ‏التي بدأتُ بها كانت رقمًا اخترعتُه، فأدانت أربع وثائق سليمة وأشارت إلى الحقيقيّة
    # ‏بالمصادفة. **قِس ما تعنيه، لا ما يسهل عدّه.**
    if pages > 1 and "labels" not in name:
        signed = any(k in last_txt for k in ("مدير الجودة", "المهندس المراجع", "الفني"))
        # ‏المطابقة على نصٍّ **مسطَّح**، لأن الكاشف كان أعمى مرّتين ولم يظهر عماه إلا حين
        # ‏انتقلت التواقيع إلى الصفحة الأولى فبقيت العلامة وحدها تحرس الذيل:
        #   ① `tracking-[0.3em]` يُخرِج العلامة «E N D  O F  R E P O R T» بفواصل بين الحروف.
        #   ② استخراج العربية بصريُّ الترتيب فتخرج «التقرير نهاية» لا «نهاية التقرير».
        # ‏كلاهما موجودٌ على الورقة ومقروءٌ بالعين، وكلاهما يفشل في مطابقةٍ حرفية.
        flat = re.sub(r"\s+", "", last_txt)
        ended = any(k in flat for k in ("ENDOFREPORT", "نهايةالتقرير", "التقريرنهاية"))
        if not signed and not ended:
            issues.append(f"آخر صفحة فيضٌ بلا مضمون ({len(last_txt)} حرفًا)")
        elif len(last_txt) < 700:
            notes.append(f"صفحةُ توقيعٍ قصيرة ({len(last_txt)} حرفًا)")
    if declared:
        if not decoded: issues.append("الوثيقة تصرّح برابط ولم يُفكّ أي QR")
        elif not any(t == declared for _, t, _, _ in decoded):
            issues.append(f"المفكوك ≠ المُصرَّح به: {decoded[0][1][:60]}")
    for _, t, mm, edge_mm in decoded:
        if mm < QR_MIN_MM: issues.append(f"QR {mm}مم < {QR_MIN_MM}مم")
        if edge_mm < QR_EDGE_MIN_MM: issues.append(f"QR على {edge_mm}مم من حافّة الورق")
        # ‏**صنفان لا صنف واحد، ويُعرَفان بمضمونهما.** أوّل صيغةٍ اشترطت `https://` على كل
        # ‏رمز فأدانت رمز الفاتورة الضريبية — وهو `TLV` بترميز base64 بحكم مواصفته لا رابطًا.
        # ‏وثانيةٌ صنّفت بـ«هل تصرّح الوثيقة بـ`data-verify-url`؟» فأدانت ورقات الملصقات
        # ‏الثلاث — تحمل روابط ولا تصرّح بها لأنها ورقُ ملصقاتٍ لا وثيقةٌ ذات ذيل.
        # ‏التصنيفُ الصحيح بالمضمون: رابطٌ إلى مضيفنا، أو `TLV` يبدأ بوسم البائع.
        if t.startswith("https://"):
            if "juhood-pro" not in t and "jpro" not in t:
                issues.append(f"رمزٌ يشير إلى مضيفٍ غريب: {t[:46]}")
        else:
            try:
                tlv = base64.b64decode(t, validate=True)
                if not (len(tlv) > 4 and tlv[0] == 1): issues.append("رمزُ الفاتورة ليس TLV يبدأ بوسم البائع")
            except Exception:
                issues.append(f"رمزٌ لا رابطًا ولا TLV: {t[:40]}")

    if issues: bad += 1
    rows.append(dict(file=name, label=label, pages=pages, w_mm=w_mm,
                     last_len=len(last_txt), qr=[(p, t, m, e) for p, t, m, e in decoded],
                     issues=issues, notes=notes))
    mark = "✘" if issues else "✔"
    qrs = f" · QR×{len(decoded)}" + (f" @{qr_mm[0]}مم" if qr_mm else "") if decoded else ""
    print(f"{mark} {label[:26]:<26} صفحات={pages} عرض={w_mm}مم آخر-صفحة={len(last_txt)}حرف{qrs}"
          + ("  ⚠ " + " · ".join(issues) if issues else "")
          + ("  · " + " · ".join(notes) if notes else ""))

json.dump(rows, open(f"{OUT}/pdf-analysis.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(f"\n{len(rows)} ملفًّا · " + ("لا عطب" if not bad else f"**{bad} معطوب**"))
sys.exit(1 if bad else 0)
