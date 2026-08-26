# -*- coding: utf-8 -*-
"""
‏المسطرة: ورقةُ المالك مقابل ورقتنا، بالأرقام لا بالنظرة.

‏لماذا سكربتٌ في المستودع لا قياسٌ عابر: آخر مرّة «أصلحتُ» تخطيطًا قِستُ ٢٦‏١١px
‏مقابل ارتفاع **الورقة** ١١٢٣ بدل الارتفاع **المتاح** ١٠٠٢ — فظننتُ أني نجحتُ وأنا
‏لم أتحرّك. هدفٌ لا يُطبع هدفٌ يُدّعى بلوغه. (`feedback-fix-the-measure-not-the-component`)

‏وهو يقرأ **كل** الصفحات: النسخة الأولى منه قرأت الصفحة الأولى وحدها فأبلغت «٤٢ خطًّا
‏أفقيًّا مقابل ٨١» وكأنها كثافةُ شبكةٍ ناقصة — والحقيقة أن ٤٢ كانت صفحةً من ثلاث.

    python scripts/compare-owner-paper.py
"""
import sys, io, statistics, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

try:
    import fitz  # PyMuPDF
except ImportError:
    sys.exit("‏ينقص PyMuPDF: pip install pymupdf")

MM = lambda v: v * 25.4 / 72

# ‏الزوجان الوحيدان اللذان لنا فيهما مرجعٌ أوّليّ: ورقتا المالك الصادرتان فعلًا.
PAIRS = [
    ("الكثافة الحقلية",
     "_spec_source/real_reports/2026-07-13_field-density_3rd-layer_alkuhaili.pdf",
     "_review/final-round/test-field-density.pdf"),
    ("قرص التحميل",
     "_spec_source/real_reports/2026-07-13_plate-load_JHDPRO-26-7-004_alamri.pdf",
     "_review/final-round/test-plate-load.pdf"),
]


def rules(page):
    """‏الخطوط الأفقية والرأسية المرسومة على صفحة — حدودُ الصفوف والأعمدة."""
    hs, vs = [], []
    for dr in page.get_drawings():
        for it in dr["items"]:
            if it[0] == "l":
                p1, p2 = it[1], it[2]
                if abs(p1.y - p2.y) < 0.6 and abs(p2.x - p1.x) > 30: hs.append(round(p1.y, 1))
                if abs(p1.x - p2.x) < 0.6 and abs(p2.y - p1.y) > 10: vs.append(round(p1.x, 1))
            elif it[0] == "re":
                r = it[1]
                if r.height < 1.5 and r.width > 30: hs.append(round(r.y0, 1))
                if r.width < 1.5 and r.height > 10: vs.append(round(r.x0, 1))
                if r.height >= 1.5 and r.width >= 30: hs += [round(r.y0, 1), round(r.y1, 1)]
    return sorted(set(hs)), sorted(set(vs))


def measure(path):
    if not os.path.exists(path):
        return None
    d = fitz.open(path)
    out = {"pages": len(d), "w": MM(d[0].rect.width), "h": MM(d[0].rect.height),
           "hl": 0, "vl": 0, "rows": [], "tbl_w": 0.0, "top": None, "bot": None}
    for i, pg in enumerate(d):
        hs, vs = rules(pg)
        out["hl"] += len(hs); out["vl"] += len(vs)
        # ‏ارتفاعُ الصفّ: الفجوات بين خطّين أفقيّين متتاليين ضمن مدًى معقول لصفّ جدول.
        out["rows"] += [hs[k + 1] - hs[k] for k in range(len(hs) - 1) if 4 < hs[k + 1] - hs[k] < 40]
        if vs: out["tbl_w"] = max(out["tbl_w"], MM(vs[-1] - vs[0]))
        if i == 0 and hs:
            # ‏أعلى/أدنى نصٍّ لا خط: الترويسة الملوّنة تلامس حافّة الورقة فتُفسد القياس.
            ys = [s["bbox"][1] for b in pg.get_text("dict")["blocks"]
                  for l in b.get("lines", []) for s in l["spans"] if s["text"].strip()]
            y2 = [s["bbox"][3] for b in pg.get_text("dict")["blocks"]
                  for l in b.get("lines", []) for s in l["spans"] if s["text"].strip()]
            if ys: out["top"], out["bot"] = MM(min(ys)), MM(max(y2))
    out["row_med"] = statistics.median(out["rows"]) if out["rows"] else 0
    d.close()
    return out


def fmt(v, unit="", nd=1):
    return "—" if v is None else f"{v:.{nd}f}{unit}"


TARGETS = []  # (‏اسم, ‏قيمتنا, ‏قيمته, ‏تفاوت مقبول)
bad = 0

for label, his_p, our_p in PAIRS:
    his, our = measure(his_p), measure(our_p)
    print(f"\n{'='*66}\n‏{label}\n{'='*66}")
    if not his: print(f"  ‏ورقته غير موجودة: {his_p}"); continue
    if not our: print(f"  ‏ورقتنا غير موجودة: {our_p} — شغّل verify-final-round.mjs أولًا"); bad += 1; continue

    rows = [
        ("‏عدد الصفحات",        f"{our['pages']}",                f"{his['pages']}"),
        ("‏عرض الورقة",         fmt(our["w"], "مم"),              fmt(his["w"], "مم")),
        ("‏عرض الجدول",         fmt(our["tbl_w"], "مم"),          fmt(his["tbl_w"], "مم")),
        ("‏ارتفاع الصفّ (وسيط)", fmt(MM(our["row_med"]), "مم"),   fmt(MM(his["row_med"]), "مم")),
        ("‏أوّل نصّ من الأعلى",  fmt(our["top"], "مم"),            fmt(his["top"], "مم")),
        ("‏آخر نصّ من الأعلى",   fmt(our["bot"], "مم"),            fmt(his["bot"], "مم")),
        ("‏خطوط أفقية (كل الصفحات)", str(our["hl"]),              str(his["hl"])),
        ("‏خطوط رأسية (كل الصفحات)", str(our["vl"]),              str(his["vl"])),
    ]
    print(f"  {'':28} {'‏نحن':>12}   {'‏هو':>12}")
    for name, a, b in rows:
        print(f"  {name:<28} {a:>12}   {b:>12}")

    # ‏الحكمان اللذان طلبهما المالك صراحةً: صفحةٌ أولى كورقته، وصفٌّ بكثافة صفّه.
    rm_our, rm_his = MM(our["row_med"]), MM(his["row_med"])
    ok_row = abs(rm_our - rm_his) <= 1.5
    ok_pg = our["pages"] <= his["pages"] + 1   # ‏ملحق ISO صفحةٌ زائدة مقبولة، لا أكثر
    print(f"\n  ‏ارتفاع الصفّ ضمن ±1.5مم من ورقته: {'✔' if ok_row else '✘'} ({rm_our:.1f} مقابل {rm_his:.1f})")
    print(f"  ‏الصفحات ≤ صفحاته + ملحق واحد:      {'✔' if ok_pg else '✘'} ({our['pages']} مقابل {his['pages']})")
    if not (ok_row and ok_pg): bad += 1

print(f"\n{'='*66}")
print("‏مطابق" if not bad else f"‏**{bad} زوجًا خارج الهدف**")
sys.exit(1 if bad else 0)
