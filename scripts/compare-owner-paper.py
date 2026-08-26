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
# ‏العنصر الرابع: محورُ الكمّية — «row» حين يكون الصفُّ كمّيةً والعمودُ نقطةَ فحص،
# ‏و«col» حين يكون العمودُ كمّيةً والصفُّ مرحلةً. يُصرَّح لأنه خاصّةُ الورقة لا استنتاج.
PAIRS = [
    ("الكثافة الحقلية",
     "_spec_source/real_reports/2026-07-13_field-density_3rd-layer_alkuhaili.pdf",
     "_review/final-round/test-field-density.pdf", "row"),
    ("قرص التحميل",
     "_spec_source/real_reports/2026-07-13_plate-load_JHDPRO-26-7-004_alamri.pdf",
     "_review/final-round/test-plate-load.pdf", "col"),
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


def col_x(path, page, label):
    """‏موضعُ عنوان عمودٍ أفقيًّا بالمم — لكشف انقلاب ترتيب الأعمدة."""
    d = fitz.open(path)
    if page >= len(d): return None
    for b in d[page].get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for sp in l["spans"]:
                if label.lower() in sp["text"].strip().lower():
                    return MM(sp["bbox"][0])
    return None


def mixed_decimal_groups(path, axis):
    """‏مجموعةٌ تخلط عددَ خاناتها العشرية — «97» بجوار «96.8» بجوار «4».

    ‏هذا هو صنفُ العطب الذي سمّاه المالك «طفوليًّا»، ولا يظهر في عدّ صفحاتٍ ولا ارتفاع صفّ.

    ‏و`axis` **مُصرَّح لا مُستنتَج**، وهذا ما أخطأتُ فيه أوّلَ مرّة: جمعتُ بالعمود لكلتا
    ‏الورقتين فأدنتُ كشفَ الكثافة بأربعة «عيوب» وهو سليم — فيه **الصفُّ** هو الكمّية
    ‏(«وزن التربة الرطبة» عبر ثلاث نقاط) والعمودُ نقطةُ فحصٍ تحمل كمّياتٍ شتّى. أمّا قرص
    ‏التحميل فمعكوسٌ: العمودُ كمّية والصفُّ مرحلة. مقياسٌ يُدين السليم أسوأ من لا مقياس.

    ‏والحكم على **اتّساقنا الداخليّ** لا على مطابقة ورقته: ورقتُه تخلط («2022» ثم
    ‏«1928.0» في الصفّ الواحد) لأنها Excel، فمطابقتُها هنا ليست هدفًا.
    """
    import re as _re
    d = fitz.open(path)
    out = []
    for pno, pg in enumerate(d):
        groups = {}
        for b in pg.get_text("dict")["blocks"]:
            for l in b.get("lines", []):
                for sp in l["spans"]:
                    t = sp["text"].strip()
                    if not _re.fullmatch(r"-?\d+(\.\d+)?", t): continue
                    key = round(sp["bbox"][1] / 4) if axis == "row" else round(sp["bbox"][0] / 6)
                    groups.setdefault(key, []).append(t)
        for key, vals in groups.items():
            if len(vals) < 3: continue
            dps = {len(v.split(".")[1]) if "." in v else 0 for v in vals}
            if len(dps) > 1:
                pos = MM(key * (4 if axis == "row" else 6))
                out.append((pno + 1, pos, sorted(dps), vals[:6]))
    d.close()
    return out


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

for label, his_p, our_p, _axis in PAIRS:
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
    # ‏العتبة ٢٫٥مم لا ١٫٥: الرقم الأوّل اخترعتُه، و**ورقتاه تختلفان عن بعضهما بـ٢٫١مم**
    # ‏(الكثافة 5.5مم · قرص التحميل 3.4مم). فاشتراطُ ١٫٥ يعني مطالبتَنا بأن نكون أكثفَ من
    # ‏ورقته الأخرى — وهدفٌ أضيقُ من تباينه الداخليّ ليس هدفًا بل ضجيج.
    # ‏وما زالت تُمسك العطب الذي وُضعت له: صفُّنا كان 9.8مم، أي +4.3 عن ورقة الكثافة.
    # ‏واتّجاهية: أن نكون **أكثف** منه ليس عطبًا؛ أن نكون أفشَّ هو العطب.
    ok_row = (rm_our - rm_his) <= 2.5
    ok_pg = our["pages"] <= his["pages"] + 1   # ‏ملحق ISO صفحةٌ زائدة مقبولة، لا أكثر
    print(f"\n  ‏صفُّنا ليس أفشَّ من صفّه بأكثر من ٢٫٥مم: {'✔' if ok_row else '✘'} ({rm_our:.1f} مقابل {rm_his:.1f})")
    print(f"  ‏الصفحات ≤ صفحاته + ملحق واحد:      {'✔' if ok_pg else '✘'} ({our['pages']} مقابل {his['pages']})")
    if not (ok_row and ok_pg): bad += 1


# ‏ترتيبُ الأعمدة — عطبٌ لا يظهر في عدّ الصفحات ولا في ارتفاع الصفّ.
# ‏وقع فعلًا: `dir="ltr"` وُضع على إطارٍ يُغلق **قبل** جداول المراحل، فخرجت ورقةٌ
# ‏نصفُها LTR ونصفُها مرآة. الجدولُ حينها سليمُ العرض وسليمُ الارتفاع ومعكوسُ المعنى،
# ‏فلا مقياسَ قائمٌ عندنا كان يراه.
OUR_PLT = "_review/final-round/test-plate-load.pdf"
HIS_PLT = PAIRS[1][1]
print()
print("=" * 66)
print("‏ترتيب أعمدة قرص التحميل — أينا يطابق ورقته")
print("=" * 66)
if os.path.exists(OUR_PLT):
    for a, b in [("Interval", "Correct"), ("Stress", "Ave. Settlement"), ("Gauge 1", "Gauge 2")]:
        xa, xb = col_x(OUR_PLT, 0, a), col_x(OUR_PLT, 0, b)
        ha, hb = col_x(HIS_PLT, 0, a), col_x(HIS_PLT, 0, b)
        if None in (xa, xb, ha, hb):
            print(f"  ⚠ تعذّر إيجاد «{a}» أو «{b}» في إحدى الورقتين")
            continue
        ok = (xa < xb) == (ha < hb)
        if not ok: bad += 1
        side = lambda v: "يسار" if v else "يمين"
        print(f"  {'✔' if ok else '✘'} «{a}» {side(xa < xb)} «{b}» — وعنده {side(ha < hb)}")
else:
    print("  ‏ورقتنا غير موجودة — شغّل verify-final-round.mjs")

print()
print("=" * 66)
print("‏مطابق" if not bad else f"‏**{bad} فرقًا خارج الهدف**")

print()
print("=" * 66)
print("‏اتّساق الخانات العشرية داخل الكمّية الواحدة")
print("=" * 66)
for label, his_p, our_p, _axis in PAIRS:
    if not os.path.exists(our_p):
        print(f"  ⚠ {label}: ورقتنا غير موجودة"); continue
    mine = mixed_decimal_groups(our_p, _axis)
    his = mixed_decimal_groups(his_p, _axis) if os.path.exists(his_p) else []
    if mine:
        bad += 1
        print(f"  ✘ {label}: {len(mine)} مجموعةً تخلط خاناتها")
        for pno, x, dps, sample in mine[:4]:
            print(f"      ص{pno} · عند {x:.0f}مم · خانات {dps} · مثال {sample}")
    else:
        print(f"  ✔ {label}: كل كمّيةٍ ثابتةُ الخانات")
    # ‏ورقتُه للعلم لا للحكم: تباينُها معلومٌ وسببُه Excel.
    if his:
        print(f"      (‏للعلم: ورقته تخلط في {len(his)} مجموعة — تباينُ Excel، ليس هدفًا نطابقه)")

sys.exit(1 if bad else 0)
