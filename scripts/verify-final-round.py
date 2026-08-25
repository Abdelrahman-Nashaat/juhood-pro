# -*- coding: utf-8 -*-
"""‏تحليلُ ما طُبع فعلًا — لا ما صُيّر في المتصفّح.

‏كلّ فحصٍ سابق للـQR كان على مستوى DOM أو RPC: «الصورة موجودة» و«الرابط مُصرَّح به».
‏وهذا لا يقول شيئًا عمّا **يشفّره المربّع**. رمزٌ يحمل مضيفًا ميّتًا أو يُطبع أصغر من
‏حدّ المسح يجتاز كلّ تلك الفحوص وهو ورقٌ ميّت. فهنا: يُنقَّط الـPDF إلى صورة، ويُفكّ
‏الرمز بـOpenCV، ويُقاس مقاسه على الورق بالمليمتر.

‏ويُعدّ الصفحات ويقرأ **آخر صفحة**: عيبُنا الأخير كان صفحةً رابعة فيها ٥٠٢ حرفًا.

  python scripts/verify-final-round.py
"""
import json, os, re, sys
import fitz  # PyMuPDF
import numpy as np
import cv2

OUT = os.environ.get("FINAL_OUT", "_review/final-round")
A4_W_MM, A4_H_MM = 210.0, 297.0
OLD_PHONE_PATTERNS = ["55 929 9897", "559299897", "55٩٢٩", "9299897"]
# ‏أدنى مقاس عمليّ لرمزٍ يُمسح بهاتف عن ورق (ISO/IEC 18004 + دليل Denso): ~15مم.
QR_MIN_MM = 15.0

def qr_boxes(page):
    """‏مواضع صور الـQR على الصفحة — تُميَّز بأنها مربّعة تقريبًا."""
    out = []
    for img in page.get_images(full=True):
        for r in page.get_image_rects(img[0]):
            if r.width > 20 and abs(r.width - r.height) / max(r.width, r.height) < 0.12:
                out.append(r)
    return out

def decode_qr(page, rect, dpi=600):
    pix = page.get_pixmap(clip=rect, dpi=dpi)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4: arr = cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
    elif pix.n == 1: arr = cv2.cvtColor(arr, cv2.COLOR_GRAY2BGR)
    else: arr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    det = cv2.QRCodeDetector()
    txt, _, _ = det.detectAndDecode(arr)
    return txt or None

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
        pg = doc[pno]
        for r in qr_boxes(pg):
            t = decode_qr(pg, r)
            mm = round(r.width * 25.4 / 72, 1)
            if t: decoded.append((pno + 1, t, mm)); qr_mm.append(mm)

    issues, notes = [], []
    if abs(w_mm - A4_W_MM) > 1.0: issues.append(f"عرض {w_mm}مم ≠ A4")
    if old_phone: issues.append(f"الرقم القديم مطبوع! {old_phone}")
    # ‏آخر صفحةٍ تحمل التواقيع وعلامة النهاية = صفحةُ توقيعٍ مشروعة، ولو كانت قصيرة.
    # ‏وآخر صفحةٍ تحمل الشريطين وحدهما = فيض. الفرق مضمونٌ لا عدد أحرف: عتبةُ ٧٠٠ حرفٍ
    # ‏التي بدأتُ بها كانت رقمًا اخترعتُه، فأدانت أربع وثائق سليمة وأشارت إلى الحقيقيّة
    # ‏بالمصادفة. **قِس ما تعنيه، لا ما يسهل عدّه.**
    if pages > 1 and "labels" not in name:
        signed = any(k in last_txt for k in ("مدير الجودة", "المهندس المراجع", "الفني"))
        ended = "END OF REPORT" in last_txt or "نهاية التقرير" in last_txt
        if not signed and not ended:
            issues.append(f"آخر صفحة فيضٌ بلا مضمون ({len(last_txt)} حرفًا)")
        elif len(last_txt) < 700:
            notes.append(f"صفحةُ توقيعٍ قصيرة ({len(last_txt)} حرفًا)")
    if declared:
        if not decoded: issues.append("الوثيقة تصرّح برابط ولم يُفكّ أي QR")
        elif not any(t == declared for _, t, _ in decoded):
            issues.append(f"المفكوك ≠ المُصرَّح به: {decoded[0][1][:60]}")
    for _, t, mm in decoded:
        if mm < QR_MIN_MM: issues.append(f"QR {mm}مم < {QR_MIN_MM}مم")
        if not t.startswith("https://"): issues.append(f"QR لا يبدأ بـhttps: {t[:40]}")

    if issues: bad += 1
    rows.append(dict(file=name, label=label, pages=pages, w_mm=w_mm,
                     last_len=len(last_txt), qr=[(p, t, m) for p, t, m in decoded],
                     issues=issues, notes=notes))
    mark = "✘" if issues else "✔"
    qrs = f" · QR×{len(decoded)}" + (f" @{qr_mm[0]}مم" if qr_mm else "") if decoded else ""
    print(f"{mark} {label[:26]:<26} صفحات={pages} عرض={w_mm}مم آخر-صفحة={len(last_txt)}حرف{qrs}"
          + ("  ⚠ " + " · ".join(issues) if issues else "")
          + ("  · " + " · ".join(notes) if notes else ""))

json.dump(rows, open(f"{OUT}/pdf-analysis.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(f"\n{len(rows)} ملفًّا · " + ("لا عطب" if not bad else f"**{bad} معطوب**"))
sys.exit(1 if bad else 0)
