# PROGRESS-STATE — compact-safe resume file

> **Purpose:** if the session is compacted/interrupted/model-switched, read THIS file + `TodoWrite` list + memory
> (`project-build-progress.md`) and resume exactly where work stopped. Never lose the mandate below.

## Active mandate (user, 2026-07-10 — supersedes "all done")

User says **«لسه في اشياء كثيرة مش تمام»** and is tired of iterations. Standing orders:

- I am **fully responsible** for the project. Full machine access, install anything, cost/time/tokens irrelevant.
- **Do NOT stop** until everything is تمام — visual AND non-visual. Iterate with myself repeatedly
  (find → fix → verify → find again with fresh eyes) instead of stopping for user review.
- Validation must be **actually useful** (physical plausibility, not just "required"). Keep optional fields optional.
- Everything verified/trusted: formulas vs SBC 2024 (full latest code in `_spec_source/saudi_codes/`) + ASTM/AASHTO.
  Formula Trust Model stays in force (Tier A cited+known-answer only certifiable).
- Care about UI, UX, features, a11y, performance, production-readiness, E2E — **beyond** what was asked.
- May ask user ONLY for manual things (run /compact, plan mode). Otherwise never block on their opinion.
- User accidentally ran multiple /compact + switched model to Opus 4.8 → **verified 2026-07-10: zero damage**
  (tree clean at `3ce9028`, 139/139 vitest, tsc 0, eslint 0).

## Method (rounds until dry)

- **R1 discovery** = 8-dimension Workflow repo audit (validation quality, formulas/standards, security/authz,
  Arabic copy+formatting, UX states, silent failures, requirements coverage, perf/a11y)
  **+ my own live browser tour** (all routes × roles, desktop+mobile, console errors).
- Triage (P0 bug / P1 must-fix / P2 improvement / P3 polish) → fix → full verify chain → deploy → live re-check.
- **R2+** = fresh-eyes sweep assuming R1 missed things. Stop after 2 consecutive rounds with nothing significant.
- Verify chain = `npx vitest run` (166) · `npx tsc --noEmit` · `npx eslint src --max-warnings 0` · `npm run build` ·
  `node scripts/verify-tests.mjs|verify-reports.mjs|verify-zatca.mjs` · live E2E via playwright-core
  (scratchpad `sbc-reader/` has node_modules) · deploy `npx vercel --prod --yes`.

## SESSION 2026-08-28 (٢) — سبعة عيوب رآها النظر: زرُّ الصورة يُسقط المحرّر · كشفٌ يناقض نفسه

جولةُ «تحقّق بشريًّا» على الوثيقة المطبوعة بدل جدول الحالة. كلُّ ما وُجد هنا كان أخضرَ في
٦٤٢ اختبارًا وفي كنسة الوصول وفي e2e.

1. **`newBlock("image")` يرمي دائمًا** — `path: z.string().min(1)` مع افتراضيّ `""`. والرميُ
   داخل `setBlocks(bs => …)` أي خارج `try`، فيهرب إلى حدّ الخطأ ويُسقط صفحة التحرير وما لم
   يُحفَظ. ⇒ `path` صار `.default("")`، والكتلة تُبنى قبل المُحدِّث، واختبارٌ يضغط **كلَّ**
   زرٍّ في اللوحة (وكان الاختبار القائم يُثبِّت العطب نفسه: «صورةٌ بلا مسار تُرفَض»).
2. **`fmtN` كان سقفًا فحذف خانةً مقيسة** — كلوريد 0.15 يُطبع 0.1 بينما النتائج المعتمدة تحته
   تقول 0.15؛ وعتباتُ ACI 318-19 للتعرّض الكبريتي بخانتين. ⇒ `dp` **حدٌّ أدنى**، مع تجاهل
   أثر الفاصلة العائمة (>6 خانات). تُحقِّق من أن RC (`roundTo(...,1)`) وهبوط قرص التحميل
   (`roundTo(...,2)`) لم يتغيّرا — وهما رقما ورقتَي المالك.
3. **`silent-blocks.ts`** — كتلٌ تُطبع فراغًا + عناوينُ أقسامٍ بلا محتوى. قِيس تقريرٌ حقيقيّ:
   ٦ من ١١ كتلة بارتفاع صفر. ⇒ تنبيهٌ مسمّى في صفحة التقرير، و**تشذيبٌ عند الاعتماد** بقيدٍ
   في `audit_log`. ⚠️ أوّلُ نسخةٍ كانت **تمنع** الاعتماد فترفض القالبَ المبذور نفسه — عطبُ
   `project-calibration-at-test-date` بعينه؛ الاختبار الآن يُمرِّر القوالب الثلاثة كلَّها.
4. **`references.ts`** — سجلٌّ `Record<TestKey, StandardRef[]>` غيرُ جزئيّ، ٥–٨ مراجع لكلّ
   وحدة برمزٍ ووصفٍ ودور. كان يُشتقّ من نصوص `equations.ts` فيطبع «ASTM D698» ثلاث مرّات
   لبروكتور وسطرًا واحدًا لـCBR. مصدرٌ واحد (`autoReferences`) يقرأ منه العارضان.
5. **`/reports/new` → «تقرير اختبار مفرد»** كان يُرسل `mode:"blank"` ⇒ وثيقةٌ لا يمكن ربطُ
   فحصٍ بها أبدًا. ⇒ اختيارُ الفحص في النموذج. و**رابطُ الكشف قبل الاعتماد** للمراجع.
6. **سجلّ التدقيق كان يُخفي عمودَ «الوصف»** — يُقرأ من القاعدة و**يُبحث فيه** ولا يُعرض،
   فالسجلّ يقول «مَن» و«أيّ نوع عملية» ولا يقول **ماذا**. ⇒ صار عمودًا ظاهرًا.
7. **سكربتُ البذر يَحسب قبل أن يكتب** — كان يقول «✔ proctor» لفحصٍ يفتح كشفُه على رسالة خطأ
   (`mold_mass_g: 0`). صار `.mts` ويرفض ما لا يُحسب ويخرج بـ1.

⚠️ **تصحيحٌ لسجلّ الجولة السابقة:** «e2e على staging ✅» فيها كانت من **ملفَّين** لا من الطقم
كاملًا. وتشغيلُ الطقم هنا أظهر فحصَين أحمرَين قائمَين: مفاتيح `/api/health` بعد إضافة
`chart_font`، وفحصٌ يعيّن أوّل ستّة اختبارات ويشترط مُشهَّدًا بينها (يحمرّ كلّما زادت
البيئة اختبارات) ⇒ صار يُصفّي على «معتمد». `feedback-a-skip-is-not-a-pass` بعينه.

### SESSION 2026-08-28 (٣) — الكشوف التسعة طُبعت ونُظر فيها: خمسةُ أرقامٍ ومخطّطان

- **`print-all-worksheets.mjs`** (جديد): يطبع الأنواع التسعة إلى PDF، يقيس العرض، يرصد
  الأرقامَ الشاذّة و«تعذّر» وأخطاءَ الطرفية، ويحفظ صورًا تُنظَر. لأن `fmtN`/`dpFromLabel`
  مشتركتان بين تسع ورقات، وكنتُ غيّرتُهما ونظرتُ في ورقتين.
- **خمسةُ أرقامٍ تخالف النتيجة المعتمدة** (٤ منها قائمةٌ من قبل): الكلوريدات 0.1/0.15 ·
  الكبريتات بخانةٍ وعتباتُ ACI بخانتين · انتفاخ CBR 2.0/1.97 · D10‏ 0.14/0.144 ·
  إجهاد CBR‏ 3.3592 خامًا. و`NumCell` أنهت النسخة الرابعة من تنسيق الأرقام.
- **`worksheet-agrees.test.ts`** (جديد): يُصيِّر التسعة ويشترط ألّا يظهر تقريبٌ أخشنُ
  لقيمةٍ معتمدة غائبة. أوّلُ صيغةٍ له أعطت إنذارًا كاذبًا (قارنَت كمّيتين مختلفتين
  بالجوار) فصار المقياسُ اشتقاقًا لا جوارًا.
- **مخطّطان معطوبان في الطباعة وحدها:** وسيلةُ إيضاح كازاجراندي تفقد بندَها الرابع
  («LL=50» على الشاشة وغائبٌ عن الـPDF — تحقّقتُ بأن نصّه ليس في الملفّ)، ومحورُها يفقد
  «100»، وتسميةُ N=25 تُطبع فوق «خط السيولة». ⇒ أسماءٌ قصيرة في الإيضاح والمعادلتان
  نصًّا في الملاحظات · `showMaxLabel` · وتسميةُ الخطّ داخل الرسم · وأسماءُ المحاور
  الرأسية صارت وسطيةً مُدارة في ستّ وحدات (كما كانت في بروكتور وحده وهو السليم).
- **`known-fixtures.ts`**: سجلٌّ واحد لمدخلات الجواب المعروف — يقرأ منه سكربتُ البذر
  وفحوصُ التوافق. وصار البذرُ يزرع **تسعة** لا سبعة.
- **`check-exports.mjs`** (جديد): ١٥ تصديرًا تُنزَّل ويُفحَص توقيعُها ومحتواها الداخلي.

~~**ما لم يُعَد التحقّق منه**: البند ١٧ · البند ١١~~ — **أُنجزا في جولة (٣):** زرُّ تنزيل
المخطّط أنتج PNG بـ٥٦ كيلوبايت، و«رسم بياني مخصّص» أُضيف وحُفظ فظهر في التقرير المطبوع؛
وأُعيد ترتيبُ كتلةٍ بلوحة المفاتيح ثم حُفظ وأُعيد التحميل فبقي الترتيب.

**البوابات:** tsc ✅ · eslint ✅ · vitest **٦٦٢ / ٥٨ ملفًّا** ✅ · build ✅ · عرضُ التقرير
المطبوع **794px = 210مم بلا تجاوز** بعد كِبَر كتلة المراجع (`print-overflow-check`).

## SESSION 2026-07-15 — Hamza feedback: «هذا الإختبارات مش كويسه» + 2 real lab PDFs → worksheet-parity rebuild

Hamza (WhatsApp) rejected the deployed tests and sent TWO real issued reports (now in
`_spec_source/real_reports/`): PLT `JHDPRO-26-7-004` (ASTM D-1196, jack-pressure loading, 2 gauges
× time intervals 0:30–6:00, unload cycle, K=P/S=66318.38, footing-settlement page S=4S₁/(1+D₁/D)²)
and a 3-point sand-cone field-density sheet (can moisture, Modified Proctor ref, spec remarks).
These PDFs are now the **primary known-answer anchors** for both modules.

- **field_density rebuilt multi-point:** schema = shared header (description/location/mdd_ref/omc_ref/
  proctor_method/required_rc/layer_thickness_cm — names `mdd_ref`/`mdd_source_test_id` kept for the
  server provenance guard) + `points[]` (worksheet weights incl. jar/cone + can moisture per D2216);
  legacy flat shape auto-upgrades via z.preprocess (no data migration). Calc computes per point +
  min_rc; verdict = all points pass. **Goldens pinned to the real sheet** (V=1210.8/1175.6/1199.4,
  ρt 1.739/1.813/1.818, w 4.0/4.1, ρd 1.742/1.747, RC 96.8/97.0). ⚠ The lab's own Excel had point-1
  ρd=ρt (cell slip) → printed RC 96.6 «مطابق»; correct math = 1.672 → RC 92.9 FAIL. We pin the
  CORRECT value (told the user; Hamza should know his template has this bug).
- **plate_load rebuilt to the lab worksheet:** stages accept `pressure_mpa` (+ optional linear
  `jack_factor_kn_per_mpa`, manual per-stage load from the jack calibration chart wins) +
  `jack_correction_kn` (corrected force = load − 0.05, display column like the sheet; stress stays
  load/area = sheet behavior) + `intervals[]` per stage (t_label/t_min/gauges; stage settlement =
  mean of LARGEST-t interval) for loading AND unloading; `footing_checks[]` (isolated/strip/raft,
  bearing kg/cm²×98.0665, S₁ from curve or manual, allowable 25/25/50 default, Safe verdict; formula
  ≡ Terzaghi-Peck cohesionless at Bp=0.3 — warning gate for other plate sizes); header fields
  point_no/easting/northing/weather/soil_desc/location. New certified `ks_max` = q_max/s_max
  («Sub Grade Modulus K=P/S», golden = 66318 from the real report) + max_settlement; ks@1.25mm kept.
  Default standard now **ASTM D1196** (the sheet's citation); label = «قرص التحميل (تحميل الصفيحة)».
  summary gains stage_detail/unload_detail (pressure/load/corrected/q/s/intervals) + footing_results.
- **Worksheet A4 reports** (`report/worksheets.tsx`): FieldDensityWorksheet (rows × N point columns,
  proctor block, remarks + compliance line) + PlateLoadWorksheet (header grid, per-stage interval
  blocks, unloading, summary table, conclusion K=P/S, footing-estimation table) — rendered instead
  of the generic table for those keys (generic table now shows certified-only below). PLT chart
  x-axis moved to TOP (sheet orientation).
- **Calculator UIs rewritten:** FD = worksheet grid (rows × add/remove point columns, live computed
  rows, proctor/OMC picker now snapshots omc too — page.tsx pick includes omc). PLT = pressure mode
  + intervals editor («الفترات القياسية م1..م5» prefill 0:30/1/2/3/6) + footing table + header block;
  display means now use Decimal roundTo (2.885→2.89 parity with print).
- **saveTestResultAction:** `performed_date` never left null — falls back to stored else
  `riyadhTodayIso()` (DATE TESTED prints on worksheets).
- **company_settings updated from the OFFICIAL letterhead** (was my ZATCA-era placeholders):
  CR **2050204481** (real, from the seal), address «الدمام - أمام الراجحي - شارع أبوبكر - حي المنار»,
  district المنار/street شارع أبوبكر, name_en «Johood Pro Company Limited», phone «00966 0511451505»
  (letterhead; the older +966 55 929 9897 from the original chat was replaced — Hamza can edit in
  /settings), report_footer_ar = services tagline. Login-page hardcoded «الفيصلية» → «حي المنار».
- **Verified:** vitest **183** (170→183; all real-sheet goldens) · tsc 0 · eslint 0 · build ·
  verify-tests 17/17 · full browser E2E (create→enter real data→live values match sheet→finalize→
  approve→worksheet report renders; legacy PLT row [Hamza's 2/2.5/3 kN attempt today] loads fine) ·
  0 console errors. E2E showcase tests KEPT as demo (FD JPR-S-2026-00015 approved «غير مطابق» honest
  verdict; PLT JPR-S-2026-00016 approved, K=66318.14).
- Both PDFs committed under `_spec_source/real_reports/`.

## 2026-08-24 — الاعتماد وأرامكو: حقلٌ واحد كان يخلط ثلاث هويّات · ومعيارٌ يُطبع ولا يُقاس

**السياق الجديد من المستخدم:** «لديهم تعاملات مع أرامكو» و«أكيد معتمدين من GAC/SAC».
والثاني **اعتقادٌ لا رقم** — فالقرار الهندسيّ: تُبنى القدرة كاملةً، ويُقفَل المخرَج على
بياناتٍ حقيقية. لا تُطبع علامةُ اعتمادٍ حتى يصل رقمُها ووثيقةُ نطاقها.

### المصادر الأوّلية التي فُتحت (لا ملخّصات)
- `GAC TN 6.0` v5.1 (7/11/2021) — ١٤ صفحة، استُخرج نصّها.
- `SAES-A-114` **إصدار 28/4/2004** ⚠️ — ١٦ صفحة. يُذكر بتاريخه في كل استشهاد.
- **لم أصل إلى:** `SAIC-A-1001` · `SATIP-A-114-01` · إصدار SAES الساري. مطلوبة بالاسم.
- التفصيل كلّه في **`_review/ACCREDITATION-AND-ARAMCO.md`** (بندًا بندًا).

### ما بُني
1. **٠٠٣٠** — `accreditation_no` كان حقلًا واحدًا عنوانه «رقم ترخيص/اعتماد المختبر»
   ويُطبع «ترخيص المختبر». ثلاث هويّات مختلفة في خانة واحدة ⇒ فُصلت: رخصةُ مزاولة ·
   شهادةُ اعتماد (جهة · رقم · اسم النطاق · موقع · مدّة · رمز مرفوع) · رقمُ أرامكو.
   وجدول `accredited_scope` — الاعتماد لطرقٍ بعينها لا للمختبر.
2. **`accreditationClaim`** — ست بوّابات، كلٌّ برقم بندها، و١٧ اختبارًا. والحكم عند
   **تاريخ إجراء الفحص** لا عند اليوم (كحكم معايرة الجهاز).
3. **قاعدة القرار** (`ISO/IEC 17025 §7.8.6.2`) — كل «مطابق ✓» كان يُطبع بلا ذكر كيف
   بُلغ. والمكتوب هو ما يفعله الكود: قبولٌ بسيط بلا نطاق حراسة.
4. **`/settings/accreditation`** — الصفحة التي طلبها المستخدم بالاسم: حقول + **معاينة
   حيّة تُصيَّر بمكوّنات الطباعة نفسها** + بطاقةُ حكمٍ تستدعي الدالّة الحارسة عينها.
5. **٠٠٣١** — الشهادة و`/verify` وتصدير DOCX صارت تحمل ما تحمله الورقة. والقرار
   **مجمَّدٌ في اللقطة** لا يُحسب عند المسح.
6. **أرامكو:** إحداثيّان ومنسوبٌ لكل نقطة (§5.2.1) · معيار الرطوبة ±٣٪ حول المثلى
   (§6.3.2.7) · سوابقُ قبول ٩٠/٩٥٪ (§6.3.2.5) · **سجلّ الدكّ المجمَّع**
   `/projects/[id]/compaction` بزرّ «آخر أسبوعين».

### أربعة عيوب كشفها **تشغيلُ المسار الموجب** — لا اختبارُ وحدة
- **٠٠٣٢:** `audit_trigger()` تكتب `new.id` ومفتاح `accredited_scope` نصّيّ ⇒ كل إدخالٍ
  يسقط بـ`42703`. **زرّ «حفظ النطاق» كان معطَّلًا في الإنتاج والميزة كلّها معه.**
  ⇒ قاعدة مسجَّلة: جدولٌ جديد عليه `audit_trigger` يجب أن يحمل `id uuid`.
- `omc_ref` **كان يُطبع ولا يُقاس** منذ أوّل يوم. (وورقة م. حمزة داخل المدى — العيب عندنا.)
- **المشية كانت تتصفّح بيئة الاختبار وتقرأ المعرّفات من الإنتاج** ⇒ ثلاث محطّات
  تُصيّر «السجل غير موجود» وتُبلَّغ **نظيفة**. علامةٌ خضراء على صفحة ٤٠٤.
- **الكنسة بقيت ٥٤ محطة** بعد بناء سطحين. عددٌ لا يتحرّك = تغطيةٌ لم تتّسع. ⇒ ٥٦.

### وثلاث حالاتٍ خاطئة مرّت بها أدواتي قبل أن تصحّ
`order by … limit 4` أعاد نوعًا واحدًا فلم يُنفَّذ الفرع السالب · ثم صاح المقياس ذئبًا
(الشرط تكافؤ لا وجود) · و`process.exit` داخل `try` تخطّى `finally` فتركت الأداةُ بيئةَ
الاختبار ملوَّثة، و`catch` ابتلع السقوط فأُعلن النجاح.

### المقيس (2026-08-24)
`gate:fast`: tsc 0 · eslint 0 · **477 اختبارًا / 47 ملفًّا** · build ✓
الطباعة على بيئة الاختبار: ٥ وثائق + سجلّ الدكّ (١٨ صفًّا) **كلّها 794px = ٢١٠مم**، ولا
تصادم مع ختمٍ صناعيّ مثبَّت للقياس · المشية: **١٠ محطّات، صفر خارج الإطار** ·
الوصول على الإنتاج: **٥٦ محطة · ٩ حوارات · ٠ مخالفة** · الإنتاج `0f1927a`.

### الباقي — كلّه بيد المستخدم لا بيدي
رقمُ الاعتماد **ووثيقةُ نطاقه** · اسمُ المختبر وموقعُه كما فيها · تاريخا السريان ·
ملفُّ الرمز · رقمُ أرامكو · رخصةُ المزاولة · نماذجُ `SAIC-A-1001`/`SATIP-A-114-01`
وإصدارُ SAES الساري. والرسالة مكتوبة في `_review/MESSAGE-TO-HAMZA.md` — **غير مُرسَلة**.

---

## 2026-08-23 — دورة الـQR اكتملت: سجلٌّ يراه المختبر · ورقٌ يقول ما يفعله الرمز · وباركود لكل معاملة

‏السجلّ الكامل في **`_review/QR-STATE.md`**. الخلاصة التنفيذية:

**النصف الغائب.** `verify_certificate` تسجّل كل مسحة منذ 0005 ولا شاشة تقرؤها. وقبل عرض
‏الجدول فحصتُ محتواه: **الـ٥٦ صفًّا في الإنتاج كلّها آليّة أو من متصفّحي** (curl · node ·
verify-test · ‏سلاسل فارغة) — لا مسحةَ هاتفٍ واحدة. أُرشفت خارج git (فيها IP) ثم فُرّغت
‏عبر `scripts/prod-purge-test-scans.mjs --confirm`. ⇒ `scan-log.tsx` (مطويّة فوق الوثيقة،
‏قيسَ موضعها 265px بعد أن كانت 1758px) + شريط نشاط ٣٠ يومًا مع **محاولات الرموز غير
‏الموجودة** (صفوفها بلا `certificate_id` فلا تظهر في أي صفحة شهادة).

**الورق.** الشهادة كانت تطبع الرابط بالرمز المبهم **مرّتين**، وتذييلها يقول «ادخل رقمها
‏على ‹رابطٍ يحمل الرمز›» — طلبٌ ينقض نفسه، وأربعون خانةً سداسية تتشظّى ثنائيّةَ الاتجاه.
‏لم يكشفها بحثٌ في الكود (تُمرَّر باسم `verifyUrl`) بل **اللقطة بعرض 390px**. وصفحة
‏الشهادات كانت تقول «افتح jpro.sa/verify» — النطاق الذي يردّ ٤٠٤.

**جواب المسح.** `0028`: المُستبدَلة تدلّ على رقم بديلها وتاريخه وتمشي السلسلة إلى آخرها،
**بلا رمزها المبهم** — فلا تصير ورقةٌ قديمة مفتاحًا لسجلٍّ أحدث. و`0029` فهرسان زمنيّان.

**ورجوعٌ إلى كلام م. حمزة نفسه** (`transcript_full.md`): «باركود **لكل معاملة**» و«باركود
‏لكل تقرير». وبمطابقة الجدول الذي وافق عليه: **طلبات الاختبار بلا شيء**، وسجلّ الطباعة
‏يستثني كشف الاختبار. ⇒ `/s/` صار يقرأ البادئة ويوجّه لكل الأنواع الستّة (والمسار لم
‏يتغيّر فالملصقات المطبوعة تبقى حيّة) · بطاقة رمز على المعاملة + `/requests/labels` ·
‏رمز تتبّع على المسودّة بنصٍّ «غير معتمد بعد» · وطباعة الكشف تُسجَّل (كان له **زرّ محلّيّ
‏مكرَّر** لا يفعل إلا `window.print()`، فبقي خارج كل ما أُضيف إلى الزرّ المشترك).

**وأدواتي أخطأت مرّتين في ساعة:** مقياس المشية صاح ذئبًا (١٤٤ خروجًا كلّها جدولٌ يُمرَّر)
‏ثم **عَمِيَ تمامًا** (صفرٌ نظيف على كل شيء لأن `body` عليه `overflow-x: hidden`) —
‏والثانية تُقرأ نجاحًا. ⇒ يحقن الآن عنصرًا 700px في كل تشغيل ويسقط إن لم يلتقطه. وكنسة
‏الوصول لم تكن تعدّ `summary`، وعدّها يتذبذب ±٢٥ بين تشغيلين (945 · 925 · 949) —
‏فالقاطع هو المحطات والحوارات والعناوين لا عدّ العناصر.

**مؤجَّل بقرار:** الرمز الموقَّع ذاتيّ الاحتواء — لا لتوقيت المراجعة وحده بل لأن مفتّش
‏البلدية لن يثبّت تطبيق تحقّقٍ خاصًّا بجهود، ورمزٌ موقَّع بلا جهةٍ تقرؤه تمثيلٌ لا ميزة.
**وينتظر م. حمزة:** رقم ترخيص المختبر (`accreditation_no`) — الحقل وموضعه المطبوع جاهزان.

## 2026-08-22 — ورقُ المختبر صار ورقَه · وكشفٌ كان يُطبع أعرضَ من ورقته فيسقط عمود

**السياق:** هدف `/goal` — «التقارير والـQR يؤدّون الغرض كاملًا»، وينتهي بأن يُسأل م. حمزة
رأيه فيهما. فالمقياس هو **المخرَج على الورق**، لا خضرة البوّابة.

**المصدر الأوّليّ استُخرج من جديد** (`_spec_source/real_reports/`): الملفّ يحوي، إضافةً إلى
الصفحات، **قالبَ الورق نفسه** ككائن صورة مستقلّ (فهرس 0: شريطان كحليّان + العلامة المائية)،
و**الختم المثمَّن** (فهرس 6، 247×217)، وكل نصّ كصورة شفّافة بـSMask منفصل.

| قبل | بعد |
|---|---|
| مربّع شعار ٤٨×٤٨ + ٣ أسطر تواصل — لا شبه بورقته | شريطان كحليّان بلسان شبه منحرف، بنِسَبٍ **مقيسة من ملفّه** |
| كشف الاختبار `<div>` مسطّح: الترويسة مرّة واحدة | `thead`/`tfoot` ⇒ تتكرّر على **كل** صفحة A4 |
| `max-w-[820px]` = **٢١٧مم** على ورقة ٢١٠مم | عرضٌ صريح ٢١٠مم + `table-layout: fixed` |
| قرص التحميل: عمودا «القوة المصححة» و«متوسط الهبوط» **يسقطان من الورقة** | كل الأعمدة داخل الورقة — مقيس على PDF |
| قرص التحميل ٤ صفحات | **٣** — كورقته بالضبط |
| لا ملصق «معتمد» رغم أنه الطلب الحرفيّ | `/certificates/labels` |
| لا مُعرّف على كل صفحة ولا علامة نهاية | كلاهما — ISO 17025 §7.8.2.1(b) |

**العيب الأخطر ولم يكن أحد يراه:** الإطار ٨٢٠px، و٨٢٠px عند 96dpi = ٢١٧مم. فكل وثيقة
مطبوعة كانت أعرض من ورقتها منذ اليوم الأول. على الشاشة سليمة تمامًا — الشاشة لا تعرف حدًّا
للعرض. ولا يكشفه tsc ولا eslint ولا اختبار وحدة ولا كنسةُ وصول: **يُكشف بطباعة PDF بمقاس A4
والنظر فيه**، وهو ما لم يُفعل قطّ قبل اليوم.

**المقيس:** `gate:fast` ⇐ tsc 0 · eslint 0 · **٤٣١ اختبارًا / ٤٣ ملفًّا** · build ✓.
والمقارنة ورقةً بورقة في `_review/REPORT-VS-REAL.md`، وصورها في `_review/comparison/`
(خارج git: فيها أسماء عملاء حقيقيين).

**الختم:** استُخرج من ملفّه، وثُبّت **للتجربة فقط** بأمر المستخدم، ثم أُزيل بعد التصوير
(`node scripts/set-company-seal.mjs --clear`). قاعدة الإنتاج الآن بلا ختم كما كانت.

**ما لم يُنجَز ويُقال:** «صفحة ٣ من ٧» تحتاج عدّادات `@page` وChrome لا يدعمها · ترويسة Word
تحمل مضمون الترويسة لا هندستها · و**٧ كشوف من ٩ تخطيطها استنتاج** لا مطابقةَ ورقةٍ صادرة.


## Current status (updated 2026-07-11 — R1→R4 COMPLETE, converged; final handoff next)

- **Round:** CONVERGED after R4. R1 (81 findings, Batches A–I) → R2 (2 significant) → R3 (1 minor) →
  R4 (0 significant) = two consecutive rounds with nothing significant + two clean live tours. Audit
  JSON in scratchpad `audit/*.json`; summary `_review/R1-findings.md`.
- **Commits on `main`:** `cfea861` (R1 wave: batches A–I + vitest pool fix) · `2f04b54` (R2: tafqit
  halala=100 carry→golden; dashboard mobile horizontal overflow→min-w-0 grid item + body overflow-x
  safety) · `e463e22` (R3: receivables "today"→Riyadh via shared riyadhTodayIso()). All deployed to
  prod (juhood-pro.vercel.app).
- **R2/R3/R4 verification:** vitest 167 · tsc 0 · eslint 0 · next build · verify-tests 17 /
  verify-reports 12 / verify-zatca 17 · runtime smoke of 4 client surfaces (logo upload, tests
  filters, echart PNG download, report template dialog) 0 errors · TWO full live tours (96 visits
  each, all roles × desktop/mobile) 0 pageerrors/5xx/console-errors, RBAC gating correct · mobile
  overflow scan 19/19 routes @390px (dashboard + all list/detail) · visual inspection of dashboard
  (desktop+mobile), calculator, tax-invoice (tafqit+QR), certificate, public-verify, settings
  (logo uploader), request-detail — all production-quality.
- **Scratchpad R2+ tooling (reusable):** `scratchpad/tour/` — tour.mjs (roles×routes×viewports),
  smoke.mjs (4-surface runtime), scan-all-mobile[-prod].mjs (390px overflow scan), find-overflow/
  chart-measure/pinpoint461 (RTL overflow diagnosis); `scratchpad/analyze-tour.mjs` (summary.json
  triage, filters expected RBAC/404 noise).
- **DONE — Batch A** (calc modules): proctor negw/rt gates + ≥4-point certify; atterberg trial physics
  + method A/B gates + flow_index Tier B + `cls_gradation` gate; chemical organic gate + so4 unit warning
  + unrounded mg/kg; CBR 0.2-in governing + `rerun_confirmed`; plate_load origin (0,0) + qult_manual gate
  + rounded verdicts + IS 1888 citations; sieve inverted-spec gate + rounded verdicts + cobbles gate;
  USCS tie→SAND; KSA timezone pinning; zod Arabic locale (`src/lib/zod-ar.ts`). 165 tests green.
- **DONE — Batch B** (actions/schemas): `arDbError` sweep in all 11 action files; samples/requests zod
  schemas + date/depth refines; reports logReportPrint UUID+visibility guard; employees self-lockout guard;
  FD w_percent required (Arabic); atterberg gradation sum≈100 refine; chemical/sieve schema refines.
- **DONE — Batch C** (calculator UIs): new `src/components/tests/calc-input.tsx` (NumField htmlFor/id +
  numeric attrs, CellNum aria-labels, CalcBlocked shows the real zod error, PartialRowsNote+isPartialRow);
  all 8 calculators: P0 `w_percent ?? 0` removed, atterberg gradation `?? 0` removed, partial-row block
  on save + red-cell highlight, delete-button aria-labels; CBR rerun checkbox; invoice-form-dialog
  quantity/vat no-fallback validation. tsc 0 / eslint 0 / vitest 165.
- **DONE — Batch D** (silent failures, 16/16): zatca recordSubmission checks+retry+localSaveWarning
  (surfaced via issue/resubmit actions + invoice-detail toasts); finance updateInvoice delete checked +
  create/note rollback checked; reports submit zero-row guard; snapshot throws on incomplete (approve
  catches); DOCX/XLSX/test exports fail loudly via src/lib/export-error.ts Arabic pages; report-html
  failNote for chart/classification/summary/special_soils; finance reports+print pages throw on read
  errors; attachments orphan cleanup + delete-order fix; test_links/equipment/calibrations checked;
  permissions.ts my_permissions RPC error → throw (not deny-all); zatca onboard deactivate checked.
- **DONE — Batch E** (UX framework): (app)/loading.tsx skeleton, (app)/error.tsx + global-error.tsx +
  (app)/not-found.tsx + root not-found.tsx (all Arabic); login ?reason=inactive notice + (app)/layout
  distinguishes deactivated; tests list search(sample code)+status/type filters+pagination
  (tests-filters.tsx + components/list-pagination.tsx); requests/clients/certificates/reports paginated
  (PAGE_SIZE 25, count exact); new-test dialog sample-retry (no duplicate samples); signout pending
  (useFormStatus); metadata titles tests+equipment; طلبات الخدمة→طلبات الاختبار (requests page).
- **DONE — Batch F** (perf/a11y): echart.tsx → echarts/core + line/scatter/bar/pie only; gold-600
  → #856817 (AA 5.3:1 white / 4.8:1 tint; button gold hover → gold-300); tests/[id] 6 queries →
  Promise.all; logo-nav.png 128px 19KB (shell/login/verify; print docs keep 512px); TipTap aria-pressed;
  useUnsavedGuard+UnsavedChip in calc-input.tsx wired into ALL 8 calculators (beforeunload + chip,
  markClean on save). tsc 0 / eslint 0 / 165 tests after each batch.
- **DONE — Batch G** (migration 0018 + 0019, applied live via Management API + types regenerated):
  verify_certificate v3 (per-IP 60/24h scan cap → `{found:false,rate_limited:true}`; BY-SERIAL reduced
  payload — NO cert_number/title/client/results, verified via live key diff); ZATCA immutability triggers
  (invoice + invoice_items block financial edit/delete of chain-committed invoices, Arabic 42501 — all
  three paths verified live against a real reported invoice); employees + role/employee_permissions audit
  triggers (composite-key entity_id); archive_objects_delete owner/owner_id policy; DEFINER REVOKEs on
  next_counter/gen_serial_*/recompute_*/zatca_commit_issue (verified authenticated insert still generates
  serials); audit_log + cert_scans indexes; 0019 archive_items security_invoker view (attachments ∪
  report_attachments) → archive page reads it.
- **DONE — Batch H** (Arabic): ZATCA kind/status AR maps in invoice-detail submission log; tafqit.ts full
  tamyiz agreement rewrite (riyal/halala gender+dual+3-10/11-99 forms, 5 goldens); report-editor
  window.confirm/prompt → shadcn Dialog (fork + save-template); cert status confirmed feminine everywhere
  (CERTIFICATE_STATUS_AR سارية ومعتمدة/ملغاة/محدّثة، certificate-document ✓معتمدة، verify page).
- **DONE — Batch I** (coverage): plate_load 11 optional field-sheet metadata fields (schema + metaOn UI,
  outside every calc); company_settings logo upload (≤300KB PNG/JPG/WebP) + slogan_ar + report_footer_ar
  (settings form + LogoUploader + zatca actions) wired into ALL documents (cert/report/tax-invoice) +
  co.logo_url fallback; logCertificatePrintAction audit on cert print; chart PNG export button in
  echart.tsx (lazy CanvasRenderer); archive page copy/entity/DOC maps incl. report_attachment;
  GO-LIVE-MASTER-CHECKLIST §1/ج (logo/footer/signatures) + §5 (PDF-print + Univer deferral, dropped done
  tafqit line) + test-count 107→166.
- **DONE — vitest pool fix (2026-07-11):** default `npx vitest run` (forks pool) failed on
  vite8+vitest4+Windows — all 17 files collected 0 tests with "Cannot read properties of undefined
  (reading 'config')" (phantom failure; single-file runs passed). Pinned `pool:"threads"` in
  vitest.config.ts → `npm test` green, 166 tests, ~2× faster. This is the exact command in the go-live
  checklist, so the phantom failure would have alarmed Hamza/CI.
- **NEXT:** self-driven fix marathon is COMPLETE and converged. Deliver the Arabic handoff to the
  on-machine user (who forwards to Eng. Hamza). Remaining items are all HAMZA-manual (go-live
  checklist §1: ZATCA production OTP, real equipment+calibration, company_settings, demo-data purge,
  branch merge is moot — commits already on `main`). Do NOT restart rounds unless the user reports a
  new issue. Aramco SAES files still NOT started (await user).
- Findings log: `_review/R1-findings.md` (+ scratchpad audit/*.json for ux/silent/coverage/perf_a11y detail).

## Fixed context (do not re-derive)

- Prod URL https://juhood-pro.vercel.app · Supabase ref `itrcoxymnqmlpxdlhkrh` (Management API via
  `SUPABASE_ACCESS_TOKEN` in `.env.local`; migrations 0001–0019 applied). Never print secrets/PAT.
- Demo role-picker login is INTENTIONALLY on in prod for Hamza's preview (`DEMO_LOGINS` +
  `DEMO_LOGINS_ALLOW_PRODUCTION`) — remove at real go-live (see GO-LIVE-MASTER-CHECKLIST §د).
- CRON_SECRET set (fail-closed cron); `/api/cron` exempt from session gate by design.
- Commits stay on `main` (user authorized autonomous fixing after the 2026-07-04 merge).
- Awaiting from user (do NOT start): Aramco SAES files; Hamza's go-live manual items.

---

## 2026-08-11/12 — Master Plan M1.2 approved · M0 + CORE wave 1 (branch `m0-safety`)

Plan file: `C:\Users\WindowS 10\.claude\plans\graceful-moseying-dream.md`.
Approved scope: **M0 + P0 + CP1**, then continuous re-planning without re-asking.

**Standing rules for this build** (from the owner-side user, explicit):
- Full permissions incl. production; the constraint belongs on the *automation*, not on access.
  A `/goal` loop must never touch prod; deliberate operations may.
- General approval for production deploys once the gate is green.
- Keep the role-picker login. Login is settled — do not polish it further.
- **The core is the priority, not scaffolding.**
- **ZATCA is out of scope. Never rotate `ZATCA_ENC_KEY`** — rotating without re-encrypting
  destroys the stored EGS keys.
- Never print secret values in commands or reports.
- Blocked / need a manual step / question for Eng. Hamza → **AskUserQuestion**, never prose.

**Corrections to earlier project beliefs**
- `/goal` is an official built-in command (v2.1.139+; this machine 2.1.227) — no custom stop hook.
- `scripts/verify-*.mjs` **write to the production database**. They must never sit in an automatic gate.
  Pending: hard staging-ref allowlist + removal of the hardcoded absolute `.env.local` path.
- `jhoodhamza26@gmail.com` is the on-machine user's address, not Eng. Hamza's.

**Verified baseline (executed, not claimed):** `tsc` 0 · `eslint` 0 · `vitest` **183/183** ·
`next build` ok · live browser E2E with zero console errors.
Note: `--reporter=basic` no longer exists in vitest 4 and makes the run exit 1 *without running
anything* — exactly the silent-failure mode `vitest.config.ts` warns about. Use a bare `vitest run`.

**Shipped**
| Commit | What |
|---|---|
| `4125a47`, `e5efe4a` | Owner manager account; role picker gated behind a one-time preview link (`/preview?k=…` → httpOnly cookie holding an **HMAC**, not the key). Gate re-checked inside the server action. `autoCompactEnabled: true`. |
| `e545f68` + migration **`0020_certificate_integrity.sql`** (applied to prod) | `issue_certificate` froze company facts **hardcoded in migration 0005** — every certificate carried the superseded phone `+966 55 929 9897`; it now reads `company_settings` at issue time (plus CR, VAT, address, accreditation). And `verify_certificate` was enumerable: `p_ip` was optional so a direct RPC call skipped the cap, and sequential cert numbers were accepted as keys. Now only the opaque `verify_token` returns the full payload; `cert_number`/`subject_serial` return status + issuing company only; the cap always applies. The certificate QR now encodes the token. |
| `94534f0` | **Projects module** — `src/lib/actions/projects.ts`, `/projects`, `/projects/[id]`, project picker on the request form (narrowed to the client), "new project" on the client tab. The table had existed since 0002 with RLS and a permission and *no write path*. |
| `aafe32e` | **Samples + equipment editable** — update/delete for both, with the right refusals: samples locked once a test is reviewed/approved, equipment undeletable once linked to a test (ISO 17025 traceability) with retirement offered instead. New `/samples` list. |

**Next:** boreholes + SPT + boring log + geotechnical study report → live Excel engine
(**Univer, Apache-2.0 — HyperFormula is GPLv3/commercial and is banned**) + field-data import →
safety net (CI, Playwright E2E in-repo, Sentry, secret rotation, staging project) → **CP1**: hand
Eng. Hamza one real end-to-end job and let his usage reorder everything after it.

## 2026-08-14 — P0-4 «الرصد»: a production error is now visible inside the product

**The gap, as the plan stated it:** «خطأ في الإنتاج **لا يُرى إلا إذا اشتكى مستخدم على واتساب»**.
Vercel's log had the line; nobody at the lab opens Vercel.

**Measured before designing** (three deliberate throws on a real production build, logging
`err.digest` + `Object.getOwnPropertyNames(err)` inside `onRequestError`) — do not re-derive:

| error kind | `digest` | note |
|---|---|---|
| page render (RSC) | **present** | the *same* string reaches the user as «رمز المتابعة» |
| route handler | **absent** | `ownKeys = [stack, message]` |
| server action | **absent** | arrives as `routeType: "render"` + POST |

Fired exactly once per error in all three. Because two of the three have no digest, every capture
carries a `ref` we mint (`BJ4K-7QW2`, no 0/O/1/I), and both error boundaries show `digest ?? ref`.

**Shipped** — `5716741`, `9d7c598`, migration **`0023_app_errors.sql`** (applied to prod):
- `src/instrumentation.ts` — **inside `src/`, beside `app/`**. At the repo root it does not error, it
  is simply never called.
- `src/lib/observability/` — `log.ts` (isomorphic, redacts before writing), `report.ts` (server-only:
  stdout **first**, then a bounded/throttled `app_errors` row that cannot throw), `fingerprint.ts`
  (grouping + throttle, extracted so vitest can reach it), `client.ts` (browser → `/api/client-error`,
  authenticated employees only).
- The filter catches crashes only. This app's dominant failure is an action returning `{ ok: false }`
  quietly, so the 14 silent server-side `console.error` sites now call `reportError` directly.
- `/audit/errors` — manager/`audit.view` inbox (counters, search by ref/digest, group view, **group**
  acknowledge). Sidebar entry added; nav highlight now picks the longest matching route.
- A manager gets a bell notification when a fingerprint has **no open report** — not "first ever",
  which would silence a bug forever after its second occurrence.
- Retention executed by the 03:00 cron: acknowledged 30 days, everything 90.

**Sentry: deliberately NOT installed.** Its Next wrapper rewrites the build pipeline for source-map
upload — real risk on Next 16 for zero benefit with no DSN. The seam is one function; if `SENTRY_DSN`
is ever set with no transport, the log says so once.

**Verified on production, not claimed:**
- prune: 3 synthetic rows → acked-45d deleted, open-120d deleted, open-45d survived, response said
  `pruned: 2`. Matches.
- capture chain: signed in as manager on `juhood-pro.vercel.app`, POSTed a browser error → `200 {ref}`
  → row carries employee + stack + redacted context → notification «خطأ جديد في النظام — HED3-BZUD»
  reached both managers → visible in `/audit/errors`. All test artifacts deleted afterwards.
- Gates: `tsc` 0 · `eslint` 0 · `vitest` **303** (from 279) · `next build` · E2E **23 passed / 1
  skipped** against production.

**The notify branch, verified on `7bf5917` (the branch the first proof did NOT exercise):**
one stable message ⇒ one fingerprint. Occurrence 1 → bell «خطأ جديد في النظام — R6T8-FK4U».
Occurrence 2 while the report is open → **no new bell** (still one event, 2 rows = 2 managers).
Group acknowledged **through the real UI button** → both rows carry `acknowledged_at` +
`acknowledged_by`. Occurrence 3 after that → **new bell** «… — A3JD-KVD7». All artifacts deleted;
`app_errors` is empty again.

`7bf5917` also removed the per-instance Set that used to short-circuit that decision: it only saved a
head-count the throttle already bounds, and it silently swallowed the bell for an acknowledged bug
that returned while an instance was still warm.

**Honest limit:** on Vercel the response may be flushed and the instance frozen while the insert is in
flight. The stdout line always lands; the row usually does. Do not claim otherwise.

### Uptime watchdog — migration `0024_uptime_watch.sql` (applied to prod)

`/api/health` answered correctly and **nobody was asking it**. And `app_errors` structurally cannot
catch the worst case — the server being down means no code runs to write a row. So the second machine
asks: `pg_cron` + `pg_net` on Supabase call `https://juhood-pro.vercel.app/api/health` every 5
minutes. No external account, no subscription.

- `public.uptime_checks` (manager/`audit.view` read, service-role write, 30-day prune inside the tick).
- `public.uptime_tick()` evaluates the **previous** pulse then fires the next — `pg_net` is async, so
  the response only materialises after the transaction that queued it commits. One tick = one
  transaction; this is also why the whole flow cannot be tested inside a single `execute_sql` script.
- Writes to the inbox and rings the bell **on transitions only** — one row per outage, not one every
  5 minutes; and a recovery notification that says how long it lasted.
- Surfaced as a 4th card on `/audit/errors`: running/down, last check, outages in 7 days.

**Verified on production:** 200 → `ok=true`; a forced 404 → `ok=false`, `app_errors` row `UP-4C2129`,
bell «الموقع لا يستجيب»; back to 200 → bell «عاد الموقع للعمل — انقطاع منذ … (1 دقيقة)». Then the real
schedule was confirmed firing by itself: `cron.job_run_details` shows runs at 22:20 and 22:25 UTC,
both `succeeded`, with the 22:20 pulse evaluated by the 22:25 run. Test rows deleted.

**Known limit, stated plainly:** the alert channel is the app's own bell, so it is read *after*
recovery. A push to a phone *during* an outage still needs an external account — that is the only
piece of P0-4 left, and it is a human step.

**Still needs a human:** an account for phone-time alerting (UptimeRobot free tier is enough), and a
Sentry DSN if we ever want off-box error storage.

### الشاهد الخارجي — UptimeRobot (2026-08-15)

المالك أنشأ الحساب وسلّم المفتاح، فسقط آخر بند بشري في P0-4. حساب `jhoodhamza26@gmail.com`
— بريد م. حمزة نفسه، فالتنبيه يصله مباشرةً.

- **المراقب الذي جاء مع الحساب كان يراقب `/`** — وهي تُعيد التوجيه ٣٠٧ إلى `/login`، وصفحة
  الدخول تُصيَّر تصييرًا سليمًا والقاعدة ميتة. كان سيقول «يعمل» طوال العطل الذي يهمّ.
  المراقب الحقيقي الآن `803742440` على `/api/health`: الحالة ٥٠٣ حين `db=false`، فرمز الحالة
  وحده يحمل الإشارة بلا قاعدة كلمة مفتاحية.
- `803742390` بقي على `/` — «هل الموقع يُردّ أصلًا» إشارة مستقلّة، والحساب يتّسع لخمسين.
- صفحة حالة عامة `https://stats.uptimerobot.com/NPJReILuKK`، مربوطة من بطاقة حارس التشغيل
  عبر `UPTIME_STATUS_URL` (متغيّر خادم لا `NEXT_PUBLIC_`). بياناتها العامة تعيد `url: null`،
  فعنوان التطبيق لا يُكشف منها.
- المفتاح في `.env.local` وحده. **لا يدخل بيئة Vercel** — التطبيق لا يقرأه ولا يحتاجه.

**القناة تعمل — والمُستقبِل لم يُحدَّد بعد (2026-08-15).** مراقبٌ أُنشئ فاشلًا عمدًا —
`successHttpResponseCodes: ["5xx"]` على ردٍّ ٢٠٠ — سقط 06:16:45Z **ووصلت رسالة**، أعادها المستخدم
نصًّا. لكن التجربتين تتناقضان: المراقب `803742449` كان معلّقًا ببريد المشغّل **وحده** فلم تصل عنه
رسالة، والناجح `803743631` كان يحمل البريدين معًا. وسطر `Hello jhoodhamza26` في المتن هو **اسم
الحساب** ويظهر في كل رسائل المزوّد أيًّا كان المُستقبِل، فلا يصلح دليلًا. البريدان كلاهما `Active`
في v3، فالتفعيل ليس السبب. المراقب `803743726` يعيد التجربة ببريد المشغّل وحده؛ وحتى تهبط رسالته
يبقى **البريدان معًا** معلَّقَين بالمراقبَين الحقيقيَّين — فإنذارٌ صامت أسوأ من رسالةٍ غير مرغوبة.

وثلاثة أشياء أثبتتها الرسالة أيًّا كان مُستقبِلها: سطر
`Root cause: HTTP 200 - OK` يؤكّد آليّة القلب المتعمَّد؛ **الاسم العربي يُصيَّر في البريد صحيحًا**
وهو الجزء الوحيد الذي نتحكّم فيه لأن متن الرسالة إنجليزيّ ثابت في الخطة المجانية — فيُسمّى كل
مراقب جملةً عربية مفهومة لا رمزًا؛ والفحص يأتي من **Ashburn, USA — 178.156.185.231**، فأي
قائمة سماح بعناوين مستقبلًا يجب أن تشمله وإلا صار المراقب إنذارًا كاذبًا دائمًا.

⚠️ **وفجوة كشفها التحقّق نفسه:** المراقبان الحقيقيان كانا مربوطَين بجهة اتصال م. حمزة **وحدها**
(`8723162`) — أي أنّ إشعار العطل يذهب إلى من لا يملك إصلاحه، ولا يصل إلى من يملكه. والأسوأ أنّ
رسالة «موقعك متوقّف» غير المطلوبة هي بعينها ما منعه المالك ما دام النظام لم يُقبل بعد. حوّلتُهما
أولًا إلى `8723263` وحدها، **وكان ذلك خطأً** لأنّ ذلك البريد لم يكن مُثبَتًا بعد؛ فأُعيدا إلى
البريدَين معًا حتى تنتهي تجربة `803743726`. وفصلُ جهة اتصال حمزة **لا يُسكِت صندوقه**: الحساب
نفسه باسم بريده، فرسائل الحساب (ترحيب، خطة، ملخّصات) تصله بضبط الحساب لا بجهات الإنذار.

**الدرس — خطآن لا واحد:** المراقبان الحقيقيان كانا موصولَين بقائمةٍ لم يتحقّق منها أحد؛ ثم جاءت
«تجربة الإثبات» حاملةً البريدَين معًا فلم تستطع التمييز بينهما أصلًا. يُغيَّر **متغيّر واحد في
كل تجربة**، ويُسمَّى **الصندوق بعينه** حين يُطلب من المستخدم أن يتفقّده — فـ«البريد الأساسي»
لفظ ملتبس حين يملك أحدُ العنوانين الحساب ويتلقّى الآخرُ الإنذار وحده.

### الانحدار الذي وجدَه الرصدُ في أول يوم — `1cc2080`

`app_errors` سجّل **JA5L-VW2M** و**Z642-ZZ4P**: كروم على ويندوز، 2026-08-14 الساعة 22:56:49
و22:57:02 ت.ع — ثلاث عشرة ثانية بينهما، نمط «ما اشتغل، أجرّب تاني». ولم تصل عنه شكوى.

⚠️ **تصحيح إسناد:** كتبتُ أولًا أن م. حمزة هو من اصطدم به. **ليس صحيحًا** — كان المستخدم
على الجهاز يجرّب، وصحّح لي ذلك. الصفّ يحمل اسم «م. حمزة أبو تركي» لأنه اسم **الحساب** الذي
يدخله زرّ المالك. ما دام منتقي الأدوار قائمًا فإن `employee_id` يدلّ على حساب لا على شخص،
ولا يجوز استنتاج من كان أمام الشاشة منه. العطل حقيقي وكان سيصيب حمزة بعينه؛ الخطأ كان في
ادّعاء أنه أصابه فعلًا.

السبب: كتابة اسم الموقع المجرّد تُنتج `/login?next=%2F`، فيُعيد الدخول السريع التوجيه إلى `/`
وهي صفحة كلّ جسدها `redirect("/dashboard")` — وإعادةُ توجيهٍ إلى إعادة توجيه من داخل إجراء
خادم يردّها موجّه العميل «An unexpected response was received from the server.». فيرى المالك
حدّ الخطأ بدل صفحة المقارنة المبنيّة للردّ على حكمه.

بقي خفيًّا لأن **كل اختبار سابق يفتح `/login` مباشرةً**. الإصلاح في `safeNextPath`: الجذر جسر
إعادة توجيه لا وجهة، فيُسقَط — ويتوقّف الحارس عن إلحاق `next=/` أصلًا. اختبار الانحدار يبدأ
من `/` عمدًا ويثبّت الآليّة والهبوط معًا.

**حدّ الادعاء، مُقاسًا بعد الإصلاح لا مفترَضًا:** ليس «أي وجهة تعيد التوجيه» تنكسر. صفحة
تُصيَّر ثم تعيد التوجيه سليمة — `next=/audit/errors` لفنّي يهبط نظيفًا على `/dashboard`
(جُرّب مع `/employees` و`/finance` أيضًا). الذي انكسر هو **الجذع** وحده: صفحة بلا أي عمل
جسدها كلّه `redirect`. فهذه حالة واحدة لا صنف، ولا داعي لمطاردة صنف لا وجود له.

**مُقاس بعد النشر** على ثلاثة سياقات (كروم جوّال 390px، متصفّح واتساب المدمج، سطح مكتب):
الاسم المجرّد ← `/login` بلا `next` ← نقرة ← `/start` «ابدأ من هنا». صفر انهيار، صفر فيض أفقي.
البوّابات: tsc 0 · eslint 0 · vitest 304 · next build · E2E 24/25 على الإنتاج.

### المشية الكاملة بعرض هاتف — ثلاثة عيوب لا يكشفها بناءٌ ولا نوع (2026-08-15)

مشيتُ المسار الذي يمشيه إنسان لا اختبار: الاسم المجرّد ← `/start` ← تقرير ← شهادة ← مسح الرمز
← صفحة التحقّق العامة، بعرض ٣٩٠px. الأسلوب نفسه الذي وجد انهيار الدخول. الحصيلة:

**١. بوّابة التحقّق العامة كانت تطبع هاتفًا ليس هاتف المختبر.** ذيل `/verify` يحمل
`+966 55 929 9897` مكتوبًا في الشيفرة، ورقم المختبر في `company_settings` هو
`00966 0511451505`. وهذه **الصفحة الوحيدة التي يفتحها طرفٌ خارجي** — عميل أو مقاول أو بلدية
يتأكّد من شهادة — فكان الدليل يرسله إلى رقم لا يصل. ونفس الثابت الخاطئ كان فرع `??` في أربعة
مستندات مطبوعة منها الفاتورة الضريبية. صار المصدر واحدًا (`src/lib/company/letterhead.ts`)،
و**الحقل الغائب يُحذف ولا يُخمَّن**: رقم واثقٌ خاطئ أسوأ من لا رقم على صفحة غرضها إثبات
الأصالة. و`company_settings` محجوب بـRLS عن المجهول، فالقراءة صفٌّ ثابت واحد عبر عميل الخدمة
— نفس نمط `/api/health`، وحقوله ترويسةٌ تُطبع على كل شهادة تُسلَّم باليد لا سرّ. و`/verify`
ساكنة فحملت `revalidate = 3600`، وإلا خُبِز الرقم وقت البناء فعاد العيب نفسه أبطأ.

**٢. الدرج الجانبي المغلق كان يبتلع أول ضغطة Tab في كل صفحة.** يُركن خارج الشاشة
بـ`translate-x-full` وحده، فيبقى في شجرة الوصول وترتيب التبويب: ١٧ رابطًا، أول Tab يهبط على
رابط لا يُرى، وقارئ الشاشة يقرأ القائمة كلّها قبل المحتوى. و`body { overflow-x: hidden }`
كان يقصّ **العرَض البصريّ وحده** فبدا الأمر مُصلحًا — والقصّ ليس إزالة. العلاج
`visibility: hidden`: يُخرجه من الشجرة والتبويب معًا، وينتقل تقطّعيًّا في نهاية الحركة
فيبقى الانزلاق. وصار درجًا كاملًا: Escape يُغلق، والتركيز يدخل عند الفتح ويعود إلى الزرّ عند
الإغلاق، و`aria-expanded`/`aria-controls` على الزرّ.

**٣. صياغة تطلب ما نُفِّذ للتوّ.** البحث برقم متسلسل كان يردّ «أدخل رقم الشهادة الكامل كما هو
مدوّن على المستند» — وهو بعينه ما أُدخل. التفاصيل خلف الرمز المطبوع لا خلف رقم أطول، لأن
المتسلسل قابل للتخمين والرمز ليس كذلك. الصياغة تقول ذلك الآن.

**ما ثبت سليمًا بالقياس** (لا بالافتراض): الرقم المتسلسل الحقيقي يردّ «شهادة معتمدة وأصلية»
بعرضٍ مختصر — لا يتّهم مستندًا صحيحًا بالتزوير؛ والرمز يشفّر `verify_token` لا المتسلسل؛
ولقطة الشركة في الشهادة الوحيدة **السارية** تحمل الرقم الصحيح (الخطأ محصور في ملغاة/مستبدلة،
وتبقى كما هي)؛ و`scrollWidth = 390` على كل محطة؛ صفر انهيار وصفر ردّ ≥٤٠٠ في المسار كلّه.
والمسح المجهول لرمز الشهادة السارية يُظهر **٩٢٫٩٪ «غير مطابق»** — الرقم المصحَّح لا رقم الإكسل.

البوّابات: tsc 0 · eslint 0 · vitest **308** · next build · منشور ومُتحقَّق منه على الإنتاج
(`4e441ea`).

### مشية الفنيّ — الوصول على الهاتف (2026-08-15)

المسار الذي يقضي فيه الفنيّ يومه كلّه: هاتف في الموقع، يد واحدة. قِيس على ٣٩٠px.

**١. ثلاثة أهداف لمس دون ٢٤×٢٤** (حدّ الإخفاق في WCAG 2.5.8؛ و٤٤ إرشاد AAA لا إخفاق):
زرّ تعديل تاريخ التنفيذ ٢٢×٢٢ — وغياب التاريخ يمنع إصدار الشهادة، فتفويت الضغطة يوقف
الشغل؛ ورابط «رجوع» في `PageHeader` بارتفاع ١٦px بلا أي حشوة رأسية، وهو مشترك في كل صفحات
التفصيل؛ ورمز الجسّة انهار عرضه إلى ٢٠px لأنه التفّ في عمود ضيّق — و`whitespace-nowrap`
تُصلح الهدف والقراءة معًا.

**٢. ٤٧ منتقيًا من ٥٨ بلا اسم مقروء** (WCAG 4.1.2) — رقم البند القديم في القائمة، مقيسًا
لا مقدَّرًا. أربعون منها تسميتها المرئية ملاصقة فأُخذ الاسم من **الكلمات نفسها التي يراها
المستخدم** لا من مفردات موازية تنحرف؛ والسبعة الباقية كُتبت يدويًّا بعد قراءة كلٍّ في مكانه.
وأثرٌ جانبي كاشف: `e2e/borehole-spt.spec.ts` كان يطلب أصلًا
`getByRole("combobox", { name: "المشروع" })` — مُحدِّد لم يكن ليطابق شيئًا، ولم ينتبه أحد
لأن الاختبار متخطّى بلا مرجع قابل للكتابة.

**٣. روابط نصّية قائمة بذاتها بارتفاع ١٩–٢٠px** على لوحة التحكم و`/start` و`/audit/errors`.
استثناء «داخل جملة» لا ينطبق: كلٌّ منها وحده في سطره فلا نصّ غيره يحدّ ارتفاعه.

**إنذار كاذب مني، مصحَّح:** جداول القوائم التي تتجاوز الشاشة **داخل حاوية `overflow-x: auto`**
فعلًا — لا عيب فيها. ورقائق التصفية ٣٢px تتجاوز حدّ الـ٢٤.

**معلومٌ وغير مُطارَد:** `/tests/[id]` يُبلغ عن ٦px نطاقَ تمرير أفقي. لا عنصر محتوى يتجاوز
الشاشة هناك — كل ما رُصد سلفٌ عرضه ٣٩٠px أزاح مستطيلَه أصلُ التمرير في RTL. لا شيء يُقتطع
ولا يتعذّر بلوغه، فيُسجَّل ولا يُدّعى إصلاحه.

الأداة صارت دائمة: `node scripts/a11y-sweep.mjs` — ١٥ مسارًا، تصمت إن نظُفت وتردّ 1 إن لم
تنظُف. **الحالة الآن: نظيفة في الخمسة عشر جميعًا** بعد النشر، وصفر انهيار.

البوّابات: tsc 0 · eslint 0 · vitest 308 · بناء · E2E 24/25 على الإنتاج.

### تصحيح: الكنسة «النظيفة» لم تكن تمرّ على ٩٦٪ ممّا أُصلح (2026-08-16)

الادعاء المكتوب أعلاه — «الحالة الآن: نظيفة في الخمسة عشر جميعًا» — **صحيحٌ حرفيًّا
ومُضلِّلٌ عمليًّا**، وأنا كتبته. من ٤٧ منتقيًا سُمّيت في `a9ad1c4`، **اثنان فقط** يظهران
على صفحة قائمة (مرشِّحا `/finance`). أربعون منها داخل حاسبات `/tests/{id}` — ولا يُعرَض في
الصفحة الواحدة إلا حاسبة نوع الفحص وحده — والباقي خلف حوارات لا تُفتح إلا بضغطة. فالكنسة
مشت خمسة عشر مسارًا لم يكن فيها ما تفحصه. **الصمت لا يعني التغطية.**

فأُعيدت كتابة `scripts/a11y-sweep.mjs` لتمشي ثلاث طبقات: القوائم، ثم **صفحة تفصيل حيّة**
معرّفها ملتقَط من القائمة نفسها (ومن `/tests` واحدة **لكل نوع فحص**، فتُغطّى الحاسبات
الثماني)، ثم **الحوار الرئيسي** في كل محطة. وصارت تطبع تغطيتها لا صمتها: «٤٨ محطة · ٩
حوارات · ٦٥٠ عنصرًا». أوّل تشغيل: **٩٨ مخالفة** كانت كلّها مخفيّة خلف تلك الخمسة عشر.

**١. ستة عشر زرّ حذف/تعديل صفٍّ بمقاس ١٦×١٦** — في الحاسبات الثماني وطبقات الجسّة ومحرّر
التقرير. أيقونة `h-4 w-4` داخل `<button>` بلا حشوة. وهذه أسوأ من رقمها: أزرارٌ متجاورة في
جدولٍ يملؤه فنّيٌّ بإبهامه في الموقع، وكلٌّ منها **يحذف صفّ قياس**. صارت `h-7 w-7` (٢٨px)
بلا نموّ في ارتفاع الصفّ — الأيقونة كما هي والهدف وحده كبر.

**٢. روابط بارتفاع ١٤–٢٠px:** «رجوع للاختبار» و«رجوع للجسّة» و«كل الشهادات»، و٣٢ رابط سجلّ
في `/audit`، و«المجموعة» في `/audit/errors`، وروابط العميل والمشروع والجسّة والطلب في
`/samples/{id}` و`/requests/{id}`. العلاج `-my-1.5 py-1.5`: الحشوة ترفع الهدف والهامش
السالب يمنع أي إزاحة.

**٣. رابطان بلا اسم مقروء** — سهم الرجوع في الفاتورة وفي تقارير المالية: `<Link>` فيه
أيقونة وحدها، يعلنه قارئ الشاشة «link» فحسب.

**٤. واستثناء «داخل جملة» صار يُقاس لا يُدَّعى.** رابط «صفحة العينات» في `/samples/labels`
داخل فقرة نصّية فعلًا — سطره يحدّه النصّ حوله، فهو معفًى بنصّ المعيار. الكنسة تتحقّق من ذلك
بأبِ العنصر: نصٌّ آخر في الأب ⇒ إعفاء؛ وأبٌ `flex`/`grid` صفُّ عناصر لا جملة ⇒ لا إعفاء.

**عطلٌ وُجد بالمصادفة أثناء ذلك:** رابط «المشروع» في صفحة الطلب كان يذهب إلى **صفحة
العميل** (`/clients/…` بدل `/projects/…`) — صفحة المشروع موجودة منذ حين. صُحِّح.

### 504 على الإنتاج: الحارس الوسيط كان بلا مهلة (2026-08-16)

الكنسة سجّلت انهيارًا واحدًا: `504`. وسجلّ Vercel حدّده — مجموعة خطأ واحدة، مرّتان في
`22:51:12Z`: «توقفت الدالة لأنها لم تُرجع استجابة خلال ٢٥ ثانية»، على `/middleware`.

السبب: `supabase.auth.getUser()` كان يُنادى **على كل طلب بلا مهلة**. فإذا تباطأ Supabase
علِق الطلب حتى تقتله المنصّة، والمستخدم يرى **صفحة بوّابة بيضاء** لا رسالة فيها ولا مخرج —
على أي مسار، حتى `/verify` العامّة التي لا تحتاج مستخدمًا أصلًا. هذا بالضبط نوع العطل الذي
يجعل النظام يُوصف بأنه «لا يُعتمد عليه»: لا يظهر في أي بناء ولا اختبار، ويصيب مستخدمًا
واحدًا في لحظة لا تتكرّر.

ثلاث قواعد الآن، ومنطقها في `src/lib/supabase/middleware-policy.ts` مفصولًا عن الشبكة
ليُختبَر (١١ اختبار وحدة):
1. **مسارٌ لا يحتاج مستخدمًا لا يدفع ثمن نداء مصادقة** — `/verify`, `/api/health`,
   `/api/cron`, `/preview`.
2. **زائرٌ بلا كعكة جلسة مجهولٌ يقينًا** فلا يُسأل عنه الخادم. كان كل زائر مجهول يدفع دورة
   شبكة كاملة ليُعاد توجيهه إلى `/login` — ثمنٌ على أبطأ لحظة في التجربة بلا مقابل.
3. **وما بقي يُنادى بمهلة ٤ ثوانٍ** تقطع الاتصال نفسه (`AbortSignal.timeout`) لا انتظاره.
   وإذا انقضت فالحالة **«لا نعلم» لا «مجهول»**: تُغلق على المسار المحميّ (تعذُّر التحقّق
   ليس إذنًا)، وتمرّ على `/login` وإلّا دارت إعادة التوجيه على نفسها. وخطأٌ **مع** وجود
   كعكة لا يُسمّى نفيًا للجلسة — تسميته كذلك تطرد موظفًا مسجَّلًا على أول تعثّر شبكة.
   ومخرج «لا نعلم» و«مجهول» **واحدٌ اليوم** عمدًا؛ الحالتان محفوظتان منفصلتين لأن الفرق
   حقيقي وقد نريد لاحقًا صفحةً تقول «خدمة الدخول متعثّرة» بدل شاشة دخول توحي بانتهاء
   الجلسة — وذلك يمسّ صفحة الدخول، ولا تُلمَس إلا بأمرك.

وأنّ المهلة تصل فعلًا إلى `auth.getUser()` **مُثبتٌ لا مُستنتَج**: `@supabase/ssr` ينشر
`options.global` فتنجو الدالة، و`supabase-js` يمرّر `settings.global.fetch` إلى
`_initSupabaseAuthClient`. وقراءة كود المكتبة تُثبت التوصيل لا الانقطاع، فالقطع نفسه عليه
اختبار: نداءٌ لا يردّ أبدًا، والتأكيد أن إشارته `aborted` بعد المهلة.

### الطريق المسدود: اختبارٌ معتمد ناقص الأثر لم يكن يُشهَّد أبدًا (2026-08-16)

بوابةُ إصدار الشهادة تطالب بشيئين: `performed_date` مسجَّل، وجهاز معاير سارٍ **يوم التنفيذ**
لكل متطلَّب. وكلاهما كان يُجمَّد عند `status = 'approved'`:

- `setTestPerformedDateAction` → «الاختبار معتمد ولا يمكن تعديل تاريخ تنفيذه»
- `setTestEquipmentAction`     → «الاختبار معتمد ولا يمكن تعديل أجهزته»

والإصدار لا يقع إلا **بعد** الاعتماد. ولا يوجد في المنتج مسار «سحب اعتماد» — بحثتُ عنه.

فحلقةٌ مغلقة: اختبارٌ اعتُمد بلا تاريخ أو بلا ربط أجهزة **لا يُشهَّد أبدًا**، والمنتج يشرح
بالضبط ما ينقص ثم يُجمِّد كل حقل طلبَه. ثلاثة من أربعة اختبارات معتمدة على الإنتاج في هذه
الحالة — وكنتُ سجّلتُها في الذاكرة على أنها **«واجبٌ على م. حمزة»**. لم تكن. المنتج كان
يمنعه من أدائه. وقراءة عائقٍ على أنه «لم يفعلها بعد» بلا التحقّق من **قدرته** عليها هي
الغلطة التي لا تتكرّر؛ وثمنها grep‑ان: هل يحرس مسارُ الكتابة على الحالة، وهل ثمّة مسار فتح.

**القاعدة الآن** (`src/lib/tests/traceability-edit.ts` — نقيّة ومختبَرة بسبعة اختبارات):
حدّ التجميد هو **الشهادة السارية** لا الاعتماد.

| الحال | من يصحّح |
|---|---|
| قبل الاعتماد | `tests.enter` — مسار الإدخال بلا تغيير |
| بعده وبلا شهادة سارية | `tests.review` + قيدٌ في سجلّ التدقيق (`traceability_correction`) |
| وشهادةٌ سارية | مجمَّد للجميع: ألغِ ← صحّح ← أعد الإصدار (وهو نفسه أثرٌ موثَّق) |

والنتائج (`raw_inputs`/`computed`/`passed`) تبقى مجمَّدة بالاعتماد كما هي. الفرق أن تاريخ
التنفيذ والأجهزة **بياناتُ كيف أُجري العمل** لا نتيجتَه. و«الشهادة السارية» تشمل شهادة
تقريرٍ يضمّ الاختبار (`subject_id` فيها معرّف التقرير، فتُنسى بسهولة) — `lib/tests/certified.ts`
موضعٌ واحد يستدعيه الإجراء ليمنع والصفحة لتعرض، فلا يفترقان. ويفشل **مغلقًا**.

**وزرّ الإصدار** كان ذهبيًّا وجاهزًا مهما كانت الحال، ثم ترتدّ الرسالة في «توست» يختفي —
وعدٌ بما سيُرفض. صار يعرض المانع **قبل** الضغط، محسوبًا بنفس دالّتَي البوابة اللتين
يستدعيهما الإجراء (`evaluateEquipmentGate` + `combineGateReasons`) لا بنسخة ثانية تفترق عنها.
والزرّ المعطَّل بلا سببٍ بجانبه ليس أفضل من الزرّ الكاذب — فالأسباب مكتوبةٌ تحته.

**هجرة 0025** تجعل قاعدة البيانات تقول ما يقوله التطبيق. الفجوة كانت قائمة **قبل** هذا
التغيير: RLS على `tests`/`test_equipment` مشروطة بـ`tests.enter` وحدها، وحارس 0007 يقفل
`raw_inputs`/`computed`/`passed` ولا يذكر `performed_date` — أي أن فنّيًّا كان يستطيع عبر
REST قلب حكم التتبّع بعد توقيع المراجع.

**أُثبت الحارسان على الإنتاج بمعاملتين تُرجعان — صفر تغيير في البيانات** (تحقّقتُ بعدهما):

| الفاعل | المحاولة | النتيجة |
|---|---|---|
| مدير (`tests.review`) عبر RLS كـ`authenticated` | تاريخ تنفيذ على معتمد | **مرّت** (صفّ واحد) |
| مدير | ربط جهاز على معتمد | **مرّت** |
| فنّي (`tests.enter` بلا `review`) | تاريخ تنفيذ على معتمد | **مُنعت** |
| فنّي | ربط جهاز على معتمد | **مُنعت** |
| أيّ فاعل | أيّ منهما على اختبارٍ مُشهَّد | **مُنعت** (سبب الشهادة) |
| أيّ فاعل | أيّ منهما على اختبارٍ غير معتمد | **مرّت** |

**ومشية حيّة على الإنتاج** بعد النشر: الاختبار المعتمد الناقص صار فيه قلمُ التاريخ و١٥
مربّع ربطٍ مفتوحة وزرُّ إصدارٍ **معطَّل** تحته أسبابه الثلاثة؛ والمُشهَّد بعكسه تمامًا —
لا قلم، و١٥ مربّعًا مقفلة، والسبب مكتوب مع المخرج.

**عيبٌ في فحصي أنا، لا في المنتج:** فحص E2E الجديد سقط أولًا لأنه قال «أول مربّع اختيار في
الصفحة». صفحة قرص التحميل فيها ١٨ مربّعًا: ٣ حقولٌ اختيارية في الحاسبة تُقفَل بالاعتماد
**بحقّ**، و١٥ في بطاقة الأجهزة كانت كلها مفتوحة. النطاق الآن على `data-testid="equipment-card"`.

**وأمرٌ لم أفعله عمدًا:** `JPR-CERT-2026-00011` هي الشهادة **السارية الوحيدة** على الإنتاج،
ولقطتها تحمل `performed_date: null` — صدرت 2026-08-13، أي **قبل يومٍ واحد** من نزول البوابة
(`9372f9c`). و‏ISO 17025 §7.8.2.1(g) يطلب هذا التاريخ. المسار الأمين: إلغاء ← تسجيل التاريخ
الحقيقي ← إعادة إصدار. لم أفعل: الإلغاء فعلٌ يخرج إلى الخارج وقرارُه للمالك، والتاريخ واقعةٌ
لا يعرفها إلا م. حمزة — ولا أختلقها.

**البوابات:** `tsc` صفر · `eslint` صفر · **٣٢٩ اختبار وحدة** (كانت ٣٢٢) · بناء ·
كنسة **٤٩ محطة · ٩ حوارات · ٦٤٤ عنصرًا · لا مخالفات** · **E2E ٢٥/٢٦** على الإنتاج ·
`/api/health` = `5098282` = رأس الفرع.

**تشديدات بعد المراجعة (نفس اليوم):** ثلاثة عيوب في إصلاحي أنا، لا في ما أصلحتُه.

1. **حدّ التجميد كان يقرأ تحت RLS.** كتبتُ في تعليق دالة SQL «غياب الرؤية ليس غيابًا
   للشهادة» وجعلتُها `security definer` — ثم نسيتُ المنطق نفسه في نظيرتها TS، فكانت تقرأ
   بعميل المستخدم. من لا يرى صفّ الشهادة يُقال له «لا شهادة» ⇒ الصفحة تفتح الحقل ⇒ حارس
   القاعدة يرفض برسالة Postgres إنجليزية: بوابةٌ تخالف نفسها، وهي ما بُنيت الوحدة المشتركة
   لمنعه. الطبقتان متفقتان **اليوم** لأن `certificates_select` و`report_tests_select`
   كلتاهما `is_active_employee()` — لكن دور `client` في P6 له عزلٌ صارم، فالعطل **مجدول**
   لا مُستبعَد. صارت تقرأ بعميل الخدمة: اتّفاقٌ بنيويّ لا موقوت.
2. **`before` في قيد التدقيق كان يكذب صامتًا** — قراءةٌ فاشلة تُقلب إلى `[]` فيشهد الصفّ
   (وغايته الوحيدة إثبات ما تغيّر بعد توقيع المراجع) بأن الحال السابقة «بلا أجهزة». صارت
   `null` = لم نستطع القراءة، ولا تُفشل التصحيح نفسه.
3. **`test_has_valid_certificate` كانت مكشوفة على الـAPI** — PostgREST يعرض كل دالة في
   `public`. سُحب التنفيذ. ⚠️ و`from anon, authenticated` وحدها **لم تكفِ**: بوستجرس يمنح
   EXECUTE لـ`PUBLIC` افتراضيًّا والدوران يرثانه — جرّبتُها فبقي النداء المباشر ناجحًا.
   `from public, anon, authenticated` هي الصحيحة، وأُثبتت: «permission denied» للنداء
   المباشر، والحارسان (definer) ما زالا يعملان.
4. **وفحص E2E كان يقف عند أول اختبار معتمد** — أي عند الفرع «القابل للتصحيح» وحده، فالفرع
   «المجمَّد بشهادة سارية» **لم يُنفَّذ في أي جولة** والمجموعة تبدو خضراء. نفس درس «الصمت
   ليس تغطية» في صورة أصغر. حُذف الـ`break`، فنُفِّذ الفرع أول مرّة وسقط فورًا لسببٍ
   صحيح: السبب يظهر مرّتين عمدًا (عند التاريخ وفي بطاقة الأجهزة) ⇒ `first()`.

**البوابات النهائية:** `tsc` صفر · `eslint` صفر · **٣٢٩ اختبار وحدة** · بناء ·
كنسة **٤٩ محطة · ٩ حوارات · ٦٥٥ عنصرًا · لا مخالفات** · **E2E ٢٥/٢٦** على الإنتاج ·
`/api/health` = `1c59d43`.

---

## 2026-08-16 — تعليمات المستخدم لم تعد تضيع · وتقريرا حمزة صارا وثيقتين مُشهَّدتين

### ١) «هل لازم كل رسالة ابعتلك انه انت المسؤول كاملا؟» — لا

سطحان فقط يُحقنان في كل جلسة **وبعد كل `compact`**: `CLAUDE.md` و`MEMORY.md`. أي مؤشِّر
إلى ملفٍ ثالث وعدٌ قد لا أفي به بعد الضغط. فالأوامر الدائمة تعيش **حرفيًّا** في
`CLAUDE.md §1`، والأرشيف مصدرٌ لا حاملٌ للحُكم.

و`CLAUDE.md` كان جزءًا من المشكلة لا الحلّ — وهو بند **M0-5** في الخطة الأم بحرفه
(«تُعاد بعد كل compact فتوجّه العمل خطأ»):
- «Planning/architecture (no app code yet)» بينما التطبيق منشور منذ شهرين.
- و`+966 55 929 9897` — الرقم الخاطئ الذي أزلتُه من صفحة التحقّق العامة، يُعاد تعليمي
  إياه كل جلسة من الملفّ الوحيد الذي أقرؤه دائمًا.

`scripts/extract-user-orders.mjs` (`npm run orders`) — ثلاثة مصادر لأن كلًّا منها ناقص:
`~/.claude/history.jsonl` (ما كتبه بيده) · سجلّات الجلسات (**وما قبل 2026-07-06 محذوف
فعلًا من القرص**) · الاقتباسات داخل ملخّصاتي (أحيانًا الأثر الوحيد الباقي لتعليمة).
الناتج **٧٤ رسالة + ٢٥٦ اقتباسًا**. الفلترة الساذجة على `role: user` تُعطي **٢٦** فقط
وتدفن الباقي في نتائج الأدوات والتذكيرات — واختبار جواب معروف («نعم لك كل الصلاحيات»،
«تجاهل zatca»، «باختيار ال role») هو ما كشف ذلك. `_orders/` **خارج git**: المستخدم
يَلصق مفاتيح API حقيقية، والتنقية الآلية احتياطٌ لا ضمان.

### ٢) الشهادة لا تعرف اسم عميلها (ISO 17025 §7.8.2.1(e))

`issue_certificate` تخزّن `client_id`/`project_id` **كعمودين**، بينما الوثيقة المطبوعة
وصفحة التحقّق تُصيَّران من `snapshot` وحده — ومسارَا **الاختبار والتقرير** لم يضعا
الاسمين فيه قطّ. فكل شهادة اختبار أو تقرير صدرت تطبع «العميل: —» لعميلٍ تعرف القاعدة
اسمه. مسار **الطلب** كان يملأهما، فبدا الحقل مغطّى عند النظر إلى موضعٍ واحد.
`partySnapshot()` واحدة الآن للمسارات الثلاثة، وتفشل بصوتٍ عالٍ إن وُجد المعرّف وتعذّرت
قراءة الاسم.

### ٣) تقريرا حمزة الحقيقيان — من بيانات فحصٍ إلى وثيقتين قابلتين للتحقّق

مصدر التاريخ **نقلٌ لا استنتاج**: كلا الـPDF يحمل `DATE TESTED 13/7/2026`.

| | قبل | بعد |
|---|---|---|
| الكثافة الحقلية (الكحيلي) | `performed_date: null` وشهادة **سارية** فوقه | `2026-07-13` · **JPR-CERT-2026-00012** |
| قرص التحميل (العمري) | `2026-07-15` = **يوم إدخالي أنا** · صفر أجهزة | `2026-07-13` · إطار تحميل · **JPR-CERT-2026-00013** |

`JPR-CERT-2026-00011` أُلغيت **عبر الواجهة** بسببٍ مكتوب، لا بـSQL — المشية هي الإثبات،
وSQL كانت ستتخطّى قيد `traceability_correction` الذي يكتبه الكود نفسه. والقيدان مسجَّلان
باسمي. الأجهزة المربوطة **فئة لا هوية** (`serial_no` فارغ في كل الصفوف)، ولا تدخل لقطة
الشهادة، فلا تُنسب هوية جهازٍ بلا دليل. والمخروط/الميزان/الفرن للمخروط الرملي وإطار
التحميل لقرص التحميل — لا حلقة تحميل: التقرير يقرأ **ضغط الجاك** من منحنى معايرته.

`K = P/S = 66318.14 kN/m³` على الشهادة = رقم كشف العمري حرفًا بحرف. و`RC = 92.9%` «غير
مطابق» على صفحة التحقّق العامة — لا 96.6% «مطابق» التي طبعها إكسل المختبر.

**تُركا عمدًا:** بروكتور ورطوبة معتمدان بلا تاريخ تنفيذ ولا مستند مصدر. لا PDF ⇒ لا
تاريخ. يُسجَّلان كبقايا تجهيز لبند «تنظيف بيانات العرض» (P9)، ولا يُختلق لهما أصل.

### ٤) ثلاثة عيوب كشفتها المشية نفسها

1. **قيدُ تدقيقٍ يشهد بتغييرٍ لم يقع.** `setTestPerformedDateAction` تستدعي
   `setTestEquipmentAction` بالمجموعة نفسها لتُعيد حلّ شهادة المعايرة على اليوم الجديد —
   فخلّف تصحيحُ التاريخ صفَّ «تصحيح أجهزة» بـ`before` مطابقة لـ`after`. ونقرُ «حفظ»
   مرتين يفعلها أيضًا. هذا في الدفتر الوحيد الذي يقرؤه المدقّق ليعرف ما مُسَّ بعد توقيع
   المراجع. ⇒ `instrumentSetChanged()` نقيّة ومختبَرة؛ و`null` (تعذُّر القراءة) تُقيَّد.
   **الصفّ الزائد بتاريخ 04:14:37 باقٍ على الإنتاج ولم يُحذف** — سجلٌّ يُنقَّح بأثر رجعي
   أسوأ من سجلٍّ فيه أثرٌ موثَّق، و`before === after` فيه تقول بنفسها إنه لا تغيير.
2. **حقل تاريخ التنفيذ كان يُفتح مملوءًا بتاريخ اليوم** — حقلٌ كل غايته أن يقول «ليس يوم
   الإدخال» يبدأ بيوم الإدخال، ونقرةُ «حفظ» بلا انتباه تختم الخطأ على كشفٍ ترويسته
   `DATE TESTED`. وتعليق الملف نفسه كان يقول «نقرة يقولها المستخدم لا افتراضٌ يُكتب عنه».
   يبدأ فارغًا الآن (وزرّ «اليوم» يبقى نقرةً واحدة).
3. **نقطتان متتاليتان** في بيان الإلغاء («…لهذا العمل..») — السبب نصُّ إنسانٍ ينتهي
   بنقطته. النقطة تسبق السبب الآن.

### ٥) ما لم يُتحقَّق منه — يُقال صراحةً

- **مسار شهادة التقرير لم يُمشَ من طرفه.** `partySnapshot()` نفسها هي التي جُرِّبت حيّة على
  مسار الاختبار، لكن `issueCertificateForReportAction` لم تُنفَّذ في هذه الجولة — **لا يوجد
  على الإنتاج أي تقرير معتمد** (ثلاثة مسوّدات فقط، اثنتان بلا عميل وواحدة بعميلٍ يُقرأ).
  ⇒ لا شيء كان يعمل فصار ممنوعًا. ومع ذلك: «تشترك في الدالة نفسها» هو بعينه الاستدلال الذي
  أخفى العطل الأصلي، فلا يُعدّ إثباتًا.
- **الصفّ الزائد في سجلّ التدقيق (04:14:37) باقٍ** على الإنتاج عمدًا.

**البوابات:** `tsc` صفر · `eslint` صفر · **٣٣٣ اختبار وحدة** · بناء ·
كنسة **٤٩ محطة · ٩ حوارات · ٦٥٢ عنصرًا · لا مخالفات** (المحطات والحوارات كما هي؛ فرق
العناصر الثلاثة من محرِّر التاريخ الذي صار يبدأ فارغًا) · `/api/health` = رأس `m0-safety`.

---

## 2026-08-17 — الـQR المطبوع كان يحمل الرقم المتسلسل لا الرمز المبهم (خمسة مواضع)

بعد تشهيد تقريرَي م. حمزة، فتحتُ **الكشف المطبوع نفسه** بجانب ملفّ PDF الأصلي لأقارن.
لم يكشف الفرقَ فحصٌ ولا تدقيق — كشفته المقارنة بالعين.

`verify_certificate` تُجيب بحمولتين: الرمز المبهم يفتح السجلّ كاملًا، والرقم المتسلسل
يردّ **الحمولة المختصرة** — «الرقم صحيح، وهذه حالة اعتماده» مع سطرٍ يطلب من القارئ أن
**يمسح رمز QR المطبوع على الوثيقة**. فإذا كان الـQR يحمل الرقم المتسلسل، انغلقت الحلقة
على العميل: يمسح فيُطلب منه أن يمسح. ومعها سطحُ تعدادٍ: ورقةٌ واحدة تُعلّم نظام الترقيم.

**خمسة مواضع — كل ما يخرج من المختبر فعلًا:** كشف الاختبار المطبوع (وثيقة حمزة نفسها)،
وصفحة التقرير، وتصدير DOCX، وتصدير HTML/PDF. وصفحة الشهادة وحدها كانت صحيحة — وهي
الموضع الذي راجعتُه وسجّلتُ في الذاكرة أن «الـQR يشفّر `verify_token` لا الرقم». **صحيح
عن موضعٍ واحد، ومكتوب كأنه عن النظام.**

`printedVerifyUrl()` تقبل الرمز المبهم وحده و**ترمي** عند تمرير رقم متسلسل أو مرجع عيّنة
أو نصٍّ أقصر من ٢٤ خانة؛ و`qrDataUrl()` تمرّ بها، فلا يبقى مسارٌ صامت. `verify_token`
عمود `NOT NULL` (٧ صفوف، ٤٠ خانة لكلٍّ). والباركود يبقى الرقم المتسلسل عمدًا: معرّف
أرشفة يُقرأ بماسحٍ مكتبي لا بوابة تحقّق.

**أُثبت بفكّ ترميز بكسلات الـQR نفسها** لا بنصّ الصفحة (فالصورة والنصّ يأتيان من نداءين):

| ما يُمسح | ما يراه العميل |
|---|---|
| الرمز `8753bcc5…` (اليوم) | «شهادة معتمدة وأصلية» · العميل · 13/07/2026 · K=66318.14 |
| `JPR-CERT-2026-00013` (قبل) | «الرقم صحيح» — الحمولة المختصرة، وطلبُ مسح الـQR |

وأثرٌ جانبي: رسالة الحمولة المختصرة «امسح رمز QR المطبوع» صارت **صادقة** بعد أن كانت
تحيل القارئ إلى ما فعله للتوّ.

**ملاحظة مفتوحة (مُدخَل من المالك، لا يُختلق):** وثيقة حمزة تحمل **ختم الشركة المستدير**
أسفل اليسار؛ كشفنا يحمل سطور التوقيع بلا ختم. الختم علامةٌ قانونية لا تُصطنع — تحتاج
صورة ختمه ليُرفَع في الإعدادات.

**البوابات:** `tsc` صفر · `eslint` صفر · **٣٣٧ اختبار وحدة** · بناء · `/api/health` = `34aac06`.

---

## 2026-08-18 — خانة ختم الشركة: جاهزة وفارغة عن عمد · وهاتفٌ قديم كان ينتظر أي قاعدة جديدة

**السياق:** المستخدم قال إن الختم يمكن طلبه من م. حمزة لاحقًا — عند موافقته على المشروع
وقبل بدء التشغيل الفعلي. فالبند ليس عائقًا: **تُبنى الخانة الآن، وتُطلب الصورة حين تُطلب.**

### ١) الموضع من الملفّ نفسه لا من الذاكرة

قِستُ ختم المالك في ملفّه: **118×104pt عند `x∈[22,140]`, `y∈[724,828]` من ارتفاع 842** —
أي **أسفل يسار الصفحة، ضمن شريط الترويسة، ومكرَّرًا على كل صفحة** من صفحات تقرير قرص
التحميل الثلاث. فموضعه **تذييلٌ جارٍ لا خانةُ توقيع**، وهو ما كنت سأخطئ فيه لو بنيتُه من
الذاكرة. وفي الشريط نفسه: الهاتف `00966 0511451505` والعنوان «الدمام - أمام الراجحي -
شارع أبوبكر - حي المنار» — مطابقان لما في `company_settings`.

**فرقٌ واحد متعمَّد عن قالبه:** قالبه ورقٌ مطبوع سلفًا، فالختم عليه قبل أن يُكتب فيه حرف.
أمّا هنا فالختم **لا يُطبع إلا على وثيقة تحمل اعتمادًا**. ختمٌ على مسوّدة تقول عن نفسها
«غير معتمد بعد» يُقرأ اعتمادًا — وهو اتجاه الخطأ الأسوأ.

### ٢) البناء

- **`0026`** — `company_settings.stamp_url` (data URI كالشعار: يظهر في صفحات الطباعة
  وتصدير DOCX بلا روابط موقّعة). وعلامةُ هويةٍ حيّة لا واقعةٌ مُثبتة، فلا تدخل snapshot
  الشهادة ولا `content_hash`؛ وإلا لبقيت الشهادتان المُصدَرتان قبل رفع الختم بلا ختم أبدًا.
- **`printedStamp()`** نقيّة + **`<CompanyStamp>`** بخاصّيتين **مطلوبتين بلا `?`** —
  ليعدّ المترجمُ الأسطحَ بدل الـgrep: سطحٌ جديد لن يمرّ صامتًا بلا ختم، لن يُترجَم أصلًا.
- **أربعة أسطح موصولة**، وشرط الاعتماد مكتوب في كلٍّ منها على حِدة:
  | السطح | الشرط |
  |---|---|
  | الشهادة | `status === 'valid'` — **لا مجرّد وجود شهادة**: الملغاة تُطبع بلا ختم بجوار لافتة إلغائها |
  | كشف الاختبار | `test.status === 'approved'` — نفس الخطّ الذي يرسمه الكشف بنفسه أعلاه |
  | التقرير | `report.status === 'approved'` |
  | تذييل DOCX الجاري | نفس الشرط — ونصُّ التذييل نفسه يذهب إلى `word/footer1.xml` |
- **سطحان بقرار مكتوب لا إغفال:** سجلّ الجسّة (وثيقة عمل ميدانية بلا اعتماد) والفاتورة
  الضريبية (سطح ZATCA، خارج النطاق؛ اعتمادها الرسمي ختم الهيئة). القرار في تعليقٍ عند كل
  موضع — لأن الإغفال الصامت يُقرأ لاحقًا نسيانًا.

### ٣) عيبان وجدتهما في الطريق

- **`company_settings.phone` كان له `default '+966 55 929 9897'`** في الهجرة `0006` —
  الهاتف القديم. صفّ الإنتاج مضبوط يدويًّا بالصحيح، لكن **أي قاعدة تُبنى من الهجرات
  (staging أو DR) كانت تبدأ بالرقم الخاطئ**. وهذا بعينه ما طبع رقمًا ليس رقم المختبر على
  بوّابة التحقّق العامة أسابيع. `0026` تُسقط القيمة الافتراضية (لا تُعدَّل الهجرة المطبَّقة).
  تحقّقتُ قبلها وبعدها: قيمة الإنتاج لم تتغيّر.
- **`audit_trigger()` كان سيبتلع الصور.** يكتب `to_jsonb(old)` و`to_jsonb(new)` كاملَين،
  و`company_settings` صار يحمل صورتَين حدّ كلٍّ ٣٠٠KB ⇒ **~١٫٢MB في صفّ التدقيق الواحد**
  عند كل حفظ للإعدادات، وتتراكم. `0027` تُدخل `audit_redact()`: أي حقل نصّي يبدأ بـ`data:`
  ويتجاوز ٥١٢ حرفًا يصير `data-uri:md5:…:Nch` — **التغيير يبقى مكتشَفًا ومقارَنًا** بلا
  الحمولة. اختبار جواب معروف على الإنتاج: الطويل يُبصَم، القصير يبقى، الفراغ يبقى فراغًا،
  وبقيّة الحقول لا تُمَسّ.

### ٤) الفحص الذي يميّز، ومشيةٌ بصرية بلا لمس الإنتاج

ما دام `stamp_url` فارغًا، **تبدو كل الأسطح متطابقة سواءٌ وُصِّلت أو لم تُوصَّل** — الصمت
ليس تغطية. فالفرع «ختمٌ مرفوع ⇒ يُطبع» مُغطّى بـ**فحص تصيير على الشهادة الحقيقية**
(`stamp-render.test.ts`) بالحالات الثلاث: سارية+ختم ⇒ يظهر · ملغاة ⇒ لا · بلا ختم ⇒ لا.
و**لم يُرفع ختم تجريبي على الإنتاج ولو دقائق**: الختم علامة قانونية، ونافذةٌ تطبع فيها
وثيقةٌ حقيقية ختمًا مصطنعًا ليست ثمنًا لفحص.

والمعاينة البصرية جرت **محليًّا** على وثيقة الشهادة مُصيَّرة بأنماط التطبيق نفسها مع ختم
تجريبي مكتوب عليه «PREVIEW / NOT REAL» — أكّدت الموضع (أسفل اليسار تحت التواقيع) والحجم
(رُفع إلى 112px ليقترب من نسبة ختم المالك). والترقيع المؤقّت أُزيل وتُحقِّق من زواله
بالبحث في الشجرة كلّها — الملفّ كان جديدًا فلم يكن `git checkout` ليعيده.

**تحقّقتُ عمليًّا** من أن `@turbodocx/html-to-docx` يضمّن صورةً داخل التذييل الجاري
(`word/footer1.xml` + `word/media/*`) قبل الاعتماد على ذلك المسار.

### ٥) ما لم يُتحقَّق منه — يُقال صراحةً

- **لم يُرَ الختم مطبوعًا على الإنتاج** ولن يُرى حتى تصل صورة الختم من م. حمزة. المسار
  مُغطّى بالتصيير محليًّا، لا بالتشغيل هناك.
- **مسارا التقرير وDOCX** مُصلحان في الشيفرة، ولا يوجد على الإنتاج **تقرير معتمد** لإثباتهما
  بالتشغيل (نفس القيد المسجَّل في مسار الـQR).
- **الدخول المحلّي بمنتقي الأدوار لا يعمل على `localhost`** (يعود إلى `/login` بلا طلب
  POST) بينما يعمل على الإنتاج. لم أطارده — لم يكن في طريق هذا العمل، ويُسجَّل هنا كخيط.

**البوابة:** tsc 0 · eslint 0 · **351 اختبارًا** (34 ملفًا، +14) · بناء ناجح · `9390d4e`.

### ٦) بوّابة الأسرار كانت حمراء منذ أيام — ولم ألحظها (2026-08-18)

`gh run list`: **كل** تشغيل CI منذ `900b609` فاشل. الفاشل دائمًا جزءٌ واحد: «مسح الأسرار».
وأنا في الجلسة السابقة أعلنتُ «البوابات خضراء» وأنا أقصد `gate:fast` وE2E — ولم أفتح CI أصلًا.

الإنذارات الثلاثة كلّها كاذبة، ومنها **واحد صنعتُه أنا** في الجلسة السابقة:

| الموضع | السبب | الإصلاح |
|---|---|---|
| `site-url.test.ts` | رمزٌ وهميّ ٤٠ خانة كتبتُه عشوائيَّ الشكل ⇒ عشوائية 3.61 | `"abcdef0123".repeat(4)` — نفس الطول والشكل بلا عشوائية. **إصلاح في المصدر لا كتمٌ للإنذار** |
| `field-import/template.ts` ×٢ | `key: "sand_density_g_cm3"` — أسماء حقول | استثناء عالميّ **ضيّق**: كل مقطع ≤١٢ حرفًا، فلا يمرّ `sb_publishable_<40>` ولا `ghp_<36>` |

وأخطأتُ في الاستثناء أوّل مرّة: gitleaks يطابق `regexes` على **السرّ الملتقَط** لا على السطر،
وشرطُ الأمان عندي (`key:` قبل القيمة) خارج السرّ. الدفعة الأولى أصلحت ١ من ٣ فقط —
**والإعداد الصامت لا يُثبِت أنّه عمل**؛ ما أثبته هو قراءة سجلّ CI بعده. `regexTarget = "line"`.

`071c608`: **CI أخضر بالكامل** لأول مرّة منذ أيام.

**والدرس أكبر من الإصلاح:** بوّابةٌ حمراء دائمًا ليست بوّابة — تُدرَّب العين على تجاهلها،
فيمرّ السرّ الحقيقي في اليوم الذي يقع فيه. ومن الآن: **يُقرأ CI مع كل دفعة**، لا `gate:fast`
وحده. وهو نفس نمط «الصمت ليس تغطية»، مقلوبًا: ضجيجٌ دائم ليس تغطية أيضًا.

### ٧) عائق مفتوح: النشر التلقائي لا يعمل — والإنتاج ما زال على `0585cf5`

أربع دفعات اليوم، و**Vercel لم يبدأ أي بناء**: آخر نشر `0585cf5` بتاريخ 2026-08-17T05:15Z.
لا نشرٌ معلَّق ولا فاشل في القائمة — لا شيء أصلًا. و`vercel.json` بريء (crons فقط)،
والفرع نفسه الذي كان يُنشر منه، والشيفرة كلها على GitHub (`git ls-remote` مؤكَّد).

**أثره الدقيق:** الهجرتان `0026`/`0027` **مُطبَّقتان على قاعدة الإنتاج فعلًا** (عمود
`stamp_url` موجود، والقيمة الافتراضية للهاتف مُسقَطة، ودالّة التدقيق مستبدَلة ومُختبَرة عبر
مسارها الحقيقي داخل معاملة أُلغيت). أمّا **واجهة** الختم فلا تظهر حتى يُنشَر. لا تعارض بين
الاثنين: العمود الجديد يُقرأ `null`، والدالّة الجديدة تُنقّي حمولةً لا تُغيّر سلوكًا.

ولا يُشغَّل E2E على الإنتاج الآن: فحصا الختم الجديدان سيسقطان على نسخةٍ لا تحملهما،
فتُقرأ حمرةٌ كاذبة. يُشغَّل بعد النشر.

**المحاولات:** لا Vercel CLI مثبّتًا ولا رمز API في البيئة؛ وأدوات MCP تقرأ ولا تُنشئ نشرًا
من فرع؛ ومنفذ تنقيح Chrome مغلق فتعذّر الوصول للوحة بحسابه. الخطوة اليدوية مطلوبة منه.

**تشخيص محسوم (2026-08-19):** المالك ضغط Redeploy فنجح — ونتج نشرٌ جديد `dpl_DB3sUqg…`
بـ`action: "redeploy"` و`githubCommitSha: 0585cf5`: أي **نسخة من الالتزام القديم نفسه**، لأن
Redeploy يعيد بناء نفس الـSHA لا أحدث الفرع. وهذا يفصل السببين فصلًا نظيفًا:

- **آلة البناء سليمة** (النشر تمّ ووصل READY)، والمشروع غير موقوف (`status: ready`، لا لافتة).
- **الزناد ميّت**: دفعتُ فرعًا تجريبيًّا `deploy-probe-0819` (حُذف بعدها) فلم يُنشئ Vercel
  نشرًا ولا معاينة. و`repos/.../hooks` فارغ. أي أن أحداث الدفع من GitHub لا تصل.

⇒ العلّة في **ربط تطبيق Vercel على GitHub** (المستودع خاصّ، وسحبُ الوصول عنه يُسكت
الأحداث بلا أي رسالة خطأ)، لا في Vercel نفسه ولا في الشيفرة.

**ما أستطيعه أنا بعد فكّه:** برمز Vercel API واحد في `.env.local` أُنشئ نشرًا من أي التزام
مباشرةً (`POST /v13/deployments` بـ`gitSource.ref`)، فلا أنتظر الوِب‑هوك بعد اليوم.

**السبب الجذري — رُئي بالعين وأُصلح (2026-08-19):** بعد فتح المتصفح، صفحة
`Settings → Git` كانت تقول حرفيًّا: **«This Project is not connected to a Git repository»**.
الربط بين المشروع والمستودع **سقط**، فلا حدث دفعٍ يصل أصلًا — وهذا يفسّر كل ما رُصد:
لا نشر ولا معاينة ولا فشل، **صمتٌ تامّ**، بينما Redeploy من اللوحة يعمل (لا يحتاج git).

الإصلاح: `Connect` على `Abdelrahman-Nashaat/juhood-pro`. وظهر فرقٌ ثانٍ بعده: تتبّع فرع
الإنتاج عاد إلى `main`، بينما **كل** نشر سابق كان من `m0-safety`. أُعيد إلى `m0-safety` —
إعادةٌ لما كان، لا قرار جديد: **دمج `m0-safety` في `main` يبقى قرار المالك.**

**درسٌ يخصّني:** لم أخبر المستخدم أن الوصول إلى متصفحه محجوب بمربّع تحقّق واحد في كروم
إلا بعد يومٍ من محاولات التشخيص الأعمى، وهو قال صراحةً «أخبرني إن احتجت شيئًا يدويًّا».
القاعدة من الآن: **أوّل لحظة يقف فيها شيء على إذنٍ لا أملكه — يُقال فورًا، لا بعد الاستنفاد.**

### ٨) التحقّق بعد النشر (2026-08-19)

- `/api/health` = **`6a6702e`** = رأس `m0-safety`. النشر جاء **من دفعةٍ عادية** لا من زرّ
  في اللوحة — أي أن الزناد نفسه عاد يعمل، وهو ما يهمّ.
- **E2E على الإنتاج: ٢٨ ناجحًا · ١ متخطٍّ** (كانت ٢٦/١). الزائدان هما حارسا الختم، و**لم
  يكونا قد شُغِّلا في أي مكان قبل هذه اللحظة** — قلتُها حين كانت غير مُشغَّلة، وتُقال الآن
  حين صارت خضراء.
- **مشية بصرية على الإنتاج** بمتصفّح المالك: `/settings` تعرض «ختم الشركة الرسمي» بحالته
  الفارغة الصريحة («لا يوجد ختم» + «لم يُرفع ختم بعد — تُطبع الوثائق بلا ختم»)، والهاتف
  في الترويسة `00966 0511451505`.

**ما يبقى غير مُتحقَّق منه:** فرعُ «ختمٌ مرفوع ⇒ يُطبع» على **الإنتاج** — لا يُتحقَّق منه
حتى تصل صورة ختم م. حمزة؛ وهو مُغطّى بفحص التصيير محليًّا. ومسارا التقرير وDOCX ما زالا بلا
تقرير معتمد على الإنتاج يُشهَّد لإثباتهما بالتشغيل.

### ٩) الجذع عاد إلى `main` (2026-08-19)

سؤال المالك: «ليه الـGitHub مش بينوّر أخضر؟» — والفحص أعطى جوابًا قاطعًا بالتاريخ:
الرسم أخضر حتى **16/07** ثم **فارغ ٢٥ يومًا متتاليًا (17/07 → 10/08)**، ثم يعود أخضر من
11/08 — **وذلك الأخضر ليس من مشروعنا** (مشاريعه الأخرى)، إذ لم يمسّ `main` شيء منذ 15/07.
وآخر التزام على `main` هو `afe435a` بتاريخ **15/07**. **GitHub لا يحتسب في الرسم إلا الفرع
الافتراضي** (أو ما يُدمج عبر PR)، وكل عملنا منذ ذلك اليوم على `m0-safety`.

⚠️ **تصحيح رقم لي:** قلتُ أوّلًا «٣٤ يومًا فارغة حتى اليوم» — قراءة من شبكة سنة كاملة
فلترتُها خطأً. الرقم الصحيح **٢٥ يومًا (17/07–10/08)**، والرسم ليس مطفأً الشهر كلّه.
والحكم على **مشروعنا** لا يتغيّر: مساهماته توقّفت عن الاحتساب يوم خرج العمل من `main`.

واستُبعد الاحتمالان الآخران بالفحص لا بالتخمين: بريد الالتزامات **مربوط** بحسابه
(`author.login = Abdelrahman-Nashaat`)، و«Include private contributions» **مفعّلة**
و«Make profile private» **مطفأة**.

**والأهمّ أن هذا لم يكن مسألة تجميل:** حين أُعيد ربط Vercel قبل ساعة عاد تلقائيًّا يتتبّع
`main`، أي أنه كاد ينشر شيفرة عمرها ٣٤ يومًا. **فرعٌ افتراضيّ متأخّر خطرٌ تشغيليّ لا رسمٌ
باهت** — وأي أداة تتصل بالمستودع لأول مرّة تفترض `main`.

المالك ردّ: «انت اعمل الصح… لا اتذكر اني قيدتك باي قرار دمج» — فسقط القيد الذي كنتُ
كتبتُه على نفسي في `CLAUDE.md`. `main` سلفٌ مباشر (`0` أمام · `88` خلف) ⇒ **fast-forward**:
`git push origin m0-safety:main`، ثم فرع الإنتاج في Vercel عاد إلى `main`، والعمل يستمرّ
على `main` مباشرةً. `m0-safety` يبقى أرشيفًا (لا يُحذف).

## 2026-08-19 (٢) — مسار التقرير أُثبت بالتشغيل · وعيبان كشفتهما المشية لا الفحوص

### ١٠) الحلقة أُغلقت: أول تقرير معتمد على الإنتاج، ومعه أربع مسارات لم تُشغَّل قبل اليوم

كان مكتوبًا هنا مرّتين متتاليتين: «لا يوجد على الإنتاج تقرير معتمد يُشهَّد لإثبات مسارَي
التقرير وDOCX بالتشغيل». وسبب البقاء أنني كنت أقيس ما هو مُغطّى لا ما هو **غير** مُغطّى.

فحص `verify-reports.mjs` (١٢ بندًا أخضر) يقرأ ويكتب عبر REST ويختبر RLS والاعتماد
والمناعة والحذف — **ولا يصيّر شيئًا**: لا وثيقة، لا تصدير، لا ختم، لا QR. أي أن ١٢ بندًا
أخضر كانت تقول شيئًا صحيحًا عن طبقةٍ أخرى.

فمشيتُ المسار على الإنتاج بيدي على مسوّدة موجودة (`JPR-RPT-2026-00016`، كشف قرص تحميل من
جلسة ١٥/٧) **بلا اختلاق أي واقعة قياس** — الفحص المرتبط بها كان معتمدًا سلفًا:

| المسار | الدليل |
|---|---|
| `approveReportAction` + `buildApprovalSnapshot` | نجح لأول مرّة على الإنتاج: `status=approved`، لقطة اعتماد مكتوبة، ولافتة «مسودة» اختفت |
| تصدير DOCX | ملفّ ٣٠KB سليم البنية: `word/header1.xml` + `word/footer1.xml` بخاصّيتَي `<bidi/>`+`<rtl/>` وحقل ترقيم الصفحات، وصورتان في `word/media/` |
| `issueCertificateForReportAction` | `JPR-CERT-2026-00014` بـ`subject_type = report` — **أول شهادة تقرير على الإنتاج**؛ بصمة ٦٤ خانة ورمز تحقّق ٤٠ خانة |
| لقطة الشهادة تقرأ الإعدادات وقت الإصدار | `snapshot.company.phone = 00966 0511451505` — الرقم **الصحيح** مُجمَّدًا، وهو إصلاح P0-1 مُثبتًا على مسار التقرير |
| DOCX بعد الشهادة | التذييل صار يحمل `…/verify/<الرمز المبهم ٤٠ خانة>` لا الرقم المتسلسل — إصلاح التعداد مُثبتًا على مسار التصدير · والملفّ ٤٠KB بستّ صور |
| صفحة التحقّق العامة | `HTTP 200` والشهادة «معتمدة» بالرمز |

**وهذه بيانات عرض**: تُمسح قبل التشغيل الفعلي (بند P9 «تنظيف بيانات العرض») — تُقيَّد هنا
كي لا تُنسى: تقرير `JPR-RPT-2026-00016` وشهادته `JPR-CERT-2026-00014`.

> ⚠️ **تصحيح — 2026-08-21. هذان السجلّان ليسا بيانات عرض، ولا يُحذفان.** أذن المستخدم
> بحذفهما إن كانا يعوقان، وأمر «افعل الأفضل»؛ فقُرئت القاعدة قبل استعمال الإذن:
> `report_tests` تربط `JPR-RPT-2026-00016` بالفحص `9490b4aa-…` — وهو **حالة العرض
> الثانية في `SHOWCASE_CASES`**: كشف قرص التحميل من **ورقة م. حمزة الحقيقية** مُعادًا
> حسابه. أي أنّ حذفهما يمحو أقوى ما يملكه المشروع ردًّا على «الاختبارات مش كويسة»،
> ويترك صفحة «ابدأ من هنا» عنوانًا يليه «غير متاح»، ويمحو **الشهادة الوحيدة على
> الإنتاج موضوعها تقرير** (`subject_type = report`, `status = valid`).
>
> ما بقي من بند P9 حقًّا: مسوّدتان بلا قيمة (`JPR-RPT-2026-00012` و`JPR-RPT-2026-00014`،
> إحداهما عنوانها «تقرير جديد») وشهاداتٌ ملغاة تبقى كما هي بحكم ISO 17025.
> والوسم لا الحذف هو العلاج الصحيح، ومساره الرسمي بند P8.

### ١١) المشية على ٣٩٠px كشفت ما لم يره ٣٦٤ اختبارًا ولا ٢٨ فحصًا

**(أ) المهندس لا يستطيع اعتماد تقرير من هاتفه.** صفّ أزرار التقرير `flex` بلا التفاف =
**٦٢٠px داخل ٣٨٠px**، فوقعت «اعتماد» (x = −83) و«رفض» (x = −182) و«طباعة» خارج الشاشة.
و`body { overflow-x: hidden }` — حارسٌ أضفتُه في R2 ضدّ الفيض — يحوّل القصّ إلى **حجبٍ
تامّ**: لا شريط تمرير يدلّ على وجود شيء هناك، ولا رسالة. أُصلح في أربعة مواضع، ثلاثةٌ
منها مشتركة فأصلحت صفحاتٍ لم أمشِ عليها: `PageHeader` (كان يقصّ «تعديل» في صفحة الطلب) ·
`TabsList` (آخر تبويب في صفحة العميل كان مفقودًا) · صفّ أزرار التقرير · سجلّ الجسّة.
وبعد النشر: المستند نفسه بقي يدفع الصفحة ٦٤px لأن كشوف المختبر جداول ذات عرض أدنى ⇒
تُمرَّر داخل إطارها لا تُقلَّص (الكشف يطابق ورقة المالك).

**(ب) رقم المختبر يُطبع مقلوبًا.** `00966 0511451505` يظهر «0511451505 00966» على الشهادة
والتقرير والفاتورة و**صفحة التحقّق العامة**. مقطعا أرقام تفصلهما مسافة محايدة داخل فقرة
عربية يعيد bidi ترتيبهما، والأرقام ليست حروفًا قويّة فـ`dir="auto"` لا ينقذ. البيانات
سليمة والعرض هو الخاطئ — **ومن يقرأ الرقم ويطلبه لا يصل إلى المختبر**. وهو نفس صنف العيب
الذي وقع سابقًا برقمٍ قديم على صفحة التحقّق: صحيحٌ نصًّا، خاطئٌ واقعًا. ⇒ `ContactLine` +
`<bdi dir="ltr">` في مصدر واحد؛ و`letterheadLine` تقاعدت لصالحه.

**⚠️ ومنهجية القياس نفسها كانت معطوبة:** `documentElement.scrollWidth` **يكذب** ما دام
`body{overflow-x:hidden}` — يبدو مساويًا للعرض بينما المحتوى خارج الشاشة. والمسح القديم
«١٩/١٩ نظيفة» كان يقيس هذا بعينه. القياس الصحيح: مستطيل كل عنصر مقابل الشاشة، **مع
استثناء `position:fixed`** (الشريط الجانبي المنزلق يبدو فائضًا دائمًا وليس كذلك) **وكل
عنصرٍ داخل حاويةٍ تُمرِّر فعلًا**. بهذا صار ١٤/١٤ نظيفة.

### ١٢) فحص ختم التقرير كان مطابقةً نصّية — أي لا شيء

`stamp-render.test.ts` يقود **الشهادة** وحدها. أمّا التقرير وتصدير DOCX فسقطا وقتها لأن
سلسلة استيرادهما تمرّ بـ`server-only`، فاكتفيتُ بمطابقة نصّية على التذييل — **وهي تمرّ
سواءٌ وُصِّل السلك أم لا**، وهو بعينه العطب الذي كُتب فحص الشهادة لمنعه. و٣٥١ اختبارًا
و٢٨ فحصًا كانت خضراء بينما هذان السطران بلا أي تغطية ولا أي تشغيل.

`vitest.config.ts` يستبدل `server-only` ببديلٍ فارغ — حارسُ مُجمِّع Next لا vitest، فالإنتاج
لم يُمَسّ — فصار `ReportDocument` و`reportToHtml` مقودَين حقيقةً. **وتحقّقتُ بقطع السلك في
الاتجاهين:** إجبار `endorsed=false` أسقط فحصَين، وإجبار `endorsed=true` أسقط ثلاثة. ثم
بحثٌ في الشجرة كلّها عن علامة الترقيع للتأكّد من زواله.

والحارس الجديد في E2E يقيس معه أن **الضغط الأفقي قائم فعلًا** (مجموع عروض الأزرار يتجاوز
الشاشة، والشريط يلتفّ في أكثر من سطر) — لأن قياس موضعِ زرٍّ وحده يبقى أخضر لو صار الشريط
أقصر لأي سبب، فيحرس لا شيء.

### ١٣) التحقّق المحلّي غير موثوق — ثلاثة أسباب مقيسة، وواحد لم يُحلّ

- **خادمان قديمان من ١٤/٨ كانا يستجيبان** على المنفذين 3100 و3111 (خمسة أيام)، فكل «فحص
  محلّي» اليوم أصاب شيفرة عمرها خمسة أيام. **منفذٌ يستجيب ليس دليلًا على أنّ خادمك أنت هو
  المستجيب.** قُتلا.
- **Next 16 يحجب موارد التطوير عن `127.0.0.1`** (`allowedDevOrigins`) — يُستخدم `localhost`.
- **خادم التطوير يفشل ٥٠٠ على صفحة التقرير** («Jest worker … child process exceptions»)،
  وأثبتُ بـ`git stash` أنه سابقٌ لتغييراتي. أي أن أكثر سطحٍ يحتاج تحقّقًا لا يُفتح محليًّا.
- **لم يُحلّ:** `/preview?k=<المفتاح من .env.local>` لا يمنح الكعكة على بناءٍ يعمل محليًّا،
  فلا يظهر منتقي الأدوار في المتصفّح. وما **استُبعد** بالقياس: الاعتماديات الخمسة في
  `.env.local` كلّها تُصادَق (HTTP 200 على `token?grant_type=password`)، ولا ملفّ بيئة آخر،
  ولا تكرار للمفتاح، ولا حرفٌ يحتاج ترميزًا في العنوان.
  ⇒ **الأثر التشغيلي**: E2E لا يعمل إلا على **الإنتاج**، أي أن فحوص القبول تكتب في قاعدة
  الإنتاج. وهذه أقوى حجّة حتى الآن لبند `M0-2` (بيئة staging).

**وحُذفت من الـscratchpad نسختان بقيمتَي سرّ صريحتَين** (`v_DEMO_LOGINS.txt` و
`v_PREVIEW_ACCESS_KEY.txt`، من جلسة ١١/٨) — مخالفة لقاعدتي «لا تُطبع قيمة سرّ في ملف».

**الالتزامات:** `41bd839` (الوصول من الهاتف + العزل الاتجاهي + سدّ ثغرة التغطية) ·
`7ad1986` (تمرير وثيقة A4 + حارس E2E ذو المعنى).

### ١٤) الطباعة تُثبَت بالورق لا بأسماء الأصناف

أضفتُ حاويةَ تمرير حول ثلاث وثائق **غرضها كلّه أن تصير ورقًا**، وتحقّقتُ منها على الشاشة
وحدها؛ و`print:overflow-visible` كان مؤكَّدًا **باسم الصنف** لا بتصيير. ولو خسر التسلسل
لخرجت كل وثيقة يسلّمها حمزة مقصوصةً عند عرض الحاوية بدل ٨٢٠px — انحدارٌ في الوسيط الأساسي
للمنتج، أدخلتُه أنا (لم تكن هناك حاوية تمرير قبله).

فقيسَ بالورق نفسه (`Page.printToPDF` بمقاس A4، مع مقارنة A/B: مرّة كما هي ومرّة بإلغاء
الحاوية من التخطيط):

| الوثيقة | النتيجة |
|---|---|
| تقرير قرص التحميل | ٣ صفحات A4، نطاق النصّ x∈[28,538] داخل عرض ٥٩٦pt — **متطابق بالبايت** مع وإلغاء الحاوية |
| كشف الاختبار | ٤ صفحات — **متطابق بالبكسل** (بصمة تصيير واحدة) |
| سجلّ الجسّة | صفحة واحدة، نفس الأعمدة ونفس نطاق النصّ x∈[34,561]؛ الفرق الوحيد إزاحة ٢٤px رأسية **سبّبها أسلوب قياسي** (`display:contents` يُسقط `mt-6`) لا التغيير |

و`getComputedStyle` تحت `Emulation.setEmulatedMedia(print)`: `overflow-x = visible` في
الوسيطين العريض والضيّق ⇒ التسلسل يعمل.

**وأُغلق مسار Excel أيضًا** (كان في نفس خانة «لم يُشغَّل على الإنتاج»): ملفّ سليم بورقتَي
عمل، يحمل العنوان والرقم و`ASTM D1196` والقيمة المعتمدة `66318.14 kN/m³`.

**وتحقُّق `34e65cb` بعد نشره** (كان قد شُحن بلا قياس): على ٣٩٠px رمز العميل `(JPR-C-00002)`
في **سطر واحد** وداخل الشاشة، ولا فيض في الشهادة ولا في مطبوعة الفاتورة ولا في قائمة
الشهادات. و`whitespace-nowrap` من عائلة العيوب التي أزلتُها اليوم، فلا يُقبل بلا قياس.

## 2026-08-19 (٣) — بيئة اختبار حقيقية · وتصحيحُ ادّعاءٍ قلتُه في التقرير السابق

### ١٥) التصحيح أولًا: **E2E لم تكن تكتب في قاعدة الإنتاج**

قلتُ في تقرير الجولة السابقة إن «فحوص القبول تكتب في قاعدة الإنتاج». **هذا خطأ.** الحارس
`e2e/guard.ts` كان يعمل كما صُمِّم: `E2E_ALLOWED_SUPABASE_REFS` فارغة في كل بيئة، فتتخطّى
`describeWrites` الرحلةَ الكاتبة دائمًا. و«١ متخطّاة» في كل تقرير سابق كانت **هي** هذه الرحلة.

والحقيقة أقسى من ادّعائي الخاطئ وأنفع: **أعمقُ رحلة في المجموعة لم تُنفَّذ قطّ — في أي
بيئة.** رحلة «جسّة ← مقطع طبقي ← اختراق قياسي ← سجلّ مطبوع»، المكتوبة أصلًا لأنها كشفت
ثلاثة عيوب حقيقية يدويًّا، ظلّت تُقرأ «متخطّاة» شهرًا بينما لم يمرّ عليها سطرٌ واحد.

### ١٦) staging — مشروع منفصل، يُبنى بأمرين، وقد بُني فعلًا

- **المشروع كان موجودًا وخاملًا**: `bgopzmiauybpfnuzmkqc` في نفس المنظمة، مُنشأ 2026-06-23
  قبل مشروع الإنتاج بخمس دقائق (مشروع التسجيل الافتراضي). `get_cost` = **صفر** ⇒ لا خدمة
  مدفوعة ولا استئذان. وتُحقّق قبل أي كتابة أنه **فارغ تمامًا**: لا جدول في `public`، و`auth.users` صفر.
- **`npm run staging:migrate`** — الهجرات الـ٢٧ من `supabase/migrations/` وحدها، من الصفر،
  **كلّها نجحت**. وهذه دعوى لم تُختبَر من قبل: الإنتاج بُني تدريجيًّا وسجلّه لا يذكر إلا
  من `0021` فصاعدًا، فلم يكن أحد يعلم أن ملفّات المستودع تكفي لإنتاج المخطَّط.
- **والمخطَّط مطابق للإنتاج بالقياس لا بالثقة**: ٣٤ جدولًا · ٧٨ سياسة · ٤٨ دالّة · ٥٤
  مُشغِّلًا · عرضٌ واحد، وبصمة أسماء الجداول `md5 = d83dfd3394b6791edcd303e0ef3612a4` على
  الطرفين.
- **`npm run staging:seed`** — خمسة مستخدمي Auth بأدوارهم، وبيانات الشركة **بالهاتف الصحيح**
  (الهجرة 0005 تثبّت القديم، ولولا ذلك لأنتجت staging إنذارًا كاذبًا بعودة عيبٍ أُصلح)،
  وعميل ومشروع، وثلاثة أجهزة بشهادات معايرة سارية (وأحدها **لا يتطلّب معايرة** عمدًا: فرعٌ
  في الشارات لولاه لبقي بلا تنفيذ)، وعيّنتان. **يُعاد تشغيله فيُحدِّث ولا يُكرِّر.**
  وكلمات المرور تُولَّد وتُكتب في `.env.staging` خارج Git، **ولا تُطبع قيمة سرّ**.
- **الدور يُصحَّح بعد الإنشاء لا عنده**: `handle_new_user` (هجرة 0015) تفرض `technician`
  على كل تسجيل مهما قالت البيانات الوصفية — تحصينٌ مقصود ضدّ رفع الصلاحية من العميل، فلم
  يُلتفّ عليه بل احتُرم وصُحِّح الدور بعده بامتياز الخادم.

**والتوجيه فعليّ لا مُدَّعى** (`scripts/with-staging.mjs`): ترتيب Next يجعل `.env.local`
يعلو على أي ملفّ بيئة آخر، فإضافة `.env.staging` وحدها كانت ستُبقي كل أمر مصوَّبًا إلى
الإنتاج **وهو يظنّ نفسه في بيئة اختبار**. ما يُوضَع في `process.env` قبل الإقلاع يسبق
ملفّات البيئة كلّها — وهذا هو الفرق. ومعه: مجلَّد بناء منفصل `.next-staging` (مفاتيح
`NEXT_PUBLIC_*` تُخبَز وقت البناء، فبناءٌ مشترك يعني أن آخر أمر شُغِّل هو ما يقرّر أي قاعدة
يخاطبها الخادم)، ومنفذ 3200، وبناء **إنتاج** لا خادم تطوير.

### ١٧) أوّل تنفيذ للرحلة كشف ثلاثة عيوب — كلّها في الاختبار نفسه

الرحلة الآن **خضراء على staging** (36.4s)، وقبل ذلك أوقفها ثلاثة عيوب لم يكن ممكنًا أن
يظهر أيٌّ منها ما دامت «متخطّاة»:

| # | العيب | لماذا لم يُرَ |
|---|---|---|
| ١ | `ancestor::div[1]` من عنوان «النتائج» هو **ترويسة** البطاقة لا جسمها، فكانت المطابقة تقارن «10.5» بالسلسلة «النتائج» | تفشل **دائمًا** — ولم تُنفَّذ قطّ |
| ٢ | `expectToast` التقط تنبيه **الخطوة السابقة**: تنبيه sonner يبقى ثوانٍ، فرصدت «إضافة الطبقة» نجاحَ «إنشاء الجسّة» ومضت والنافذة ما تزال مفتوحة تحجب ما بعدها | فشلٌ **متقطّع** بحسب سرعة الجهاز |
| ٣ | `first()` على روابط `BH-` تفتح **أوّل جسّة في القائمة** لا التي أُنشئت للتوّ ⇒ الطبقات إلى جسّة والاختراق إلى أخرى | على قاعدة فيها جسّة واحدة يبدو صحيحًا |

والثالث كاد يُوقعني في اتّهام المنتج بعيبٍ ليس فيه: سجلّ الجسّة المطبوع قال «لا توجد قراءات
SPT.»، وبدا انحدارًا في وثيقة تُسلَّم للعميل. القاعدة قالت الحقيقة: الاختبار المكتمل بسبع
فترات كان على `BH-03` والسجلّ المفتوح لـ`BH-02`. **قبل اتّهام المنتج: أثبت أنك تنظر إلى
السجلّ الذي كتبتَه.**

العلاجات: `clearToasts` في `e2e/fixtures.ts` (وتُقاس نظافة الساحة قبل كل فعلٍ دليلُه تنبيه)
+ `await expect(dialog).toBeHidden()` — انغلاق النافذة دليلٌ لا يُعار — + موقع فريد لكل
تشغيل تُفتح به الجسّة بعينها، ويُختار به الرمز نفسه في نموذج الاختبار.
**و`expectToast` غير مستعملة في `smoke.spec.ts` إطلاقًا** (مقيس)، فالعيب الثاني محصور في
هذه الرحلة ولم يُترك ضمنيًّا في غيرها.

### ١٨) تخطٍّ جديد — ومقياسه أنه لا يبتلع انحدارًا

صفحة «ابدأ من هنا» مبنيّة على **سجلَّين إنتاجيَّين بمعرّفَيهما**؛ وهذا تصميم مقصود (بطاقة
برابط ميّت على أوّل صفحة يراها المالك أسوأ من غياب البطاقة). فلا تُنسخ تلك السجلّات إلى
بيئة أخرى — بيانات عميل حقيقي لا تُضاعَف — ولا تُترك الرحلة تفشل حمراء هناك فتُقرأ عطلًا.

`describeShowcase` يتخطّى **حيث الكتابة مسموحة فقط**، أي على بيئة قابلة لإعادة البناء.
وعلى الإنتاج يبقى ملزِمًا: لو اختفى سجلّا المقارنة يومًا ظهر ذلك **أحمر لا أخضر**.

### ١٩) `/preview?k=` — ما ثبت وما لم يثبت

**ثبت بالقياس** أن الآلية سليمة في حالاتها الأربع على بناءٍ يعمل محليًّا: مفتاح صحيح ⇒ 307
وكعكة HMAC (64 محرفًا، HttpOnly، SameSite=Lax) · مفتاح خاطئ ⇒ 307 بلا كعكة وبلا إفشاء ·
`/login` بالكعكة ⇒ المنتقي · بلا كعكة ⇒ رسالة «افتح رابط الدعوة». والبيئة تُحمَّل صحيحة
تحت `loadEnvConfig(cwd,false)`، و`/preview` في `NO_AUTH_NEEDED` فالوسيط يمرّره.

**ولم يثبت** سبب عطل المشية في الجلسة السابقة. فرضية `127.0.0.1` مقابل `localhost` **لم
تصمد**: الخادم يردّ صحيحًا على المضيفين. ⇒ يبقى السبب الأصلي **غير معزول**، ولا يُقال إنه
أُصلح. وما بقي مفيدًا منه: توحيد المضيف على `localhost` في الإعداد والمُثبِّتات، و
`allowedDevOrigins` للمضيفين معًا (اختلاف مضيف كان يمكن أن يُنتج «صفحة سليمة بلا JS»).

### ٢٠) الأرقام — وما تعنيه بالضبط

| البوّابة | النتيجة |
|---|---|
| `gate:fast` | tsc **0** · eslint **0** · **٣٦٤** اختبار وحدة / ٣٥ ملفًّا · البناء سليم |
| `e2e:staging` | **٢٢ ناجحة · صفر فاشلة · ٨ متخطّاة معلَنة** (٣٠ إجمالًا) |
| `gate:integration` على staging | **٢٩ فحصًا عدائيًّا** (١٧ اختبارات + ١٢ تقارير) · صفر فاشلة |

**و`gate:integration` أيضًا لم تكن تعمل في أي بيئة** — للسبب نفسه: `VERIFY_ALLOWED_SUPABASE_REFS`
فارغة فتخرج السكربتات بالرمز 2 قبل أي كتابة. فتسعةٌ وعشرون فحصًا يثبتون عزل RLS وبوّابات
الصلاحيات وامتناع تعديل تقرير معتمد والتقاط سجلّ التدقيق — **نُفِّذت اليوم لأوّل مرّة**.

**والثمانية المتخطّاة تُسمَّى ولا تُبتلع:** ثلاثةٌ منها صفحة «ابدأ من هنا» (سجلّان إنتاجيّان
بمعرّفَيهما، لا يُنسخان)، والخمسة الباقية رحلات تحتاج **اختبارًا معتمدًا أو شهادة أو تقريرًا**
ولا وجود لأيٍّ منها على staging نظيفة بعد. كل تخطٍّ يطبع سببه.

**وتخطّي «ابدأ من هنا» قِيس على الإنتاج لا استُنتج:** شُغِّلت المجموعة على
`https://juhood-pro.vercel.app` فعملت الرحلات الخمس (**٥ ناجحة، بلا تخطٍّ**) ⇒ الحارس لا
يبتلع انحدارًا حيث يجب أن يُلزم.

### ٢١) عيبٌ أدخلتُه اليوم وكشفته البوّابة

`.next-staging` لم يكن ضمن تجاهُل eslint (`.next/**` وحده كان)، ففحص eslint **مخرَج بناءٍ
كاملًا** حتى نفد كوم V8 — `gate:fast` تنهار مرّتين متتاليتين بـ`heap out of memory`. ظننتُها
أوّل مرّة مزاحمةً على الذاكرة (كانت مجموعة Playwright تعمل معها)، وتشغيلها منفردةً أثبت أن
السبب تغييري أنا. **والدرس مكتوب في الملفّ نفسه أصلًا** عن `.remember`: بوّابة تنهار لسببٍ
ليس في الشيفرة ليست صارمة بل غير موثوقة.

**معلومٌ ومتروك عمدًا:** staging **تتراكم** عبر التشغيلات (BH-01…BH-03 وما يتبعها من
اختبارات). لا يضرّ اليوم — البيئة قابلة لإعادة البناء بأمرين — لكن أيّ فحصٍ يُبنى لاحقًا
على عدٍّ أو على «أوّل اختبار» سينحرف بنفس آليّة `first()` أعلاه. لا يُبنى تفكيكٌ الآن.

---

## 2026-08-20 — السلسلة التي يعيش عليها المختبر نُفِّذت آليًّا لأوّل مرّة

### ٢٢) التخطّيات قِيست ولم تُستنتَج — والعدد الذي قلته كان خطأ

قلتُ في التقرير السابق إن المتخطّيات «ثلاثةٌ صفحة ابدأ من هنا وخمسةٌ تحتاج بيانات».
**التوزيع الصحيح ٤ + ٤**: أربعةُ اختبارات في كتلة «ابدأ من هنا»، وأربعةٌ معلَّقة على
البيانات. قرأتُ عناوين الكتل ولم أعدّ الاختبارات داخلها.

والأربعة المعلَّقة على البيانات — كما طبعها المُشغِّل حرفيًّا — كانت:
«لا اختبار معتمد في هذه البيئة» · «لا شهادات» · «لا كشف مُشهَّد» · «لا تقارير».
**وكلّها معلّقة على سلسلة واحدة**: بلا اختبارٍ معتمد لا شهادة، وبلا شهادة لا كشف مُشهَّد.

### ٢٣) العيب الحقيقي: فئات الأجهزة في البذرة لم تكن فئات المنتج

البذرة كتبت `spt` و`molds`. وليست أيٌّ منهما في `EQUIPMENT_CATEGORY_AR` ولا في أيّ
متطلّب في `REQUIRED_EQUIPMENT` (الصحيح: `spt_hammer` · `split_spoon` · `compaction_mold`).
الأثر مزدوج: صفحة الأجهزة تعرض المفتاح الإنجليزي خامًا، و**لا اختبار على staging كان
يمكن أن يجتاز بوّابة المعايرة** ⇒ لا شهادة تُصدَر أبدًا.

فالتخطّي «لا شهادات في هذه البيئة» لم يكن نقصَ بيانات كما يقرأ — كان **عيبًا في البذرة
يرتدي ثوب نقص البيانات**. فئة خاطئة لا تُنتج خطأً أحمر، تُنتج صمتًا أخضر.

**العلاج، ومعه حارسه:** القائمة انتقلت إلى `scripts/staging-instruments.mjs` (بيانات محضة
بلا أثر جانبي، فتُقرأ من اختبار وحدة)، و`src/lib/tests/staging-instruments.test.ts` يثبت
أن أجهزة البذرة تُشبع **كل** متطلّب في **كل** نوع اختبار، وأن كل فئة فيها فئةٌ يعرفها
المنتج. **وقِيس أن الفحص يسقط فعلًا**: أُعيدت فئة واحدة إلى `molds` فاحمرّ الفحصان باسم
`EQ-ST-05:molds`، ثم رُدّت.

ومعها: تصحيحُ الصفوف المكتوبة سلفًا بفئة خاطئة (حارس `not exists(code)` يمنع التكرار
**ويمنع التصحيح معه**)، و**تجديد نافذة المعايرة** حين تقترب من الانتهاء — النافذة الأولى
كانت `current_date + 300` محسوبةً وقت البذر ومخزَّنة، فبيئةٌ لم تُبذَر منذ عام تنقلب إلى
«معايرة منتهية» وتصير كل رحلة اعتماد حمراء لسببٍ ليس في المنتج.

وأُضيف **طلب خدمة** إلى البذرة: لقطة الأطراف على الشهادة تُقرأ من الطلب لا من العيّنة،
فاختبارٌ بلا طلب يُصدر شهادةً **بلا اسم عميل** — وثيقة سليمة شكلًا وناقصة حيث يهمّ.

### ٢٤) `e2e/approval-chain.spec.ts` — العمود الفقري صار مُنفَّذًا

رحلة واحدة تمشي ما يعيش عليه المختبر: **فنّي يُنشئ اختبار كثافة حقلية مربوطًا بطلب ←
يُدخل كشف المخروط الرملي ← يسجّل تاريخ التنفيذ ← يربط الميزان والمخروط المعايرين ← يُكمل
← مدير يعتمد ← يُصدر الشهادة ← الكشف المطبوع يحمل الرمز المبهم ← ويُفتح رابط التحقّق في
سياق بلا جلسة (ما يراه العميل فعلًا) ← ثم يُنشأ تقرير.**

وأرقام الكشف من **مثال ASTM D1556 المشغول** المثبَّت في الاختبار الذهبي بالمستودع
(الحجم 1000 سم³ ← ρd=1.941 ← RC=98.1٪) — لا قياسٌ مُختلَق يُنسب إلى موقع.

وشروط ما بعد الرحلة تُقاس في الرحلة نفسها (شهادة موجودة، تقرير موجود)، لأن سلسلةً تنكسر
في منتصفها تترك من بعدها يتخطّى بصمت — وهو العطب الذي أنشأ هذا الملفّ أصلًا.

### ٢٥) تبديل الدور كان يتبخّر بصمت — وهو أوّل ما كسر الرحلة

الرحلة ركضت ٢٧ ثانية ثم اختفت، وطبعت «متخطّاة» بلا سبب مرئي. السبب من مُخرَج JSON:
«لا وسيلة دخول لدور «مدير»». والعلّة أن زيارة `/login` **بجلسةٍ قائمة** تُحوَّل إلى لوحة
التحكم — سلوكٌ صحيح — فلا يظهر منتقي الأدوار، فيقرؤه `loginAs` «لا سبيل للدخول» ويتخطّى.

⇒ `loginAs` يخرج الآن أولًا إن وُجدت جلسة، **بالزرّ لا بمسح الكعكات** (مسحُها التفافٌ على
المنتج، والنقر يمرّ على إجراء الخروج الحقيقي فيغطّيه). وأيّ رحلةٍ تبدّل دورًا كانت ستموت
الميتة نفسها.

### ٢٦) عيبان في المنتج كشفهما هذا التشخيص

**أ) زرّ إنهاء الجلسة بلا اسم متاح على الهاتف.** كلمة «خروج» فيه `hidden sm:inline`، فدون
٦٤٠px يبقى أيقونةً بلا اسم: قارئ الشاشة يقول «زر» فقط — عن الزرّ الذي ينهي الجلسة
(WCAG 4.1.2). أُضيف `aria-label` ثابت لا يعتمد على عرض الشاشة.

**ب) ولماذا لم تره كنسة الوصول رغم أنها تعمل على ٣٩٠px:** نطاقها كان
`main, [role=dialog]` — **فالإطار الثابت (الترويسة والتنقّل) خارج كل كنسة**، وهو الظاهر
في كل صفحة. وُسِّع النطاق ليشمله. استثناءُ ما يظهر في كل محطة أسوأ من استثناء أي محطة.

### ٢٧) سباق التنبيه — كُشف بالقاعدة لا بالتخمين

فشلت رحلة الجسّة عند «50/75mm»، وطبع السجلّ «لا توجد قراءات SPT». والقاعدة قالت إن
`computed.intervals` = ٧ فعلًا، ثم **قِيس مباشرةً** أن الصفحة تعرض القراءات صحيحةً بعدها
⇒ المنتج سليم، والاختبار هو من انكسر.

والسبب بالأرقام — الفجوة بين إنشاء الاختبار وحفظ فتراته:

| الجسّة | الفجوة | النتيجة |
|---|---|---|
| BH-07 | ٧٫٥ ثانية | نجحت |
| BH-08 | ٥٫١ ثانية | نجحت |
| **BH-09** | **٤٫٢ ثانية** | **أخفقت** |

عمر تنبيه sonner الافتراضي **٤ ثوانٍ** (ولا `duration` في `ui/sonner.tsx`). فحين هبطت
الفجوة دونه، طابق `expectToast` تنبيهَ الإنشاء **القديم**، فانتقلت الرحلة إلى السجلّ قبل
أن تُكتب النتائج. وكان في الملفّ أربعة مواضع محروسة بـ`clearToasts` و**ثلاثةٌ منسيّة** —
والمنسيّ هو الذي انكسر.

⇒ فُصِّل الاقتران في `clickAndExpectToast(page, target, kind, contains?)`: تنظيفٌ ثم نقرٌ
ثم انتظار، في دالّة واحدة لا تُنسى في موضع. وحُوِّلت إليها كل مواضع الرحلتين الكاتبتين.

### ٢٨) الكنسة كانت تُطمئن كذبًا — والنطاق وحده لم يكن كافيًا

بعد توسيع النطاق ليشمل الترويسة، بقيت الكنسة **نظيفة على الإنتاج** — بينما زرّ إنهاء
الجلسة هناك بلا اسم متاح فعلًا. السبب في حساب الاسم لا في النطاق:

`el.textContent` **لا يعرف CSS**: يعيد نصّ الأبناء المخفيّين بـ`display:none` كأنّهم
ظاهرون، وشجرةُ الوصول لا تراهم. فزرٌّ نصّه `<span class="hidden sm:inline">خروج</span>`
يقرؤه قارئ الشاشة «زر» ويقرؤه الفحص «خروج» فيمرّ. صار الحساب على `innerText` (يحترم CSS)
وبترتيب المواصفة: `aria-labelledby ← aria-label ← المحتوى المُصيَّر ← title`.

**والنتيجة بالقياس:** على الإنتاج **٥٨ مخالفة** — كلّها الزرّ نفسه، مرّةً في كل محطة
لأنه في الإطار الثابت. ثم على بناء يحمل الإصلاح: **صفر**. أداةٌ صحيحة النطاق وخاطئة
الحساب تُنتج صمتًا مطمئنًا — وهو أسوأ من عدم وجودها.

### ٢٩) وبيئةٌ مبذورة أظهرت ما لا تملك بيانات الإنتاج إظهاره

بتشغيل الكنسة على staging (وفيها جسّات ومشاريع فعلية) ظهرت مخالفتان لا وجود لهما على
الإنتاج **لأن الصفوف لا تُصيَّر أصلًا هناك**:

- **`/projects/{id}`**: رابط رمز الجسّة يلتفّ في عمودٍ ضيّق فيصير ٢٠×٣٠ — دون ٢٤ (WCAG
  2.5.8). **وهذا العيب بعينه كان قد أُصلح في `/boreholes` وفات هنا**، بنفس التعليق
  المكتوب هناك حرفيًّا. مشروع الإنتاج بلا جسّات، فلم يُصيَّر الصفّ ولم تره الكنسة قطّ.
- **`/boreholes/{id}`**: رابط اسم المشروع سطرٌ واحد ارتفاعه ١٩px. العلاج `-my-1.5 … py-1.5`:
  يكبّر هدف اللمس ويلغي أثره في التخطيط فلا يتحرّك شيء بصريًّا.

بعدهما: **٣٤ محطة · ٩ حوارات · ٦١٥ عنصرًا · لا مخالفات** على staging.

**والدرس الأعمّ:** «أُصلح في مكان» ليس «أُصلح». والكنسة على الإنتاج وحده تقيس ما تسمح
**بيانات الإنتاج** بتصييره لا ما يفعله المنتج.

### ٣٠) وما يمنع الأربعةَ من العودة إلى التخطّي الصامت

فتحُ التخطّيات لا يُبقيها مفتوحة. لو توقّفت السلسلة عن العمل يومًا — ملفٌّ جديد يسبقها
أبجديًّا، أو `--grep` يستثنيها، أو أخفقت هي — لعادت الرحلات الأربع إلى
`test.skip("لا شهادات في هذه البيئة")` **ولقُرئت المجموعة خضراء وقد ضاعت التغطية**. وهو
بعينه العطب الذي أُنشئت السلسلة لإزالته، فلا يُترك مفتوحًا في الاتجاه المعاكس.

`skipUnlessWritable(missing, reason)` في `e2e/guard.ts`: **تخطٍّ حيث لا نكتب، وإخفاقٌ حيث
نكتب.** على الإنتاج قد لا توجد شهادة بعد وليس ذلك عيبًا؛ وعلى بيئة الكتابة البيانات
مضمونة بالسلسلة، فغيابها انحدار. حُوِّلت إليها ثمانية مواضع في `smoke.spec.ts`.

**وقِيس أنها تسقط فعلًا:** فُرض الشرط `true` في موضع الشهادة فاحمرّ الفحص برسالة تسمّي
السبب («وسلسلة الاعتماد كان يجب أن تُنشئها قبل هذه الرحلة»)، ثم رُدّ.

**وقِيس أن الإنتاج لم يتضرّر:** المجموعة كاملة على `https://juhood-pro.vercel.app` ⇒
**٢٩ ناجحة · صفر فاشلة · متخطّيتان** — وهما الرحلتان الكاتبتان وحدهما، فكتلة «ابدأ من
هنا» ما تزال تعمل وتُلزم هناك.

**وتفصيلٌ صغير كان سيكلّف نصف دقيقة ثم إخفاقًا:** `signOutIfSignedIn` يطابق الاسم المتاح
`تسجيل الخروج` — وهو اسمٌ **لا يوجد إلا بعد نشر هذا الالتزام**. فيطابق الاسمين معًا
(`/^(تسجيل الخروج|خروج)$/`) كي لا ينكسر على بناءٍ أقدم: الإنتاج قبل النشر، أو معاينة من
التزام سابق.

### ٣١) قياس ما بعد النشر — ٥٨ ⇐ صفر

نُشر `3b5659d` إلى الإنتاج (حالة النشر READY في لوحة Vercel، لا استنتاجًا من الـAPI)، ثم
أُعيدت الكنسة على `https://juhood-pro.vercel.app`:

**٤٩ محطة · ٩ حوارات · ٨١٢ عنصرًا مفحوصًا · لا مخالفات** — مقابل **٥٨ مخالفة** قبل النشر
بالأداة نفسها بعد تصحيحها. والفرق كلّه زرٌّ واحد في الإطار الثابت، يظهر في كل صفحة.

### ٣٢) المشي على المسار كشف ما لا تكشفه رحلةٌ تعرف أين تضغط

`approval-chain.spec.ts` يمرّ على السلسلة كاملة وهو **يعرف مُعرِّف كل زرّ**. والإنسان لا
يعرف. فمُشِيَ المسار على ٣٩٠px من حيث يبدأ الفنّي فعلًا: دخول ← «ابدأ من هنا» ← الدرج ←
«الاختبارات» ← «أين اختبار اليوم؟».

**والقائمة لا تُجيب.** سجلّ الاختبارات كان يعرض عمود «العينة» وحده، وفحص الاختراق القياسي
(SPT) **لا عيّنة له بحكم النموذج** — `sample_id` فيه `null` وتعليقه على `borehole_id`.
فظهرت أحد عشر صفًّا اسمها واحد وتاريخها واحد وعمودها شَرطة `—`: لا يفرّق بينها شيء.

بالقياس على بيئة الاختبار: **٩ من ١٧ صفًّا فقط كانت متمايزة** بنصّها المعروض.

### ٣٣) والبحث لم يكن ناقصًا — كان يُسقط أكثر من نصف السجلّ

```ts
.select(q ? "… samples!inner(code)" : "… samples(code)")
if (q) testsQuery = testsQuery.ilike("samples.code", `%${q}%`);
```

الضمّ الداخليّ يُسقط كل صفٍّ بلا عيّنة. أي: **لحظة الكتابة في المربّع تختفي كل فحوص
الجسّات، ولا نصَّ في الدنيا يُظهرها.** قِيس على المتصفّح: `BH-09` ⇐ «لا نتائج مطابقة»،
والقاعدة فيها فحص اختراق قياسي على BH-09 مكتمل.

وهذه القائمة **وحدها** كانت كذلك: `/reports` تعرض «العميل / المشروع»، و`/certificates`
«المرجع» و«العميل»، و`/archive` «مرتبط بـ»، و`/requests` «العميل». القائمة التي يعيش فيها
الفنّي هي الوحيدة العمياء عن هويّة صفوفها.

**العلاج:**
- `src/lib/tests/test-subject.ts` — دالّة نقيّة تُحدّد ما يُعرِّف الاختبار بترتيب الأخصّ إلى
  الأعمّ: عيّنة ← جسّة (+ مشروعها) ← طلب. وحقلٌ فارغ يسقط إلى ما بعده، ولا يُختلق مُعرِّف.
- عمود «المرجع» بدل «العينة» — رمزٌ يُنقر عليه وسطرُ سياقٍ تحته يفرّق المتشابه.
- البحث صار يُحلّ إلى مُعرِّفات ثم يُصفّي بـ`or` على التعليقات الثلاثة. ويشمل **اسم المشروع**:
  من يبحث «الكحيلي» يقصد اختبارات المشروع لا صفًّا يحمل الاسم.
- عدّاد نتائج: «{n} اختبار — نتائج البحث عن «{q}»» — بلا هذا السطر لا يعرف الباحث أن بحثه
  نُفِّذ أصلًا.

**بعد الإصلاح — بالقياس على المتصفّح نفسه:**

| البحث | قبل | بعد |
|---|---|---|
| `BH-09` (رمز جسّة) | صفر | ١ — فحص الاختراق القياسي عليها |
| `مشروع بيئة الاختبار` (اسم مشروع) | صفر | ١٧ — كل اختبارات المشروع |
| `JPR-2026-00001` (رقم طلب) | صفر | ٦ |
| تمايز صفوف القائمة | ٩/١٧ | **١٧/١٧** |

### ٣٤) أوّل صياغة للبحث أخفقت — وأعادت الصفر بثقة

`or=(code.ilike…,projects.name_ar.ilike…)` — PostgREST **لا يخلط عمودًا أصليًّا بعمودٍ
مضمَّن في شجرة منطق واحدة**، فردّ `PGRST100`. والكود كان يقرأ `data` ويتجاهل `error`،
فالصفحة طبعت «لا نتائج مطابقة» عن استعلامٍ **لم يُنفَّذ**.

لولا أنّي فتحتُ الصفحة بعد البناء وقِستُ، لشُحن بحثٌ معطوب يبدو عاملًا. فصار خطأ أيّ
استعلام بحثٍ يُرمى لا يُبتلع، وصار حلّ المشروع موجةً ثانية مستقلّة.

### ٣٥) والحارس

- `src/lib/tests/test-subject.test.ts` — ٦ اختبارات. **وقِيس أنها تسقط:** أُعيدت الدالّة
  إلى «العيّنة وحدها تُعرِّف» فاحمرّ اثنان بـ`expected 'none' to be 'borehole'`، ثم رُدَّت.
- `borehole-spt.spec.ts` §٧ — بعد إكمال الفحص، يُبحَث عنه **برمز جسّته** ويُشترط أن يظهر.
  الرحلة تُنشئ جسّةً جديدة كل مرّة، فالحارس يقيس البحث لا بيانةً ثابتة.

**الأرقام:** `gate:fast` ⇐ tsc **0** · eslint **0** · **٣٧٤ اختبارًا / ٣٧ ملفًّا** · بناء
سليم. `e2e:staging` ⇐ **٢٧ ناجحة · صفر فاشلة · ٤ متخطّاة** (كتلة «ابدأ من هنا» وحدها).
كنسة الوصول على staging ⇐ **٣٤ محطة · ٩ حوارات · ٧٠٧ عنصرًا · لا مخالفات**.

### ٣٦) ومُلاحَظ ولم يُعالَج هذه الجولة

جدول الاختبارات على ٣٩٠px عرضه ٥٠٨px داخل حاوية ٣٤٦px، فعمود «الحالة» خارج الشاشة حتى
يُمرَّر أفقيًّا. الحاوية `overflow-x: auto` والصفحة نفسها **لا تفيض** — فهو سلوك سليم لا
عطب، لكنه ليس أفضل ما يُقدَّم لهاتف. وهو حال **كل** جداول التطبيق لأنها مكوّن واحد
مشترك، فتغييره قرارٌ أوسع من هذه الجولة. مُسجَّل هنا كي لا يُنسى.

### ٣٧) السقف الذي اخترتُه كان يكسر البحث — قِيس فتغيّر ٣٠٠ ⇐ ١٠٠

كتبتُ `LOOKUP_LIMIT = 300` وكتبتُ بجانبه «سقف مُعلَن» كأنّ الرقم مدروس. **ولم يكن.**
شرط `in.(…)` يسافر في **سطر الطلب** (GET) وللبوّابة حدٌّ لطوله. قِيس على القاعدة:

| مُعرِّفات لكل شرط (×٣) | طول الاستعلام | النتيجة |
|---|---|---|
| ١٠٠ | ١١٫١ ك | ✅ |
| ١٢٠ | ١٣٫٤ ك | ✅ |
| ١٤٠ | ١٥٫٦ ك | ❌ فشل الاتصال |
| ٣٠٠ | ٣٣٫٣ ك | ❌ Bad Request |
| ١٢٠٠ | ١٣٣ ك | ❌ 414 Request-URI Too Large |

⇒ **٣٠٠ كانت تحت الحدّ الكاسر بمقدار الضِّعف.** أيّ بحثٍ عن مشروع كبير كان سينكسر على
وجه المستخدم بلا سبب مفهوم. السقف الآن `SEARCH_ID_CAP = 100`، بهامش دون ١٤٠ المقيسة.

**وحين يُبلَغ السقف يُقال.** سطرٌ صريح: «البحث طابق أكثر ممّا يسع عرضه — النتائج غير
كاملة. ضيّق البحث». سقفٌ صامت يجعل نتيجةً ناقصة تُقرأ كاملة، وهي الكذبة نفسها التي قالتها
كنسة الوصول حين طبعت «لا مخالفات» وهي عمياء.

### ٣٨) وحقنٌ في تصفية PostgREST — في خمسة مواضع تسبق هذه الجولة

مراجعة أمنية آليّة على الالتزام المدفوع نبّهت إلى الموضع الجديد، ففُتِّش عن الشكل نفسه:

```
audit/errors · audit · boreholes · projects · samples   ← كلّها تسبق هذه الجولة
```

كلّها تلصق نصّ المستخدم في **شجرة منطق** PostgREST: `.or(\`code.ilike.%${term}%,…\`)`.
فالفاصلة تُنهي شرطًا وتبدأ آخر. قِيس على القاعدة:

| ما كُتب في مربّع البحث | بلا اقتباس | باقتباس |
|---|---|---|
| `BH-0` | ٩ نتائج | ٩ نتائج |
| `x,y` | **خطأ** | صفر |
| `zzz%,id.not.is.null` | **خطأ** | صفر |

**والضرر اليوميّ مؤكَّد ومستقلّ عن الأمن:** أيّ بحثٍ فيه فاصلة يكسر الصفحة — واسم مشروع
أو موقع فيه فاصلة أمر عاديّ. أمّا التوسيع الأمنيّ فلم أستطع إثباته بحمولة مصنوعة
(المحاولة ردّت خطأً لا نتائجَ أوسع)، **ولا يُترك لأنّ محاولةً واحدة لم تنجح**: بلوغ نصِّ
المستخدم للمُحلِّل كنحوٍ هو الثغرة. ولا يمرّ من هنا SQL، وRLS قائمة على كل استعلام، فأثرها
محصور في شكل التصفية لا في تجاوز صلاحية — يُقال كما هو بلا تهويل ولا تهوين.

⇒ `src/lib/supabase/filters.ts`: `orIlike(columns, term)` — الأعمدة من الكود (نحو)،
والقيمة مقتبَسة ومُهرَّبة (بيانة). طُبِّق على المواضع الثمانية كلّها. ٥ اختبارات وحدة.

**الأرقام النهائية:** `gate:fast` ⇐ tsc **0** · eslint **0** · **٣٨٦ اختبارًا / ٣٩ ملفًّا**
· بناء سليم. `e2e:staging` ⇐ **٢٧ ناجحة · صفر فاشلة · ٤ متخطّاة**.

### ٣٩) الطرف الذي تصدر له الشهادة — عنصرٌ واجبٌ لا تمنعه أيّ بوّابة

المشية تابعت من القائمة إلى إنشاء اختبار. ونافذة الإنشاء تختار **«بدون ربط بطلب»
افتراضًا** — والمسار الأسهل هو الذي يسلكه الفنّي في الموقع.

واسم العميل يصل إلى لقطة الشهادة عبر `tests.request_id` **وحده**. فاختبارٌ بلا طلب
⇐ `partySnapshot` تُعيد `client_name = null` ⇐ شهادةٌ بلا طرف. وبوّابة المعايرة لا تمنع
ذلك: تمنع بلا تاريخ تنفيذ وبلا جهاز معاير، ولا تقول شيئًا عن العميل.

**قِيس على الإنتاج** — لقطات الشهادات الثماني كلّها:

| الشهادة | الحالة | الموضوع | `client_name` في اللقطة |
|---|---|---|---|
| `JPR-CERT-2026-00012` | سارية | اختبار | سعود … الكحيلي ✅ |
| `JPR-CERT-2026-00013` | سارية | اختبار | علي … العمري ✅ |
| **`JPR-CERT-2026-00014`** | **سارية** | **تقرير** | **`null`** ❌ |

**وقبل أن أسمّيه عيبًا حيًّا، فتحتُ صفحة التحقّق العامة لها بلا جلسة**: الصفحة **تحذف صفّ
العميل ولا تطبع شرطة** — أي أن قاعدة «حقلٌ ناقص يُحذف ولا يُملأ» تعمل. فلا عيب تصيير.
يبقى أن الوثيقة تخلو من عنصرٍ يوجبه **ISO 17025 §7.8.2.1(e)**، ولا شيء في المنتج يقوله
لأحد. (كنتُ سأكتب «تطبع العميل: —» استنتاجًا — ولم أكن قِستُ.)

**ولماذا لم أرفع ذلك إلى «مانع إصدار»:** `request_id` كان يُكتب **عند الإنشاء وحده** ولا
مسار لتعديله، و`reports.client_id` كذلك. فالرفض وحده يصنع طريقًا مسدودًا مغلقًا من طرفيه —
وهو بعينه العطب الذي وُلدت له `traceability-edit.ts`: بوّابة تطلب حقلًا ثم تُجمّده.

**فالعلاج نصفان:**
1. `setTestRequestAction` — ربط اختبارٍ قائم بطلب. بحدّ أثر القياس نفسه (`traceability-edit`):
   قبل الشهادة السارية يُصحَّح، وبعد الاعتماد يُقيَّد في سجلّ التدقيق. **والقيمة السابقة
   تُقرأ صراحةً** لأن الحارس يقرأ `id, status, performed_date` فقط — وقيدُ تدقيقٍ يقول
   «كان null» عن حقلٍ لم يُقرأ واقعةٌ مُختلَقة.
2. `RequestLinkField` — صفّ «الطلب» يُعرض **دائمًا**: بقيمته إن وُجد، وبنقصه إن غاب
   («بلا طلب خدمة لن تحمل الشهادة اسم العميل (ISO 17025 §7.8.2.1) — اربطه بطلب»)، ومعه
   زرّ الربط في المكان نفسه. كان الصفّ `{request?.serial && …}` — أي أن الاختبار بلا طلب
   **لا يقول شيئًا إطلاقًا، لا الحقل ولا نقصه**.

ومُشِيَت الحلقة كاملة بيدي على ٣٩٠px: التحذير ظهر، والربط نجح، وصار الصفّ رابطًا إلى الطلب.

### ٤٠) والكنسة أمسكت عيبًا أدخلتُه أنا في هذه الجولة نفسها

رابط الطلب الجديد **٢٣٨×١٩** — دون ٢٤ (WCAG 2.5.8). نفس الصنف الذي أصلحتُه مرّتين في
هذه الجولة (`/projects/{id}` و`/boreholes/{id}`)، أعدتُ إنتاجه بعد ساعتين.

وهذا أنفع دليل على الأداة من أي تشغيل نظيف: **أداةٌ صُحِّحت وأثبتت أنها تكشف عيبًا جديدًا
لم يكن في بالها.** بعد `-my-1 … py-1`: **٣٦ محطة · ٩ حوارات · ٧٨٠ عنصرًا · لا مخالفات.**

**الأرقام:** `gate:fast` ⇐ tsc **0** · eslint **0** · **٣٨٨ اختبارًا / ٣٩ ملفًّا** · بناء
سليم. `e2e:staging` ⇐ **٢٨ ناجحة · صفر فاشلة · ٤ متخطّاة**.

### ٤١) وتصحيح: أصلحتُ مسار الاختبار، والعيّنة التي قِستُها كانت في مسار **التقرير**

`5fe1992` يجعل الفنّي يربط اختبارًا بطلب، ويعلن النقص حيث يُرى. لكن العيّنة التي بنيتُ
عليها الحجّة — `JPR-CERT-2026-00014` — شهادةُ **تقرير** لا اختبار. و
`issueCertificateForReportAction` يقرأ `report.client_id` — عمودًا يُكتب **مرّةً واحدة** عند
الإنشاء (`deriveFromRequest`). فتقريرٌ أُنشئ من اختبارٍ لم يكن مربوطًا بطلبٍ بعد يبقى بلا
عميلٍ إلى الأبد **ولو رُبط الاختبار لاحقًا**.

⇒ أثران لا تراهما مجموعةٌ خضراء:
1. من يتبع التحذير الجديد ويربط الاختبار **ثم يُصدر من تقريرٍ قائم** يحصل على الشهادة
   نفسها بلا عميل — ولا شيء يحذّره الآن، لأن صفحة الاختبار تقول إن الربط سليم.
2. **ترتيبٌ خفيّ:** «اربط ثم أنشئ التقرير» يعمل، و«أنشئ التقرير ثم اربط» لا يعمل، ولا
   شيء في المنتج يقول ذلك.

**العلاج:** الطرف يُشتقّ **حيًّا من اختبارات التقرير** وقت الإصدار — بالمبدأ نفسه الذي
تعمل به بوّابة المعايرة في الدالّة نفسها («derived LIVE… so the verdict never depends on
the age of a stored blob»). و`pickReportParty` نقيّة ومُختبَرة:
- عميلٌ واحد عبر الاختبارات ⇒ هو الطرف.
- **عميلان ⇒ رفضٌ صريح لا اختيارُ أوّلهما** — تقريرٌ يشهد لأحد عميلين وثيقةٌ تكذب.
- مشروعان لعميلٍ واحد ⇒ العميل يبقى والمشروع يُترك (دراسةٌ قد تمتدّ بحقّ).
- ويُثبَّت على التقرير `where client_id is null` — لا تُدهَس قيمةٌ اختارها إنسان.

**وقِيس شكل الاستعلام المُضمَّن على المخطَّط الحقيقي** (لا على افتراض): `tests →
service_requests(client_id, project_id)` يعيد الشكل المتوقَّع ويُحلّ عميلًا واحدًا.

**وثانيةٌ من المراجعة نفسها:** زرّ تعديل الربط كان يظهر **عند الفراغ فقط**، فمن ربط الطلب
الخطأ لا سبيل له إلى تصحيحه — و«قيمة خاطئة واثقة أسوأ من فراغ» قاعدتي أنا. صار يظهر ما دام
أثر القياس قابلًا للتعديل، وباسمٍ متاح يتبدّل («تغيير طلب الاختبار»).

**الأرقام:** `gate:fast` ⇐ **٣٩٣ اختبارًا / ٤٠ ملفًّا** · `e2e:staging` ⇐ **٢٨ ناجحة · صفر
فاشلة · ٤ متخطّاة** · كنسة الوصول ⇐ **٣٦ محطة · ٧٨٠ عنصرًا · لا مخالفات**.

---

## 2026-08-21 — أربعةَ عشر مسارًا بلا اسم · والكنسة كانت عمياء عن مسارَين وعن الصفحة العامّة

**ما كان مكسورًا.** أربعةَ عشر مسارًا لا يحمل عنوانًا يخصّ سجلّه: **تسعةٌ** بلا `metadata`
إطلاقًا فيرث عنوان الجذر، و**خمسةٌ** بعنوانٍ ثابتٍ عامّ لا يفرّق سجلًّا عن آخر. واثنان منها —
`/boreholes/{id}` و`/boreholes/{id}/log` — يحملان **النصّ نفسه حرفيًّا**.

**ولماذا هذا ليس تجميلًا:** Chrome يقترح `document.title` اسمًا للملفّ عند «حفظ بصيغة PDF».
فتقريرا عميلين مختلفين ينزلان في مجلّد المهندس باسمٍ واحد:
`جهود برو | Juhood Pro — مختبر اختبار التربة ومواد البناء.pdf`. هذا فقدانُ ملفّ لا إزعاجُ
تسمية. (وترويسةُ الورقة المطبوعة تحمله أيضًا. **وأفصلُ هنا ما قِسته عمّا نقلتُه:** المقيس أن
`globals.css` يفرض `@page { margin: 16mm 12mm }` وأن مسحَ `@page` في المستودع كلّه يعطي
موضعين لا ثالث — القاعدةَ العامّة، وإلغاءَها في `/samples/labels` وحدها (`margin: 0`
عمدًا). أمّا أن المتصفّح يرسم عنوان المستند في ذلك الهامش فمنقولٌ عن سلوك Chrome **ولم
أفتح معاينة طباعة لأراه**، وهو مشروط بخيارٍ يملك المستخدم إطفاءه. ⇒ حجّةُ اسم الملفّ
وحدها هي القاطعة، وهي المذكورة أوّلًا.)

**العلاج.** دالّة `pageTitle` واحدة تحمل القاعدة نفسها: **`kind` وحده مضمونُ الصدق، وكلّ
تفصيلٍ بعده يسقط إن غاب** — لا «بلا اسم» ولا «—» في اسم ملفٍّ يُسلَّم. و`subjectCodeOnly`
تُخرِج ترتيب `testSubject` نفسه بلا معرّفات، **مشدودةً إليه باختبارٍ يقارنهما على المدخلات
الثمانية كلّها** فيصير انفصالُ الترتيبين إخفاقًا لا مفاجأة.

⛔ **ولم يُستعمل `metadata.title.template`:** تسعةٌ وعشرون مسارًا تحمل اللاحقة بنفسها، فالقالبُ
يضاعفها («الاختبارات | جهود برو | جهود برو») في كلٍّ منها. اللاحقةُ تُضاف بالدالّة، والقالبُ
يبقى غير مضبوط.

**وصفحة التحقّق العامّة `/verify/{code}` عنوانها ثابتٌ عمدًا** ولا يحمل رقم الشهادة ولا حالتها:
قراءةُ الحالة تعني نداءً ثانيًا لـ`verify_certificate` **والدالّة تسجّل كل نداء مسحًا**،
فيتضاعف سجلّ المسح على كل زيارة ويصير عدّادًا يكذب. والرقم المتسلسل لا يدخل تاريخَ تصفّحٍ
ولا عنوانَ تبويب — الرمز المبهم هو المقبض بتصميمٍ مقصود.

### ما كشفه الكاشف عن الكاشف نفسه

الفحص الجديد في `a11y-sweep` (ثلاث مخالفات: وراثةُ عنوان الجذر · عنوانٌ فارغ · عنوانان
متطابقان على مسارين) طبع في أوّل تشغيلٍ سطرًا لم أتوقّعه: **`/reports/new/edit`**. وهو ليس
مسارًا أصلًا — الكنسة تلتقط أوّل رابطٍ تحت `/reports/` فالتقطت زرّ «تقرير جديد»، فكانت تزور
صفحة ٤٠٤ **و`/reports/{id}` وتحريره لم يُكنسا قطّ**. والعدّاد كان يقول ٤٩ محطة فيبدو أنهما
فيها. (نفس المصيدة تنصبها `/samples/labels` تحت `/samples/`.) القاعدة الآن: **رابطٌ هو نفسه
مسارٌ ثابت ليس تفصيلًا.**

وأوّل زيارةٍ حقيقيّة لـ`/reports/{id}` وجدت فورًا **هدف لمسٍ ٩٣×٢٠** (رابط «رجوع للتقارير»)
— دون ٢٤ (WCAG 2.5.8). ومَسْحُ النمط عن أشباهه وجد نسخةً ثانية في **صفحة التحقّق العامّة**
(«تحقّق من رقم آخر») — وهي **أكثر سطحٍ يواجه عميلًا في المنتج كلّه، وكانت خارج كل كنسة**:
ليست في القائمة الجانبية ولا في قائمةٍ يُقرأ منها معرّف. صارت الكنسة تقفز إليها من صفحة
الشهادة نفسها (زرّ «صفحة التحقق العامة»)، فلا يُكتب رمزٌ في السكربت ولا يُطبع.

### الأرقام — قبل وبعد، مقيسة لا مستنتَجة

| القياس | الإنتاج — الكود القديم | بيئة الاختبار — بعد | **الإنتاج — بعد النشر** |
|---|---|---|---|
| كنسة الوصول | **✗ ٢٧ مخالفة** · ٤٩ محطة · ٩٣٠ عنصرًا | ✔ صفر · ٣٨ محطة · ٨٨٨ عنصرًا | **✔ صفر · ٥٢ محطة · ٩٣٨ عنصرًا · ٥٢ عنوانًا** |
| اختبار العنوان في `e2e` | **يفشل** «يرث عنوان الجذر» | ينجح | **ينجح على العنوان نفسه** |

‏والمحطّات صارت ٥٢ لا ٤٩: كُسبت `/reports/{id}` وتحريرها و`/verify` وصفحةُ نتيجتها
‏ومعاينةُ طباعة الفاتورة،
‏وسقط `/reports/new/edit` الذي لم يكن مسارًا. **والعناوين الحيّة على الإنتاج، منسوخة كما هي** (أُعيدت قراءتها بعد إضافة تاريخ التنفيذ
‏في المراجعة أدناه — العيّنة الأولى كانت تسبقه فبطلت):

```
اختبار · التحليل الكيميائي · JPR-S-2026-00021 · 2026-08-13
كشف اختبار · التحليل الكيميائي · JPR-S-2026-00021 · 2026-08-13
تقرير · JPR-RPT-2026-00016 · تقرير اختبار — قرص التحميل (تحميل الصفيحة)
تحرير تقرير · JPR-RPT-2026-00016 · تقرير اختبار — قرص التحميل (تحميل الصفيحة)
عميل · علي بن أحمد بن جابر آل هيزع العمري · JPR-C-00003
جسّة · BH-01            ← كانا نصًّا واحدًا حرفيًّا
سجلّ الجسّة · BH-01      ←
شهادة اعتماد · JPR-CERT-2026-00014 · JPR-RPT-2026-00016
```

و`gate:fast` ⇐ **٤٠٩ اختبارًا / ٤١ ملفًّا** (كانت ٣٩٣/٤٠) · `e2e:staging` ⇐ **٢٩ ناجحة ·
صفر فاشلة · ٤ متخطّاة** (كانت ٢٨).

**والكاشفان أُثبت أنهما يكشفان، لا أنهما صامتان:** اختبارُ الوحدة أُسقط بتشويه الدالّة عمدًا
(٤ من ٧ فشلت)، واختبارُ `e2e` شُغِّل **على الإنتاج نفسه** بالكود القديم ففشل بالرسالة
المتوقَّعة حرفًا بحرف. وخطّ الأساس — عنوان الجذر — **يُقرأ** من `src/app/layout.tsx` في
الأداتين ولا يُنسخ فيهما: نسخةٌ مثبَّتة تبلى بصمت عند أوّل تعديلٍ للجذر فيمرّ الفحص وهو أعمى،
وإن تعذّرت القراءة تسقط الأداة ولا تُبلِّغ نجاحًا.

**وبالمناسبة نفسها:** اسم ملفّ تصدير الاختبار كان يُبنى من رمز العيّنة وحده، فاختبارُ جسّة —
ولا عيّنة له أصلًا — ينزل باسم `JuhoodPro_spt_3752b271.xlsx`. صار يستعمل `subjectCodeOnly`.
وباقي مسارات التنزيل كانت سليمة أصلًا (`JuhoodPro_{serial}.docx/.xlsx`, `{invoice_number}.xml`).

### مراجعةٌ لاحقة — ثلاثةُ مآخذ صحيحة على الجولة نفسها

**١) شرطُ التكرار كان سيُشعل الفحص على عملٍ سليم.** كان يقارن كل زوجٍ من المسارات، وعنوانُ
الاختبار = النوع + رمز الموضوع. واختباران من النوع نفسه على العيّنة نفسها **عملٌ مختبريّ
عاديّ** (إعادة فحص، عيّنة مكرَّرة) — فيحمرّ الفحص بلا عيب، **وإشارةٌ تكذب مرّةً تُطفأ للأبد**.
صار يُقاس على **المسارات المتقاربة وحدها** (أحدها بادئةُ الآخر)، وهي الحالة التي بُني لها.
وأُضيف **تاريخُ التنفيذ** مُميِّزًا أخيرًا في عنوان الاختبار — بيانةٌ حقيقية تسقط إن غابت.

**٢) `/finance/invoices/{id}/print` لم تُفتح في أيّ تشغيل قطّ** — لا على بيئة الاختبار (لا
صفوف في `/finance`، والأداة قالتها بصوتٍ عالٍ) ولا على الإنتاج (لم تكن في `then`). وهي
**الوثيقة الوحيدة التي كلّ غرضها أن تُحفَظ PDF**. أُضيفت، وقِيست حيّة على الإنتاج:

```
/finance/invoices/{id}        → فاتورة · INV-2026-00014
/finance/invoices/{id}/print  → فاتورة ضريبية · INV-2026-00014
```

**٣) ادّعاءٌ أوسع من قياسه** — صُحِّح أعلاه (فقرة `@page`).

**ومنطقُ التدقيق خرج من السكربت إلى `src/lib/seo/title-faults.mts`:** مصدرٌ واحد يستعمله
السكربت والاختبار معًا، يشدّه **١٣ اختبارًا**. وقِيس أنّ التضييق لم يُفقده حسّه: عُطِّل
`relatedPaths` عمدًا فسقطت أربعةُ اختبارات منها حالةُ الجسّة التي بُني الفحص لها، ثم رُدّ.
`gate:fast` ⇐ **٤٢٢ اختبارًا / ٤٢ ملفًّا**.

---

## 2026-08-25 — جولة تحقّقٍ ختامية: التقارير · الـQR · الاختبارات

طُلب تأكيدٌ أخير على الأركان الثلاثة قبل مراسلة م. حمزة. فصُيِّرت **كل** وثيقة تخرج للعميل
من الإنتاج ثم قِيست على الورق — **أربعَ عشرةَ** لا خمسًا. وأربعةُ تخطيطاتٍ من تسعة لم تُقَس
على ورقٍ قطّ قبل اليوم، لأن الفاحص السابق يأخذ `distinct on (test_key) limit 4`.

### ثلاثةُ عيوبٍ حقيقية على وثائق العميل

**١) رمزُ QR مطبوعٌ لا يُمسح — التقرير المُجمَّع.** الرمز عند `x=2pt` من حافّة الورقة،
عمودُه الأيسر ونقشُ تموضعه السفليّ مقصوصان. نُقّطت الصفحة عند ٣٠٠ ثم ٦٠٠ نقطة وفُكَّت
بـOpenCV: **لا يُفكّ**. وهذا أسوأ ما يمكن أن يصيب هذه الميزة — مربّعٌ يَعِد بالتحقّق ولا
يعطيه. الآن يُفكّ عند **٢٣مم**.

**٢) الشهادة تُطبع على ورقتين.** الثانية تحمل شريط التذييل وسطر التحقّق وبصمة SHA وحدها،
وتسعون بالمئة منها بياض — على أكثر وثيقةٍ يراها العميل. الآن **ورقة واحدة**، ورمزها ٣٧٫٦مم.

**والسببُ واحد:** `PrintedDocument` شُدَّ إلى مقاس الورقة منذ شهر، والشهادةُ والتقريرُ
المُجمَّع لا يستعملانه، فبقيا `max-w-[820px]` = **٢١٧مم على ورقةٍ ٢١٠مم**. الإصلاحُ يومها
لحق **بالمكوّن** لا **بالمقاس**، فنجا منه ما لا يمرّ به. `PaperClamp` يشدّ الاثنتين.

**٣) والأداةُ نفسها كانت تدّعي ما لم تقِس.** جذر الوثيقة كان مكتوبًا بيدٍ فجاء `null`
للتقرير المُجمَّع، فقِيس `document.body` — وعرضُه عرضُ النافذة دائمًا — فأبلغ «794 · لا
تجاوز» والرمزُ خارج الورقة. الآن يعلنه المكوّن بـ`data-print-root`، وغيابُه **عطبٌ يُعلَن**.

### أخطاءٌ في القياس نفسه، مسجَّلة

- **قِستُ ضدّ الرقم الخطأ.** شددتُ الشهادة من `1126px` إلى `1034px` وقارنتُ بـ`1123px` —
  وهو ارتفاع **الورقة** لا ارتفاع **المتاح** (`1002px` بعد هوامش `@page`). فبقيت ورقتين
  وأنا أحسبها انحلّت.
- **عتبةٌ اخترعتُها.** «آخر صفحة < ٧٠٠ حرف = عطب» أدانت أربع وثائق سليمة (صفحةُ توقيعٍ
  مشروعة) وأشارت إلى الحقيقيّة بالمصادفة. صارت قاعدةً بالمضمون: بلا توقيعٍ ولا علامةِ نهاية.
- **مستطيلُ `get_image_rects` كذب** — أعاد موضعًا لا يطابق ما يُرى، فقُصّت الصورة عند مكانٍ
  خطأ. الآن يُفكّ من **الصفحة كاملةً منقّطة**، كما يفعل هاتفٌ أمام ورقة.
- **`detectAndDecodeMulti` يفشل عند ٣٠٠ و٤٠٠ نقطة على رمزٍ سليم** يفكّه `detectAndDecode`
  عند ٣٠٠. فسلّمُ الدقّة (٤٠٠→٦٠٠→٩٠٠) واحتياطُ الفكّ المفرد ليسا تساهلًا — بدونهما تُدان
  وثيقةٌ سليمة، **وإدانةٌ كاذبة تُفقد الثقةَ بالأداة كما يُفقدها الصمتُ الكاذب**.

### الأركان الثلاثة — بالقياس

**الاختبارات** — الجواب ليس عدد اختبارات `vitest` (تلك تقيس أن الشيفرة تفعل ما كُتبت له).
`scripts/test-module-provenance.mts` يشغّل `calc` كل وحدة ويقرأ من السجلّ: **٩ وحدات ·
٣٩ حقل `Tier A` كلٌّ بمصدرٍ أوّليّ مذكور · ٣ حقول `Tier B` موسومة «تقديري» · ١١٨ حالة
جواب معروف · صفر مخالفةَ نموذج ثقة.**

**الـQR** — سلسلةٌ كاملة أُثبتت: ورقةٌ منقّطة ← فكٌّ بـOpenCV ← طلبٌ على الإنتاج ← الشهادةُ
الصحيحة، لثلاث شهادات. والرقمُ المتسلسل يفتح الحمولة المختصرة (٥٠٦ حرفًا) والرمزُ المبهم
الكاملة (١٢٤٥) — فحصٌ حيّ لمانع التعداد. وكلّ رمزٍ ≥١٥مم و≥٦مم عن حافّة الورق.

**التقارير** — ١٤ وثيقة · **٢٠٩٫٩مم** جميعًا · ولا أثر للرقم القديم في أيّ منها.

### المقيس

`gate:fast` **٤٧٧ اختبارًا / ٤٧ ملفًّا** ✓ · `gate:integration` **٢٩ فحصًا عدائيًّا** ✓ ·
`e2e` **٣٠ نجحت / ٤ متخطّاة** — والأربع هي كتلة «ابدأ من هنا»، تُخطّى على بيئة الاختبار
بقصد (مبنيّة على سجلَّين إنتاجيَّين لا يُنسخان)، **وشُغّلت على الإنتاج حيث تُلزِم: ٥ نجحت
من ٥** · المشية عند ٣٩٠px نظيفة على الإنتاج (٦ محطّات علنية) وعلى بيئة الاختبار (١٠) ·
الوصول **٥٦ محطة · ٩٧٥ عنصرًا · لا مخالفات** · المرفقان مُعاد توليدهما ورمزاهما يُفكّان.

**وأُثبت أن الفاحص يكشف** بثلاثة شواهد سالبة على وثائق سليمة عُطِّلت عمدًا: قصُّ ٢٠مم من
العرض · طمسُ ربع الرمز · طبعُ الرقم القديم. ثلاثتها أُدينت، والتشغيل النظيف يخرج بصفر.

**وسجلّ المسح نُظِّف من حركتي:** ثماني صفوف ولّدتها أدواتي حُذفت بمعرّفاتها، فبقيت الخمسة
الأصلية وأحدثها 2026-08-24. عدّادٌ واثقٌ كاذب أسوأ من لا عدّاد.

### مراجعةٌ لاحقة — أربعةُ مآخذ صحيحة، ثلاثةٌ منها عيوبٌ حقيقية

**١) الدرسُ كُتب ولم يُعمَل به — في الساعة نفسها.** كتبتُ «جرِّد **المقاس** لا المكوّن»، ثم
اخترتُ مجموعة الوثائق الأربعَ عشرةَ **بالتصفّح**. و`grep` على `max-w-[820px]` و`210mm`
و`@page` كشف ثلاثةَ أسطحٍ مطبوعةٍ خارجها، أحدها — **سجلّ الجسّة** — يحمل العطب بعينه:
`max-w-[820px]` بلا شدٍّ ⇒ ٢١٧مم على ورقةٍ ٢١٠مم. المجموعة الآن **١٧**، مُختارةً بالإحصاء.

**٢) الخادمُ العتيق ردّ عليّ ثانيةً.** شغّلتُ بوّابة طباعة الاعتماد فمرّت خضراء… على خادمٍ
بُني **قبل** `PaperClamp`: `TaskStop` قتل غلاف `npm` وترك `next start` حيًّا على 3200، فردّ
`EADDRINUSE` بصمت والفاحصُ خاطب العتيق. كُشف بـ`netstat` ووقت بدء العملية، فقُتل وأُعيد
التشغيل من بناءٍ جديد — **ومرّت البوّابة فعلًا** (٧ تأكيدات على المسار الموجب و٥ على السالب،
بلا تصادمٍ مع الختم، والحالة مُعادة). **«العمر قبل الجواب»: اسأل الخادمَ متى وُلد قبل تصديقه.**

**٣) تعليقٌ شُحن يحمل تشخيصًا أُبطل بعد ساعة** (١١٢٦ مقابل ١١٢٢٫٥). والتعليقات هنا حمّالة،
فقارئه التالي كان سيُعيد اشتقاق القيد الخطأ. صار يحمل الرقم الصحيح: المتاح `1002px`.

**٤) المشيةُ كانت تحكم على الهندسة وحدها.** صفحةٌ ملغاة تقول «معتمدة» تمرّ خضراء ما دامت
داخل الإطار — وهو **العطب الذي وُجدت هذه الميزة كلّها لمنعه**. الآن لكل محطّةٍ عبارةٌ تُشترط
وأخرى تُمنَع، ومحطّةٌ للشهادة **الملغاة**. ولم تكن على بيئة الاختبار شهادةٌ ملغاة أصلًا
(والأداة قالتها بصوتٍ عالٍ بدل أن تمرّ)، فسُحبت `JPR-CERT-2026-00001` **من الواجهة** لا
بتحديثٍ مباشر — فمُشِيت المحطّة، وأُثبت أن الحكم يُدين: وُجِّهت إلى شهادةٍ سارية فسقطت
بسطرين («عبارةٌ مشترطة غائبة» و«ممنوعة حاضرة») وخرجت بالرمز ١، والتشغيل النظيف بالصفر.

**وقاعدةُ الـQR أخطأت مرّتين قبل أن تصحّ.** اشترطت `https://` على كل رمز فأدانت رمز
**الفاتورة الضريبية** — وهو `TLV` بترميز base64 بحكم مواصفته. ثم صنّفت بـ«هل تصرّح الوثيقة
بـ`data-verify-url`؟» فأدانت **ورقات الملصقات الثلاث** — تحمل روابط ولا تصرّح بها. الصواب
التصنيف **بالمضمون**: رابطٌ إلى مضيفنا، أو `TLV` يبدأ بوسم البائع. وأُثبتت القاعدة بستّ
حمولات صناعية: مضيفٌ غريب ووسمٌ خطأ ونصٌّ عاديّ أُدينت، والثلاثُ الصحيحة مرّت.

**والمقيس النهائي: ١٧ وثيقة · لا عطب.** سجلّ الجسّة ٢٠٩٫٩مم في صفحة · الفاتورة الضريبية
٢١٠٫٢مم ورمزُها `TLV` سليم عند ٣٣٫٧مم · ملصقات المعاملات ١٥٫١مم · وبوّابة طباعة الاعتماد
مرّت على بناءٍ جديد.

---

## 2026-08-26 — «التقارير طفولية»: قِيست، فبانت ثلاثة أسباب · وشاهدٌ مستقلٌّ على الأرقام

حكمُ المستخدم: «مازالت التقارير تحتاج للعمل عليها أكثر او انها طفولية»، ومعه طلبٌ صريح:
«اول صفحة تخليها زي ال pdf اللي هو ارسله لنا».

**المسطرة أوّلًا — `python scripts/compare-owner-paper.py`.** تقرأ ورقتَي المالك الصادرتَين
وورقتَينا المقابلتَين وتطبع الفرق: صفحات · عرض ورقة · عرض جدول · ارتفاع صفّ · أوّل نصّ
وآخره · خطوط أفقية ورأسية · **ترتيب الأعمدة**. هدفٌ لا يُطبع هدفٌ يُدّعى بلوغه.

**ما بانت به (وما بطَل من ظنّي):**

| | ورقته | ورقتنا (قبل) | بعد |
|---|---|---|---|
| ارتفاع الصفّ | 5.5مم | **9.8مم** | 6.1مم |
| بداية الإطار | 36.0مم | **52.9مم** | ‎— (سطرٌ واحد بدل عنوانٍ وسطرٍ وفراغ) |
| اتّجاه الكشف | يسار←يمين، النقاط 1·2·3 | **مرآة**، تُطبع 3·2·1 | يسار←يمين |
| الخانات العشرية | `4.0` · `1.80` · `97.0` | **`4` · `1.8` · `97`** | كورقته |
| صفحات (الكثافة) | 1 | **3** | 2 (كشف + ملحق) |

وادّعاءٌ قلتُه ثم أبطلتُه بالقياس: «شبكتنا نصفُ شبكته» **غير صحيح** — قرأتُ الصفحة
الأولى من ثلاث. على كل الصفحات: خطوطنا الأفقية ٩٠ مقابل ٨١ والرأسية ٢٥ مقابل ٢٣.
فرقُ الخطوط **ناتجٌ** عن ارتفاع الصفّ لا سببٌ مستقلّ. الرافعة كانت واحدة.

**والتخطيط:** التواقيع انتقلت إلى ذيل الصفحة الأولى كورقته، وما يوجبه `ISO 17025 §7.8.2.1`
انتقل إلى **ملحقٍ مُعنون** بعد كسرٍ صريح. ثم يتيمةٌ ولّدها الإصلاح: كتلةُ «تذييل+رمز+نهاية»
٤٠مم لم تجد ٢٨مم في ذيل الملحق فقفزت وحدها إلى صفحةٍ ثالثة فيها ٢٢ عنصرًا كلُّها ترويسة
وتذييل. الرمز ضُمّ إلى صفّ التواقيع — موضعُ **ختمه** على ورقته — فزال الطول أصلًا.

**وكسرٌ سبّبه الإصلاح نفسه:** `dir="ltr"` وُضع على إطار قرص التحميل، وإطارُه يُغلق **قبل**
جداول المراحل. فخرجت ورقةٌ ترويستُها LTR وجدولُ تحميلها مرآة: ترتيبُ أعمدته معكوسًا
حرفًا بحرف. **ولا مقياسَ عندنا كان يراه** — العرض سليم والصفحات مقبولة والصفّ مقبول.
فأُضيف فحصُ ترتيب الأعمدة إلى المسطرة.

### ثم عيبٌ ليس تخطيطًا: صفرٌ صامت يرفع كلّ كثافة بروكتور

`mold_mass_g: z.number().nonnegative().default(0)`، والواجهة تكتب `num(moldMass) ?? 0`.
خانةٌ يتركها الفنيّ فارغة تصير صفرًا **بلا كلمة**، فيُحسب وزنُ القالب تربةً: ρt أعلى،
ρd أعلى، MDD أعلى، **وكلُّ نسبة دكٍّ حقليّة تشير إلى هذا البروكتور أعلى**. مقيسًا:
`6178/946 = 6.531` بدل `2.038` — ثلاثةُ أضعاف، تمرّ بلا إنذار. وهي علّة إكسل الكحيلي
نفسها بثوبٍ آخر.

قِيس في الإنتاج: سجلّا بروكتور، **كلاهما** بلا وزن قالبٍ صحيح (واحدٌ غائب وواحدٌ صفر).
كلاهما اصطناعيّ (`performed_date` فارغ) ولا شهادة تستند إليهما — فلا بيانات مختبرٍ
حقيقية فسدت، لكنّ الثقب كان سيبتلع أوّل بروكتور يُدخله حمزة. الحقل صار موجبًا مطلوبًا،
والواجهة كفّت عن التحويل الصامت، وخمسةُ اختبارات تُثبت الرفض وأن السليم لا يُدان.

ومعه صمتان آخران: `runTestCalc` يردّ `error` مفصَّلًا وكانت الصفحة تطبع «لا توجد نتائج
محسوبة» وترميه؛ وقاعدةُ «آخر صفحة يتيمة» في `verify-final-round.py` تبحث عن
`END OF REPORT` حرفيًّا بينما `tracking-[0.3em]` يُخرجها `E N D  O F  R E P O R T`
والعربية بترتيبٍ بصريّ معكوس — **مرّت شهورًا** لأن صفحة الذيل كانت تحمل أسماء الموقّعين
أيضًا، ولم يظهر عماها إلا حين انتقلت التواقيع إلى الصفحة الأولى.

### شاهدٌ مستقلّ على الأرقام — `npx tsx scripts/cross-check-external/run.mts`

اختباراتنا تُثبت أن الشيفرة تفعل ما كُتبت لتفعله، لا أن الصيغة صحيحة. فحزمة **`geotech`
على CRAN** (Elmy & Kaklamanos، GPL-3، بلغة R) تُنزَّل و**تُشغَّل** على الحالات نفسها —
لا تُنقَل شيفرتُها، لأن «نقلتُ شيفرتَهم فوافقت شيفرتي» شهادةٌ على نقلي.

**١٥ متّفقة · ٢ مختلفة · ٠ لم تُحسب.** المتّفق: `N60` و`(N1)60` في أربع حالات، و`D10`
و`D30` و`D60` و`Cu` و`Cc`، و`LL` و`PI`. والمختلفان جذرُهما واحد: `C_R` عند حدّ الجدول
بالضبط — Youd et al. (2001) يعطي **نطاقات** ونحن نطبّقها كما نُشرت، والحزمة تُدخل قيمًا
وسيطة عند الحدّ (اجتهادُ مؤلّف لا نصُّ جدول). و`C_N` غير مسقوف عندهم ونحن نسقفه عند 1.7.

⚠️ **الاتّفاق شاهدٌ لا سلطة**: لا يرقّي `N60` و`(N1)60` من Tier B — التصحيحات ليست في
`ASTM D1586`، والترقية بمصدرٍ أوّليّ وحده. (`feedback-formula-trust-model`)

**الحالة:** `gate:fast` ٥٠٤ اختبارًا / ٤٩ ملفًّا · ١٧ وثيقة مُصيَّرة بلا عطب · المسطرة
خضراء بأربعة مقاييس · الإنتاج على `c9c30d7` · المرفقان وصورتا المقارنة مولَّدتان من
النشرة الحيّة. **`_review/MESSAGE-TO-HAMZA.md` ما زال غير مُرسَل.**

---

## 2026-08-27 — معادلات إكسل حيّة · شاهدان جديدان · بيئة VS Code

**١) خطأ Vitest عند بدء VS Code — مُصلَح من جذره.**
`ERR_REQUIRE_ESM` على `std-env`. السبب المقيس: إضافة Vitest تُشغّل
`C:\Program Files\nodejs\node.exe` وكان **22.11.0** — أقدمَ من 22.12.0 التي أباحت
`require(ESM)`. والطرفيّة تُشغّل 24.16.0 من مسارٍ آخر، فالبوابة خضراء والإضافة حمراء.
رُقّي مسارُ النظام إلى **24.19.0** وتُحقّق أنّ `require('vitest/config')` صار يمرّ به.
وأُضيف `engines.node: ">=22.12"` توثيقًا. ⚠️ **يلزم إعادة تحميل نافذة VS Code** ليُعاد
تشغيل مضيف الإضافات على النسخة الجديدة.

**٢) ورقة «الحسابات» — معادلات حيّة (طلب حمزة المفتوح).**
`src/lib/tests/xlsx-formulas.ts` + `xlsx-formula-writer.ts`. سلسلة الحساب كاملةً
معادلاتٍ في التصدير لستّ وحدات: الرطوبة · الكثافة الحقلية · بروكتور · أتربرغ ·
قرص التحميل · التحليل المنخلي. والكاتبُ **نسخةٌ واحدة** يشترك فيها التصدير والشاهد.

**٣) شاهدٌ ثانٍ: `npm run cross-check:excel`.**
يبني الورقة من حالاتٍ معلومة الجواب (منها كشف الكحيلي الحقيقي)، ويُشغّل
**Microsoft Excel** (COM) ثم **LibreOffice Calc** ليعيدا الحساب، ثم يقارن.
النتيجة: **١٩ اتّفاقًا · ٠ اختلاف · ٠ لم يُحسب** في كلا المحرّكين.
- ‏لا تُكتب قيمةٌ مخزَّنة مع أيّ معادلة — وإلّا قرأ الشاهدُ رقمَنا فوافق نفسَه.
- ‏**ضبطٌ سالب**: يُحقن عيبُ إكسل المختبر (ρd = ρt) ويُشترط أن يُكشف. كُشف في المحرّكين.
- ‏ما رصده أوّلَ تشغيل: `LINEST(y,x^{1,2})` تعطي `#VALUE!` بلا إدخالٍ مصفوفيّ — خمسُ
  خلايا خطأ كانت ستخرج للمالك. أُصلحت بصفَّي انحدارٍ متجاورين.

**٣ب) ثلاثةُ عيوبٍ كشفها الشاهد في عملي (بعد أوّل تقرير):**
- ‏**ورقة قرص التحميل كانت `null` بصمت** — خُمِّنت مفاتيح الملخّص (`stages`) والصحيح
  `curve`. أي أن تصدير الاختبار الذي اختاره حمزة أوّلًا خرج بلا معادلةٍ واحدة.
- ‏**الشاهد كان يقرأ الصفر عدمًا** — محلّل ExcelJS يُسقط `result` عند القيمة صفر، فصار
  ‏القارئ يقرأ XML الورقة مباشرة ويفرّق `<v>0</v>` عن غياب `<v>`.
- ‏**صيغة CBR كانت انحدارًا لا استيفاءً** — `FORECAST` على كل النقاط أعطت ٤٢٫١٪ بدل ٤٥٫٠٪.
  ‏صارت MATCH+OFFSET على الزوج المحيط بـ2.54.
‏وأُضيفت ورقتا CBR والتحليل الكيميائي. **الحصيلة: ٣٣ اتّفاقًا · ٠ اختلاف · ٠ بلا قيمة**
‏في المحرّكين، على **٨ من ٩ وحدات** (تبقّى SPT وحده — تصحيحاته Tier B أصلًا).
‏والحالات صارت مصدرًا واحدًا (`xlsx-formulas.cases.ts`) يشترك فيه الشاهد والاختبار.

**٤) حال البوابات في هذه الجولة:**
- `gate:fast` ✅ — **٥٢٩ اختبارًا / ٥٠ ملفًا**، tsc + eslint + build نظيفة.
- `npm run e2e:staging` ✅ — **٣٠ ناجحًا · ٤ متخطّاة بسببٍ معلن** (البيئة القابلة لإعادة
  البناء لا تحوي سجلَّي المقارنة الإنتاجيَّين) · مدّة ٤٫٧ دقيقة.
- `npm run cross-check` (geotech/R) ✅ — ١٥ اتّفاقًا · اختلافان مفسَّران (بلا تغيير).
- `node scripts/a11y-sweep.mjs` ✅ — ٥٦ محطة · ٩ حوارات · ٩٦٧ عنصرًا · **٠ مخالفة**.
  (‏تشغيلٌ أوّل فشل بمهلةٍ على الدخول وقد كان يعمل بالتوازي مع الشاهد؛ منفردًا نظيف.)
- ‏الإنتاج: `/api/health` = 200، القاعدة متّصلة.

---

## 2026-08-27 (ب) — نظرتُ إل المخطّطات بعيني، فسقط ثلاثةُ عيوبٍ لم يرها ٥٢٩ اختبارًا

**كيف وُجدت.** لم يجدها grep ولا اختبار ولا تدقيق. صدّرتُ مخطّطات الفحوص التسعة صورًا
PNG وفتحتُها. الاختبارات كلُّها تقرأ **أرقامًا أو نصَّ DOM**؛ ولا واحدَ منها ينظر إل **صورة**.

| العيب | ما كان يراه العميل | الحال |
|---|---|---|
| خطّ المخطّطات المُصدَّرة | عربيةٌ **مربّعاتٌ سوداء** على Linux، وحروفٌ مفكَّكة على ويندوز | Cairo محزومٌ ومُتحقَّقٌ من حزمه في `*.nft.json` |
| سجلّ المخطّطات مكتوبٌ ٣ مرّات | ٤ مخطّطاتٍ مكتوبةٍ **لا تُرى إطلاقًا** | مصدرٌ واحد + حارسُ `Record<TestKey,…>` |
| قائمةٌ فارغة تُطبع فراغًا | كتلةُ «رسم بياني» بلا شيءٍ ولا كلمة | غيابٌ معلَّلٌ مكتوب |

**الأثر محدود ومعروف:** لا يوجد على الإنتاج تقريرٌ معتمدٌ بعد (موثّقٌ في
`printed-report.test.ts`) ⇒ **لم يستلم أيُّ عميلٍ مخطّطًا معطوبًا.** أُصلح قبل أوّل تسليم.

**المخطّطات: ٦ تُرسم ← ١١.** الجديد: نسبة الدك لكل نقطة مقابل الحدّ (تُظهر عيبَ إكسل
المختبر بصريًّا: ٩٢٫٩٪ حمراءُ تحت خطّ الـ٩٥)، نافذةُ الرطوبة، فئةُ التعرّض الكبريتي
لوغاريتميًّا، ومقطعُ SPT وKs وزمنُ الهبوط (كانت مكتوبةً وغيرَ موصولة).

**قرارٌ مُعلن:** محتوى الرطوبة يبقى **بلا مخطّط**. مخرَجُه رقمٌ واحد بمكرَّراتٍ للتكرارية،
ورسمُ أعمدةٍ لمكرَّراتِ العيّنة نفسها زخرفةٌ تُوهم بمعنًى غير موجود. السبب مكتوبٌ في
`NO_CHART_REASON` ويشترط الاختبارُ وجودَه.

**سؤال حمزة [74] «هل مسموح تكريب أشاير العمدان؟» — أُجيب من مصدرٍ أوّليّ:**
`SBC 304-AR-2024` §10-7-4: الميل ≤ **1:6**؛ و**يُمنع** الثني عند انزياحٍ ≥ **75 مم**،
وتلزم **أشاير منفصلة** موصولةٌ بالتداخل. (الاستخراج يقلب الأرقام بانتظام — `31`=١٣
الأساسات، `61`=١٦ الوصلات — فالباب `01` هو ١٠ الأعمدة، و«٥٧ مم» هي ٧٥ مم.)

**بوابات:** `gate:fast` ✅ ٥٦٢ اختبارًا / ٥٢ ملفًا · شاهد إكسل ✅ ٣٣ اتّفاقًا · ٠ اختلاف
في محرّكين · `/api/health` يردّ `chart_font` الآن.

**عائق مفتوح:** توكن GitHub (`gho_`, نطاقات repo+workflow) طُبع بقيمته في سجلّ الجلسة
بخطأ منّي — يحتاج إبطالًا يدويًّا من المالك.


---

## 2026-08-27 (ج) — أكثرُ من مواصفةٍ لعيّنةٍ واحدة، وحدٌّ **مقيسٌ على الورق** لا مُختار

**ما بُني (مطابقةً لـGeoSystem).** كشفُ التدرّج كان يقبل **مغلَّفَ مواصفةٍ واحدًا**. وفي
العمل الحقيقيّ تُقارَن عيّنةُ الردم الواحدة بأكثر من مواصفة (وزارة النقل للطبقة الأساس،
والاستشاري، وأرامكو). فكان الفنيّ يُعيد إدخال الاختبار كلّه لكلّ مواصفة، فيصير للعيّنة
الواحدة **سجلّان يختلفان في الحكم** — وهو أسوأ ما يقع في سجلّ مختبر.

الآن: مغلَّفاتٌ متعدّدة في الحاسبة، ومنحنًى يرسمها كلَّها بألوانٍ وأنماطٍ متمايزة، وعمودُ
حدودٍ لكلٍّ منها في **الوثيقة الرسمية**، وبوابةٌ تسمّي المغلَّف الراسب بالاسم. والعيّنة لا
تُعدّ مطابقة إلّا إذا طابقت **كلَّ** المغلَّفات. والشكلُ القديم (`spec_envelope`) يبقى
مقروءًا ويحمل المغلَّف الأوّل، ومعرّفُ البوابة يبقى `spec_envelope` عند مغلَّفٍ واحد —
فلا يُيتَّم فحصٌ محفوظ ولا مقارنةٌ قائمة على المعرّف.

**الحدُّ أربعة — والرقمُ مقيس.** `npm run check:sieve-print` يرسم الكشف في كروم بوسيط
الطباعة ويقيسه على عرض A4 المطبوع (١٨٦مم = ٢١٠ ناقص هامشَي ١٢):

| المغلَّفات | ١ | ٢ | ٣ | ٤ | ٥ | ٦ |
|---|---|---|---|---|---|---|
| العرض الطبيعيّ (مم) | ١٥٥ | ١٧٦ | ١٩٧ | ٢١٨ | ٢٤٠ | ٢٦١ |
| رأسُ العمود | سطر | سطر | سطران | سطران | ٤ أسطر | ٥ أسطر |
| خليّةُ البيانات | سطر | سطر | سطر | سطر | سطر | **سطران** |

الجدولُ **لا يخرج** عن الورقة في أيّ حالة (يُضغط ويلفّ)، فليس هنا تكرارٌ لعطب الـ٢١٧مم.
لكنّه يتردّى، والحدُّ الذي يبقى فيه كلُّ رقمٍ في سطرٍ ورأسُ العمود سطرين هو **أربعة**.
والسكربتُ يرسب فوقه — فالحدُّ يبقى رقمًا يُعاد قياسه لا رقمًا يُتوارَث.

**عيبٌ كشفته الصورة (والاختبارات عمياءُ عنه).** بأربعة مغلَّفاتٍ صار للمنحنى تسعةُ بنودِ
إيضاح. و`ssrNormalize` كانت تقدّر عرض البند بثابتٍ ١٩٠ بكسل ومكتوبٌ بجانبه أنه «متحفّظ»
— **وليس كذلك**: بندٌ اسمه «حد أعلى — MOT Base Course Class A» يقارب ٣٠٠ بكسل، فرُصَّ
بندان في مكان الأربعة، ونزلَ سطران من الإيضاح **داخل** اللوحة فوق المنحنى وفوق خطوط
D10/D30/D60. رأيتُه في PNG، لا في اختبار.

الإصلاح ليس تقديرًا أفضل بل **ترك التقدير**: يُرسَم المخطّط مرّة، ويُقرأ من الـSVG
الموضعُ الحقيقيّ لآخر بندٍ رسمته echarts، ثم يُعاد الرسمُ بلوحةٍ تبدأ تحته. وهذا يسري
على **كلّ** مخطّط، لا على التدرّج وحده. ومعه اختبارٌ هندسيّ جديد (`chart-legend-fit`)
يقيس المسافة من الـSVG، ومُثبَتٌ أنه يكشف: بتعطيل القياس يرسب عند أربعة مغلَّفات.

**البوابات:** `cross-check:excel` ✅ ٣٣ اتّفاقًا · ٠ اختلاف — في **ثلاثة** محرّكات
(Microsoft Excel · LibreOffice · محرّكنا)، وكلٌّ منها يكشف عيبَ إكسل المختبر المحقون.


---

## 2026-08-27 (د) — النصف الغائب من طلبَي حمزة عبر واتساب

**راجعتُ الطلبات الاثنين والعشرين بندًا بندًا في الكود** (لا من الذاكرة)، فسقط منها اثنان
كانا يُحسبان مكتملَين:

### ١ · «التقرير يتولّد من البيانات المرفوعة من الموقع»

كان في النظام **نصفُ** المستورد: قالبٌ يُنزَّل (`/api/templates/field-data`) ومحوِّلٌ من
صفوفٍ إلى `raw_inputs` (`to-raw.ts`) — وبينهما فجوة: **لا شيء يقرأ الملفّ العائد**. فبقي
الفنيّ يُعيد إدخال كلّ رقمٍ بيده، وهو عينُ العمل الذي طُلب إلغاؤه. وكلُّ اختبارٍ أخضر،
لأنّ ما كان يُختبَر شكلٌ **يُفترض** أنّ الملفّ عليه لا الملفّ نفسه.

الآن: `read-xlsx` ← `parse` ← معاينة ← إنشاء. وقراراتٌ ثلاثة:
- **العمود يُعرف بمفتاحه الآليّ** المكتوب في الصفّ الرمادي داخل الملفّ، لا بموضعه ولا
  بعنوانه العربي. فللفنيّ أن يعيد ترتيب الأعمدة أو يترجمها ويبقى الاستيراد صحيحًا.
- **معاينةٌ قبل الكتابة.** عمودٌ مُزاح يُنشئ عشرين فحصًا خاطئًا في سجلّ مختبر، وحذفُها
  بعدُ ليس كعدم إنشائها — الأثرُ يبقى في التدقيق.
- **صفُّ المثال لا يُستورد.** استيرادُه يخلق قياسًا لم يقع؛ يُعدّ ويُقال كم صفًّا تُخطِّي.
  و**قالبٌ نُزِّل ولم يُعبَّأ يستورد صفرًا** — اختبارٌ قائم.
- **الفحص يُنشأ «قيد التنفيذ»** لا «مكتمل»: القالب لا يحمل تاريخ تنفيذ، ولا يُختلق.

وأُخرج بناءُ المصنَّف من مسار التنزيل إلى `lib/field-import/workbook.ts` ليقرأ الاختبارُ
**نفس** الملفّ الذي يصل الفنيّ — فصار اختبار الذهاب والعودة حقيقيًّا. ومعه رحلةٌ كاملة
في Playwright بعرض ٣٩٠ بكسل: من `/tests` إلى فحصٍ محسوبٍ مفتوح.

### ٢ · «مبلغ العميل يظهر للمحاسب فقط + عدد الأقساط»

الفواتيرُ والدفعاتُ والأقساط كانت مبنيّة، لكن **ما اتُّفق عليه مع العميل** لا مكان له —
فيعرف المحاسبُ ما فُوتِر ولا يعرف ما بقي من العقد.

`client_agreements` **جدولٌ مستقلّ لا عمودٌ في `clients`**: «للمحاسب فقط» شرطُ **وصول**
لا شرطُ عرض، وSupabase يشغّل الجميع بدور `authenticated` واحد فامتيازُ عمودٍ لا يفرّق بين
محاسبٍ وفنّي. أمّا صفوفُ جدولٍ فتُحكَم بـRLS على `has_permission('finance.view')`.

**مُثبَتٌ بالانتحال على الإنتاج** (قراءةٌ فقط): بادّعاء موظّفٍ فنّيّ ⇐ `finance.view=false`
و`tests.enter=true` (فالجلسةُ صالحةٌ والحجبُ مقصود)؛ بادّعاء محاسب ⇐ `true`.

### ٣ · وما وجدته وأنا أتحقّق

- **خانات المعادلات في ملفّ إكسل لم تكن مقفلة** — وهو طلبٌ صريح («خانات المعادلات مقفلة»).
  بلا القفل يكتب فنيٌّ رقمًا فوق خليّةٍ محسوبة فيصير في الملفّ رقمٌ لا معادلةَ وراءه، ثم
  يُنقَل كأنّه محسوب. الآن مقفلة وخاناتُ القياس وحدها مفتوحة — **مُثبَتٌ في XML الملفّ**
  بعد الكتابة والقراءة، لا بقراءة المكتبة لنفسها.
- **لوحة التحكّم على الهاتف:** مخطّطُ التوزيع كان وسيلةَ إيضاحٍ تقول «1/5» بسهمين، فيرى
  الفنيّ نوعين من تسعة، وبقيّةُ البنود تُرسَم خارج الشاشة فيقصّها `body{overflow-x:hidden}`
  (قِيس التجاوز: **٦٦٠ بكسل**، و`scrollWidth` يقول ٣٩٠ فيُطمئن كذبًا). صار بعرضٍ ضيّق
  **أعمدةً أفقية** واسمُ النوع على المحور — تسعةٌ تُقرأ دفعةً واحدة بلا وسيلة إيضاح أصلًا.
  والمؤشّرات الأربعة صارت بطاقتين في الصفّ بدل واحدة.

**بوابات:** `gate:fast` ✅ ٦٢٤ اختبارًا / ٥٥ ملفًا · e2e رفع ورقة الحقل ✅ على staging ·
هجرة `0033` مطبَّقة على staging والإنتاج.

**وسجلُّ حالةٍ دائم في `_review/MESSAGE-TO-HAMZA.md`:** الطلبات الاثنان والعشرون بحالتها
ودليلها · ما أحتاجه ومِمَّن · ما هو واقف وعلى ماذا (بأسعار المواصفات المدفوعة الحقيقية).

---

## 2026-08-28 (أ) — قالبُ الحقل يغطّي ستّة فحوص، والمثالُ صار حجّةً على نفسه

**ثلاثُ أوراقٍ مضافة:** التدرّج الحبيبي · حدود أتربرغ · CBR. والمصنَّفُ الواحد يحمل ما
عمِله الفنيّ في يومه، فرفعةٌ واحدة تُنشئ **ثلاثةَ فحوصٍ محسوبة** بعيّناتها — مُثبَتٌ
بمسير إنسانٍ كامل بعرض ٣٩٠ بكسل على staging، وبكشف CBR مطبوعٍ فُتح ونُظر فيه.

### ما لزم بناؤه للأوراق الثلاث

- **ورقةٌ تُغذّي مصفوفتين** (`rowSplit`): تجاربُ حدّ السيولة وحدّ اللدونة في جدولٍ واحد
  كورقة المختبر، يفرزهما عمود «نوع التجربة». وجدولان منفصلان في ورقةٍ واحدة يكسران قاعدة
  «صفٌّ لكلّ قراءة» التي يقوم عليها القارئ كلُّه.
- **نوعُ العمود صريحًا** (`type`) بدل استنتاجه من الوحدة واللاحقة: الاستنتاجُ يكفي أعمدةَ
  الأوزان ويسقط عند `blows` (رقمٌ بلا وحدة) وعند `soaked` (نعم/لا). وسقوطُه لا يُعطِّل
  شيئًا ظاهرًا — يمرّ الرقمُ نصًّا فيرفضه المخطّط برسالةٍ عن «نوعٍ غير متوقَّع» لا يفهم
  الفنيّ سببها.

### وثلاثةُ عيوبٍ ظهرت أثناء البناء

1. **قارئُ الأوراق كان يأخذ أوّل قالبٍ ينجح لا أفضلَه.** أعمدةُ العلبة الثلاثة
   (`m_c`/`m_cws`/`m_cs`) تتكرّر في الرطوبة وبروكتور وأتربرغ، فورقةُ حدود أتربرغ يعيد
   الفنيّ تسميتها كانت **تُقرأ رطوبةً** ويُنشأ لها فحصٌ من نوعٍ آخر — بلا خطأ ولا إنذار.
   صار الترجيحُ بعدد الأعمدة المتطابقة (أتربرغ ٥ · الرطوبة ٣). واختبارُه أُثبت أنه يكشف:
   أُعيد السلوكُ القديم فسقط، ثمّ رُدّ.
2. **«مغمورة؟» فارغةً كانت تُطبَع واقعةً.** `soaked` افتراضُه `false`، و`false` يخرج على
   الكشف نصًّا «UNSOAKED / غير مغمورة». فخانةٌ نُسيت في ورقةِ عيّنةٍ مغمورةٍ تُصدِر وثيقةً
   تقول عن العيّنة ما لم يقع — وهو عكسُ قاعدتنا: الحقلُ الناقص يُحذف ولا يُملأ بقيمة.
   فما كان فراغُه ادّعاءً مطبوعًا صار يُرفَض ويُسأل عنه بالاسم (`mustBeAnswered`). وليست
   عامّةً على كلّ حقلٍ ذي افتراض: `piston_area_mm2` و`specimen_height_mm` ثوابتُ معيار،
   وفرضُ الإجابة عليها احتكاكٌ بلا مقابل.
3. **ادّعاءٌ عامٌّ في الكود لا يصدق على كلّ ما يشمله:** «الأمثلة ليست مخترعة» — صحيحٌ في
   الكثافة الحقلية والرطوبة (قراءات كشف الكحيلي) **وغيرُ صحيحٍ في بروكتور**. صار لكلّ
   ورقةٍ `exampleSource` **يُطبع في الورقة نفسها**، ومن لا مصدر له يقول ذلك صراحةً.

### والمثالُ صار اختبارًا

أمثلةُ الأوراق الثلاث **مسائلُ منشورةٌ جوابها معلوم** — وهي نفسها التي تُثبت بها اختباراتُ
الوحدات صحّةَ حسابها: Memphis للتدرّج (Cu = 2.94 · Cc = 1.21) · مسألة `D4318` للحدود
(LL = 35 · PL = 22 · PI = 13) · مسألة `D1883` لـCBR (45.0٪ و40.0٪ وانتفاخ 2.0٪). ويُختبَر
أنّ **الأرقام المطبوعة في الملفّ** تُخرج الجواب المكتوب تحتها — فالادّعاءُ الذي يصل المختبر
مُحاسَبٌ عليه كما تُحاسَب أيّ صيغة، وصار المثالُ في يد الفنيّ تجربةً يتحقّق بها منّا.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٣٥ اختبارًا / ٥٦ ملفًا** · `next build` ✅ ·
e2e على staging ✅ (رحلتان: ورقةٌ واحدة · ومصنَّفٌ بثلاث أوراق مع ورقةٍ مرفوضةٍ بسببها المكتوب).

---

## 2026-08-28 (ب) — قرصُ التحميل يكمل قالبَ الحقل، وعيبٌ ظهر بالنظر إلى كشفٍ مطبوع

**ورقةُ قرص التحميل** — آخرُ أوراق الحقل، والوحيدةُ التي **بين أيدينا ورقتُها الأصلية من
حمزة**. وصفُّها **فترةٌ زمنية لا مرحلة**: مرحلةُ تحميلٍ واحدة تحتها قراءاتُ 0:30 و1:00
و2:00 و3:00 و6:00 على عدّادَي هبوط، تُجمَع برقم المرحلة (`rowNest`)، وهبوطُها متوسّطُ
عدّاداتها في **آخر** فترة — القراءة المستقرّة. وتسطيحُها صفًّا لكلّ مرحلة كان يفقد الزمن
كلَّه، وعليه يقوم حكمُ الكشف. وشوطُ الرفع في الجدول نفسه بعمود «الشوط» كما في الورقة.

**ومثالُها كشفُهم هم:** `JHDPRO-26-7-004` (علي العمري — 13/7/2026). وجوابُه **المطبوع على
ورقتهم** — هبوط 8.90 مم عند 41.7 ك.ن ومعامل ردّ الفعل K = 66318 ك.ن/م³ — يخرج من القالب
كما هو، ويُختبَر. فإن اختلف حسابُنا عن ورقتهم ظهر عندنا قبل أن يظهر عندهم.

### العيب: كتلةُ «بيانات الكشف» كانت تُستورد بقيم المثال

ظهر **بالنظر إلى كشفٍ مطبوع** بعد استيرادٍ ناجح: قرأتُ في ترويسته «LOCATION: اكتب موقع
نقطة الفحص هنا» — وهي عبارةُ المثال. فتتبّعتُه: صفُّ المثال لا يُستورد، والقاعدة كانت
مطبَّقةً على **صفوف الجدول وحدها**؛ أمّا كتلةُ بيانات الكشف فتُقرأ كما هي.

وأثرُه في الكثافة الحقلية ليس تجميليًّا: من كتب قراءاته ولم يلمس الكتلة كان يستورد
**الكثافة الجافة القصوى 1.80 ونسبة الدك المطلوبة 95٪** من مثالٍ لا من بروكتور — وعليهما
**وحدهما** يقوم حكمُ «مطابق / غير مطابق». وهو عينُ عيب قالب إكسل الذي وجدناه في كشفهم
المُصدَر، بيدٍ أخرى.

**والحكمُ على درجتين عمدًا:** الكتلةُ كلُّها بقيم المثال ⇒ **تُرفض الورقة** (نسيانٌ لا
مصادفة). خانةٌ أو اثنتان ⇒ **تُقالان بالاسم في المعاينة ولا تُحذفان** — فحذفُ ما يوافق
المثالَ يمحو قيمًا صحيحة.

**و«ضبطُ جهازٍ» لا يُنبَّه عليه** (`standardSetting`): لوحةُ قرص التحميل 0.30 م دائرية
بعدّادَين في كلّ فحصٍ يجرونه، والمكبسُ 1935 مم² في كلّ CBR. فلو نُبِّه عليها لصرخ التنبيهُ
في **كلّ** استيرادٍ صحيح — وحين يصرخ دائمًا لا يُقرأ حين يُسمّي «الكثافة الجافة القصوى»،
وهي وحدها ما وُضع لأجله. أمّا حكمُ «لم تُمَسّ الكتلة» فيَعُدّ كلَّ خانةٍ بما فيها الضبط.

### ومعه ثلاثةٌ أصغر

- **إنذارُ الانتفاخ في CBR:** عيّنةٌ مغمورةٌ بلا تغيّر ارتفاعٍ مسجَّل تُخرج كشفًا يقول
  «SOAKED / مغمورة» ولا يذكر انتفاخًا — فيُقرأ «مغمورةٌ ولم تنتفخ» لا «لم يُقَس». إنذارٌ
  لا خطأ: الفنيّ قد يستورد قبل أن يُدوّن، والمهندسُ المعتمِد يراه قبل أن يوقّع.
- **«6:00» ليست تاريخًا:** من يكتبها في خانةٍ عامّة يُخزّنها إكسل **وقتًا** على يومه
  الصفريّ 1899-12-30، فكانت ستُقرأ «1899-12-30» وتُطبع كذلك في جدول الفترات. الآن أعمدةُ
  النصّ منسَّقةٌ نصًّا في القالب (فلا يحوّل إكسل ما يُكتب)، والقارئُ يردّ ما فات منه ساعةً.
- **خليّةٌ فارغةٌ داخل صفّ المثال** كانت تبقى بيضاء فيبدو الصفّ الأصفر مقطوعًا — وهو حالُ
  «عدد الطرقات» في صفوف حدّ اللدونة: فراغُها مقصود.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٤٢ اختبارًا / ٥٦ ملفًا** · `next build` ✅ ·
e2e على staging ✅ (مصنَّفٌ بأربع أوراق ⇒ أربعةُ فحوص، وورقةٌ تُرفض بسببها المكتوب).

---

## 2026-08-28 (٣) — التصنيفُ الذي يُحسَب ولا يُطبَع، والاسمُ العربيّ بترتيبٍ إنجليزيّ

`8680e5b` · `c97e8ef` — الإنتاج على `c97e8ef` (مؤكَّدٌ من `/api/health`).

### العيب الأوّل: طلبُ المالك رقم ٢٠ لم يصل الورقةَ قطّ

كنتُ سأكتفي بأن أُشغّل التصنيف في البيانة المشتركة وأطبع الكشف «لأراه» — وهي الخطوة
التي كتبتُ تعليقَها في `known-fixtures.ts`. فلمّا قرأتُ الكشفَ قبل الطباعة وجدتُ
`s(summary.uscs)`، و`s()` تُرجع `null` لأيّ **كائن**، و`summary.uscs` كائنٌ
`{ symbol, nameAr }`. فالشرطُ يسقط دائمًا، و**صفَّا التصنيف لم يُطبعا قطّ**.

وهذا حالٌ لا يظهر في أيّ اختبارٍ كان قائمًا: عشرةُ اختباراتٍ مرجعية لمحرّك التصنيف
خضراء، والحقلُ **معتمَدٌ** في جدول النتائج، وسجلُّ الكشوف يذكره — والورقةُ خالية.
ثلاثُ علاماتٍ خضراء فوق صفرِ ظهور.

**العلاج:** `sIn(v, key)` في `worksheet-kit` · الاسمُ العربيّ في الملاحظات داخل
`bdi` (الفقرة يسارية، وحقنُ عربيٍّ فيها بلا عزلٍ يُطيِّر الشرطة — كما وقع في هاتف
الترويسة) · و**شاهدٌ عامّ**: `worksheet-agrees` صار يشترط ظهورَ كلّ حقلٍ **نصّيٍّ**
معتمَد بنصّه على الكشف. أعدتُ السلوكَ القديم فسقط برسالة «المعتمد CL لا يظهر على
الكشف»، ثم رجعتُ فمرّ.

### العيب الثاني — كشفه الأوّل: «رملي طين منخفض اللدونة»

فور أن صار الاسمُ يُطبَع ظهَر أنّه عربيّةٌ مكسورة: كان يُبنى `"رملي " + name`، نقلًا
حرفيًّا لترتيب `Sandy lean clay`. والعربيّةُ تؤخّر النعت. فصار `FINE_NAME` بنيةَ
`{ head, qual }` و`fineName()` تُدخل النعتَ بين الموصوف ووصفته — فيصحّ في كلّ فرعٍ
لا في الفرع الذي نظرتُ فيه: «طين رملي منخفض اللدونة» · «طين حصوي عالي اللدونة» ·
«طَمي رملي». وصيغةُ «… مع رمل» (١٥–٣٠٪) بقيت كما كانت لأنّها سليمة.

خمسةُ شواهد، منها واحدٌ يجوب أربعَ نسبِ تدرّجٍ في أربع نقاطِ لدونة ويشترط ألّا يبدأ
اسمٌ قطّ بـ«رملي» أو «حصوي». أعدتُ الترتيبَ القديم فسقطت أربعةٌ منها.

### ونُظر في الورقة نفسها

بُنيت staging وبُذرت وطُبعت الكشوف التسعة، ثم قُصَّت منطقةُ النتائج من
`_review/worksheets/atterberg.pdf` بدقّة ٤٢٠ نقطة **ونُظر فيها**:
`USCS CLASSIFICATION = CL` · `AASHTO CLASSIFICATION = A-6(7)` · وسطرُ الملاحظات
«USCS = CL — طين رملي منخفض اللدونة · AASHTO = A-6(7) — متوسط» باتّجاهٍ سليم.
وفي الصفحة الثانية جدولُ النتائج: «تصنيف USCS — طين رملي منخفض اللدونة ⇐ CL».

### والتخطّي: كلُّ اختبارٍ يُنفَّذ في بيئةٍ ما — تُحُقِّق منه بالتشغيل

`describeShowcase` يتخطّى صفحةَ «ابدأ من هنا» على staging (لا تحوي سجلَّي المقارنة
الإنتاجيَّين)، ورحلاتُ الكتابة تتخطّى على الإنتاج. فشُغِّلت الجولتان:

| البيئة | ناجح | متخطًّى | ما نُفِّذ فيها وحدها |
|---|---|---|---|
| staging | ٣٣ | ٤ | رحلاتُ الكتابة: الاعتماد ← الشهادة ← التحقّق · الجسّة · الاتفاق · استيراد الحقل |
| الإنتاج `c97e8ef` | ٣١ | ٦ | `/start` بالأدوار الثلاثة · روابطُها كلُّها · قالبُ إكسل حقيقيّ |

فلا اختبارَ يتخطّى في **كلتيهما** — وهذا مقيسٌ لا مفترَض.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٧٩ اختبارًا / ٥٩ ملفًا** ·
`next build` ✅ · e2e staging ✅ ٣٣ · e2e إنتاج ✅ ٣١ · الكشوف التسعة ٧٩٤ بكسل =
٢١٠مم بلا فائض.

### وتكملتُها — الدليلُ من النموذج، والكاشفُ عبر مداه كلِّه

**١. «طُبِعت الورقة» لا تعني «يستطيع حمزة بلوغَها».** `classify` و`gradation` كُتبا في
`raw_inputs` من سكربت البذر، لا من النموذج. ولنا سابقةٌ في هذا بعينه: زرُّ «صورة» كان
مبنيًّا كاملًا ولا سبيل إلى الضغط عليه. فكُتبت رحلةٌ تمشي المسار الحقيقيّ بعرض ٣٩٠:
فنّيٌّ يُنشئ اختبار حدود أتربرغ، يملأ ثلاث تجاربِ سيولةٍ وتجربتَي لدونة، **يؤشّر خانة
«تصنيف التربة»** فتظهر حقولُ التدرّج (وغيابُها قبل التأشير مقيسٌ أيضًا)، يُدخل ٦٥/٣٠/٥،
يقرأ `A-6(7)` في بطاقة النتائج، ثم يفتح الكشف فيجد `USCS CLASSIFICATION` و`CL`
و«طين رملي منخفض اللدونة» — ويشترط ألّا يعود «رملي طين».

ومرّت من أوّل تشغيل، فلا تُصدَّق: عُطِّل سطرُ التأشير وحدَه فسقطت عند «التصنيف لم يظهر
في بطاقة النتائج»، ثم رجع فمرّت. فالرحلةُ تقيس النموذج لا الكشفَ وحده.

**٢. الكاشفُ الجديد كان يرى ثلثَ ما يبدو أنّه يراه.** `worksheet-guards` طابق
`summary.x` وحدَها — **٤٧ قراءةً من ٩٠** — وبقيّتُها تقرأ من عناصر الصفوف
(`iv.uscs` · `p.rd`) ومن المدخلات الخام، وهي المواضعُ نفسُها التي وقع فيها العيب.
وخُضرةٌ تُقرأ «كلُّ قراءةٍ محروسة سليمة» وتعني `summary` وحدَها هي عمى المدى في
`a11y-sweep` مرّةً أخرى، في أداةٍ كُتبت لإغلاق هذا الباب.

فوُسِّع إلى القراءات التسعين. ثم أعطى بخريطةِ أنواعٍ **واحدةٍ بالمفتاح** ثلاثةَ
إنذاراتٍ كاذبة (`uscs` سلسلةٌ في الجسّة وكائنٌ في أتربرغ، و`rc`/`n60`/`n1_60` تتّحد
بنظيراتها في خريطة `citations`). فصار النسبُ إلى الوحدة: يُقطَّع المصدر عند حدود
مكوّناته، وتُقاس أنواعُ كلّ مكوّنٍ من بيانةِ وحدته، ولا يُمشى في `citations`.
والحدُّ مكتوبٌ في رأس الملفّ: سبعةٌ من تسعة تُقاس، والكشفان الباقيان يأخذان ملخّصًا
مُنمَّطًا فيحرسهما المُصرِّف.

**٣. وسقفٌ مختارٌ بلا قياس انكسر عند أوّل رحلةٍ جديدة.** اختبارُ «اختبار معتمد ناقص
الأثر» كان يأخذ **أوّل ثمانية** روابط في `/tests`، فلمّا أنشأت الرحلةُ الجديدة اختبارًا
صارت الثمانيةُ كلُّها غيرَ معتمدة ورمى الفحص. وجارُه في الملفّ نفسه كان قد أُصلح بهذا
بعينه (`/tests?status=approved`) وكُتب سببُه في تعليق — ولم يُنقل الإصلاحُ إلى جاره.
هذا هو `fix-the-measure-not-the-component` حرفيًّا. صار الاثنان على التصفية بالحالة.

**بوابات بعدها:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٨١ اختبارًا / ٦٠ ملفًّا** ·
`next build` ✅ · e2e staging ✅ (٣٤ ناجحًا / ٤ متخطًّى — الرحلة الجديدة ضمنها).

---

## 2026-08-29 — أوّلُ شاشةٍ بعد الدخول كانت تقول صفرًا حين لا تعرف

بعد التصنيف الذي يُحسَب ولا يُطبَع، بحثتُ عن النمط نفسه في مكانٍ آخر: **قيمةٌ تُعرض بثقة
وهي ليست ما تدّعي**. فوجدتُه في لوحة التحكّم، وهو أخطر من الأوّل.

كلُّ مؤشّرٍ كان يُكتب `String(x.count ?? 0)` و`x.error` **مُهمَل**. فإن رفضت `RLS`
القراءة — سياسةٌ تُضيَّق، أو دورٌ ينقصه إذن — أو تعذّرت القاعدة لحظةً، خرجت أوّلُ شاشةٍ
بعد الدخول تقول «العملاء: ٠» و**«المبالغ المستحقة: ٠.٠٠ ر.س»**. ومدينٌ يُقرَأ مخلّصًا
ليس عيبًا تجميليًّا. وستُّ قراءاتٍ أخرى مثلُها: الرسمان يخرجان فارغَين فيُقرآن «لا فحوص»
لا «تعذّرت القراءة»، وسجلُّ النشاط يخرج خاليًا.

وهذا خرقٌ لقاعدتنا المكتوبة: **حقلٌ ناقصٌ يُحذف ولا يُملأ بقيمةٍ افتراضية.**

**الآن:** ما تعذّر يُعرض «—»، وشريطٌ أحمر يسمّي المؤشّرات التي سقطت ويحمل **رقم
الحادثة**، والخطأ يُرسَل إلى صندوق `/audit/errors`.

### وعيبان انكشفا أثناء إثباته

**١ · الحادثة كانت تصل الصندوق بسطرٍ فارغ.** استعلامُ عدٍّ بـ`head: true` لا جسمَ له،
فلا يجد `supabase-js` ما يفكّه عند الخطأ ويُخرج `{ message: "" }` وحدَها — بلا `code`
ولا `details`. (نفسُ الاستعلام بجسمٍ يُخرج `column … does not exist` كاملة، فالفراغُ
خاصّيةُ `head` لا خاصّيةُ الخطأ.) فيعلم المدير أنّ شيئًا وقع في `/dashboard` ولا يعلم
ماذا. عولج في طبقتين: `errorMessage` تنزل إلى تمثيل الكائن حين تخلو الرسالة، و
`describeDbError` تُلحق **الحالة** دائمًا — وهي وحدها ما يفصل **٤٠١/٤٠٣ منعًا بصلاحية**
(يُصلحه المدير بنقرة) عن **٤٠٠ استعلامٍ خاطئ** (عيبُ برمجة) عن **5xx عطلِ قاعدة**.

**٢ · مقياسي الأوّل كان يقيس عرضَ النافذة.** الفحصُ الجديد قرأ «السطرَ التالي للتسمية»
فسقط على الشاشة العريضة ومرّ على ٣٩٠px — التخطيط يُدرج سطرًا فارغًا في إحداهما. صار
يقرأ **أوّل سطرٍ غيرِ فارغ**.

### كيف أُثبت — بالكسر لا بالقراءة

كُسِر عمودُ استعلام العملاء عمدًا، وأُعيد البناء، ونُظر في الصفحة بعرض ٣٩٠:

- الشريط: «تعذّرت قراءة مؤشّر: **العملاء** … رقم الحادثة: `L9DB-QJNK`».
- «العملاء **—**» بينما «طلبات نشطة **1**» و«طلبات هذا الشهر **1**» أرقامٌ حقيقية.
- وفي `app_errors` صفٌّ واحد، وثلاثةُ أجيالٍ لرسالته تُقرأ متجاورة:
  `""` ⇐ `{"message":""}` ⇐ `استعلامٌ فشل بلا رسالة — الحالة 400 Bad Request`،
  ومعها `context = {status: 400, status_text: "Bad Request"}`.
- ثم أُعيد العمود فاختفى الشريط وعاد «العملاء **1**».
- والفحصُ الجديد شُغِّل على البناء المكسور فسقط برسالته، وعلى السليم فمرّ.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٨٣ اختبارًا / ٦٠ ملفًّا** ·
`next build` ✅ · e2e staging ✅.

### تصحيحٌ على نفسي: الإثباتُ كان على بناءٍ غيرِ الذي نُشر

قلتُ «أُثبت بالكسر لا بالقراءة»، وهو صحيحٌ عن البناء الذي كسرتُه — **وليس عن الكود الذي
دفعتُه**. فبعد ذلك الإثبات أعدتُ كتابة مسار الفشل كلِّه: `noteFailure` من غير متزامنة
إلى متزامنة، و`firstRef` من `let ??=` إلى قراءةٍ من مصفوفة، ومصدرُ فشلٍ ثامن
(`recent.error`). ثم شغّلتُ `tsc` و`eslint` و`gate:fast` والفحصَ الجديد — **في الحالة
السليمة وحدها**. فالمسارُ الذي هو الميزةُ كلُّها لم يُنفَّذ قطّ بصيغته المنشورة.

فأُعيد الكسرُ على الكود المنشور، **بقراءتين هذه المرّة** لا واحدة:
«تعذّرت قراءة **مؤشّرات**: العملاء · طلبات هذا الشهر … رقم الحادثة `U653-FZC7`»،
والاثنان «—» و«طلبات نشطة 1» رقمٌ حقيقيّ. والفحصُ سقط على المكسور ومرّ على السليم.

**وبعرضَين لا واحد:** ٣٩٠ و١٢٨٠. والسبب أنّي بنفسي أمسكتُ مقياسًا يقرأ عرضَ النافذة قبل
ساعة — فصفحةٌ يختلف تخطيطها بالعرض لا يكفيها نظرةٌ واحدة. على ١٢٨٠ الشريطُ يمتدّ بعرض
المحتوى، ورقمُ الحادثة يُقرأ يسارًا داخل جملةٍ عربية بلا انقلاب.

**و`Promise.all` صار `allSettled`.** كان مصيرُ اللوحة معلَّقًا على أن تبقى `reportError`
غيرَ رامية: نداءٌ واحدٌ يرفض ⇒ ترفض المجموعة ⇒ **لوحةٌ معطوبة تصير لوحةً منهارة**. وهي
عبارةُ `log.ts` عن نفسه: «مسجّلٌ يُسقط الطلب الذي كان يسجّله أسوأ من غياب السجلّ كلّه».

**e2e على الإنتاج `6dadb96`:** ٣٢ ناجحًا · ٧ متخطًّى (رحلاتُ الكتابة) — ومنها الفحصُ
الجديد نفسُه: **لا قراءةَ تفشل للمدير على الإنتاج**. ومسحُ الوصول: ٥٦ محطة · ١٠ حوارات ·
١٠٣٣ عنصرًا · لا مخالفات.

---

## 2026-08-29 (٢) — البنودُ التي كان دليلُها قراءةَ كود: ٧ و٨

صرّحتُ في الجولة السابقة بأنّ البنود ٧ و٨ و٩ دليلُها **قراءةُ كود**، وأنّ فحصَها اليوم
«تفتح بحالة ٢٠٠ ولها عنوان» — وهو الفحصُ نفسُه الذي مرّت عليه لوحةُ التحكّم المعطوبة.
فمسستُ اثنين منها. وكلاهما كان فيه عيب.

### ٧ — الترقيمُ التسلسليّ: يومُ القاعدة ليس يومَ المختبر

الشكلُ صحيح (`JPR-2026-00001`)، والعدّادُ ذرّيٌّ آمنٌ تحت التزامن. لكنّ **السنةَ واليومَ**
يُشتقّان من `now()`/`current_date`، والقاعدة تعمل بـ`UTC` والمختبر في `Asia/Riyadh` (UTC+3).
فبين ٠٠:٠٠ و٠٣:٠٠ بالرياض يكون يومُ القاعدة **أمس**:

| الموضع | الأثر |
|---|---|
| `service_requests.received_date` · `samples.received_date` | تاريخُ استلامٍ في **سلسلة الحيازة** يسبق الاستلام بيوم |
| `invoices.issue_date` | فاتورةٌ ضريبية تُصدَر ليلًا بتاريخ أمس |
| `equipment_calibration_ok(p_on default …)` | صلاحيةُ المعايرة تُحكَم على اليوم الخطأ **٣ ساعاتٍ كلَّ يوم** |
| `gen_serial_year` | ليلةَ رأس السنة: `JPR-CERT-2026-…` تصدر في ٢٠٢٧، ثم يعود الترقيم إلى `00001` ⇐ **انقطاعٌ في سجلّ الشهادات** |

وطبقةُ التطبيق كانت صحيحةً وحدَها (`riyadhTodayIso()`)، فكان «اليوم» يختلف بين الطبقتين
ثلاثَ ساعاتٍ يوميًّا. والحقولُ كلُّها **اختيارية** في النماذج، فالافتراضُ هو المسار الطبيعيّ.

**ولم يكن فرضًا:** جدولٌ مؤقّتٌ يحمل الافتراضين، وصفٌّ أُدخل في تلك اللحظة ⇒
`current_date = 2026-08-28` و`riyadh_today() = 2026-08-29`، والساعةُ ٠١:٣٩ بالرياض.
وقُرئ على الإنتاج نفسه قبل الإصلاح: `utc_today 2026-08-28` · `riyadh_today 2026-08-29`.

هجرة `0034` وضعت `public.riyadh_today()` مصدرًا واحدًا، وطُبّقت على staging **وعلى
الإنتاج**، وتُحُقِّق من الأعمدة الأربعة ومن افتراضَي الدالّتين بقراءة `information_schema`.
ولا يُعاد كتابةُ صفّ: الأثرُ على الإدخال الجديد، والقديمُ يبقى كما سُجّل.

**وشاهدٌ نصّيّ** يرفض `current_date` و`to_char(now(), …)` في أيّ هجرةٍ جديدة. وصيغتُه
الأولى **استثنت الهجرةَ المصحِّحة باسمها** (لأنّها تذكر `current_date` في تعليق)، فأعدتُ
العطبَ إلى سطرٍ حيٍّ فيها **فمرّ أخضر**. صار ينزع النصوصَ المقتبَسة بدل استثناء الملفّ،
وأُعيدت ثلاثةُ أعطابٍ مختلفة فسقط في كلٍّ منها.

### ٨ — الفاتورة كانت خارج «كل معاملة» بأطرافها الثلاثة

الجدول الذي وافق عليه المالك يسمّي ثلاثًا: «كل معاملة (طلب اختبار، تقرير، **فاتورة**)
تحصل تلقائياً على رقم تسلسلي + QR»، وله سطرٌ خاصّ: «🧾 الفواتير — QR للتحقق من صحة
الفاتورة + **بيانات الدفع**»، ويختم بـ«سجل كامل لكل من فتح أو **طبع** الوثيقة».
وكانت الفاتورة خارج الثلاثة كلِّها:

- **لا رمز:** الوثيقة تطبع `zatca_qr` وحده، وهو فارغٌ دائمًا (وZATCA خارج النطاق بأمرك)
  ⇒ فاتورةٌ تخرج للعميل بلا مربّعٍ أصلًا.
- **لا تصنيف:** بادئتُها `INV-` لا `JPR-`، فالماسحُ يردّ «كود غير معروف».
- **لا أثر:** زرُّ الطباعة بلا معرّف ⇒ وثيقةٌ ضريبية تخرج بلا سطرٍ في التدقيق.
- **ولا بيانات دفع:** المدفوعُ والمتبقّي داخل التطبيق للمحاسب، والعميلُ الذي دفع دفعةً
  يستلم ورقةً تقول الإجمالَ وكأنه لم يدفع.

الآن: `INV-\d{4}-\d+` نوعٌ سابعٌ في `classifyScanCode` يوجّه `/s/` إلى الفاتورة ·
رمزُ تتبّعٍ يُطبع **بديلًا لا مرافقًا** لرمز الزكاة (مربّعان على فاتورةٍ ضريبية يجعل
القارئ يمسح الخطأ فيظنّ أنه تحقّق من الزكاة) ومكتوبٌ تحته «تتبّع داخليّ / Internal
tracking» · `logInvoicePrintAction` بنفس حارس بقيّة الطباعات (يُتحقَّق أنّ المستدعي
يقرأ الفاتورة قبل الكتابة بعميل الإدارة) · وسطرا «المدفوع» و«المتبقّي» **حين تكون
هناك دفعة** فقط.

**ونُظر في الورقة:** `INV-2026-00004` بعد دفعةٍ جزئية — الرمزُ حاضرٌ بتسميته،
و«المدفوع 460.00» و«المتبقّي 690.00»، و**تاريخُ الإصدار 29/08/2026** — أي يوم الرياض،
فالإصلاحان يظهران على ورقةٍ واحدة.

**ورحلةٌ تمشيها كاملة** بعرض ٣٩٠: محاسبٌ يُنشئ الفاتورة، فيُتحقَّق من شكل رقمها، ثم
تُفتح ورقتُها فيُرى الرمز ويُشترط ألّا يكون بجانبه رمزُ زكاة، ثم يُمسح الرقم فيفتحها،
ثم تُطبع فيُقرأ الأثر **في سجلّ التدقيق مقيَّدًا بمعرّف هذه الفاتورة** — لا بأيّ سطرِ
طباعةٍ سابق (وهي صيغتي الأولى، وكانت ستمرّ على سطرٍ خلّفه تشغيلٌ فاشل). وعُطّل سطرُ
التسجيل وحدَه فسقطت الرحلة، ثم رجع فمرّت.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٨٧ اختبارًا / ٦١ ملفًّا** ·
`next build` ✅ · e2e staging ✅.

---

## 2026-08-29 (٣) — البند ٩، وآخرُ ما كان دليلُه قراءةَ كود

مُشيت الخمسةُ كلُّها بعرض ٣٩٠ (عملاء · موظّفون · فواتير · إشعارات · أرشيف)، وقُرئ نصُّ
كلّ صفحةٍ وعُدَّت صفوفُها وروابطُها وأخطاءُ طرفيتها. أربعةٌ منها سليمة. **والإشعارات لا.**

### سقفٌ صامتٌ في الجرس

الجرس يقرأ **١٢** ويعرض عدّادًا بالكلّ. وعلى بيئةٍ فيها **٥٤** كان صاحبُها يرى اثني عشر،
**ولا سبيل إلى البقيّة**: لا «عرض الكل»، ولا سطرَ يقول إنّ هناك بقيّة. وإشعارٌ لا يراه
صاحبُه لم يقع — وهذه هي القناة التي تصل بها المراجعاتُ والاعتمادات والأخطاء إلى الناس.
وهي القاعدة المكتوبة في `SEARCH_ID_CAP` نفسها: **حين يُبلَغ السقف يُقال**.

ومعه **خطأُ قراءةٍ مبتلَع**: `{ data }` يُقرأ و`error` يُهمَل، فعطلُ شبكةٍ أو منعٌ بـRLS
يُقرَأ **«لا إشعارات»** — جوابًا واثقًا يُنهي السؤال. نفسُ عيب لوحة التحكّم، في قناةٍ
أخرى، وقد وجدتُه لأنّي صرتُ أبحث عن الشكل لا عن الموضع.

**الآن:** صفحةُ `/notifications` بترقيمِ صفحاتٍ وتصفيةِ «غير المقروء» و«تحديد الكل
كمقروء» لا يبتلع خطأه · وذيلُ الجرس يقول «عرض الكل (٥٤) — الجرس يعرض أحدث ١٢» ويفتحها ·
وعطلُ القراءة يُقال في الموضعين.

**ونُظر في الصفحة** بعرض ٣٩٠: ٥٤ إشعارًا · ٥٤ غير مقروء · ثلاثون في الصفحة. وفيها —
مصادفةً — دليلُ إصلاح لوحة التحكّم يعمل: «خطأ جديد في النظام — `L9DB-QJNK` ·
`dashboard.clients_query_failed`: استعلامٌ فشل بلا رسالة — الحالة 400 Bad Request»،
وتحته الأقدمُ بصيغته البائدة `{"message":""}`. الفرقُ يُقرأ في المنتج نفسه.

### وإنذاران كاذبان من مقياسي أنا

- **`/notifications` ردّ ٤٠٤** في أوّل مشية — ولم يكن عيبًا في المنتج: لم تكن الصفحة
  موجودةً أصلًا ولا شيءَ يربط إليها. أنا من طلب مسارًا لا وجود له.
- **«صفحةُ الموظّفين بلا أزرارِ صفّ»** — ومقياسي كان يجمع `textContent`، وزرُّ
  الإجراءات أيقونةٌ بلا نصّ (`aria-label="إجراءات"`). وهو **عمى `a11y-sweep` نفسُه**
  الذي سبق أن كلّفنا، في مقياسٍ كتبتُه بعده.

### وفخٌّ ثالث في الفحص

الرحلةُ الجديدة سقطت عند «العنوان غير موجود» على صفحةٍ عنوانُها ظاهرٌ في لقطتها:
Radix يضع `aria-hidden` على بقيّة الصفحة ما دامت القائمة المنسدلة مفتوحة، والقائمةُ
تبقى مركَّبةً بعد التوجيه — فكلُّ استعلامٍ بالدور لا يجد شيئًا. تُعاد الصفحةُ تحميلًا
بعد التنقّل من داخل قائمة.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٨٧ اختبارًا / ٦١ ملفًّا** ·
`next build` ✅ · e2e staging ✅. وأُثبت الشاهدُ بحذف ذيل الجرس فسقط، ثم رجع فمرّ.

---

## 2026-08-29 (٤) — النصفُ الآخر من التقويم، وزرٌّ مقفولٌ خلف ميزةٍ مُطفأة

مراجعةٌ لما دفعتُه كشفت أربعة، وكلُّها من أصنافٍ سبق أن كتبتُ عنها بنفسي.

### ١ · التقويم: أصلحتُ نصفه في القاعدة وتركتُ نصفه في التطبيق

هجرة `0034` عالجت `current_date` في القاعدة. **ولوحةُ التحكّم في الملفّ الذي كنتُ أُحصّنه
تشتقّ حدودَ شهرها من ساعة الخادم**: `new Date().getMonth()` على Vercel شهرُ UTC، فبين
٠٠:٠٠ و٠٣:٠٠ من أوّل الشهر بالرياض يبدأ عدُّ «طلبات هذا الشهر» من أوّل الشهر الماضي.
و`bucket()` مثلُها: `created_at.slice(0, 7)` يضع طلبًا سُجّل ٢٢:٠٠ من آخر الشهر على
الشهر الماضي.

وبالمسح: **مهمّةُ المواعيد المجدولة** (`api/cron/deadlines`) تأخذ `today` من ساعة UTC —
فطلبٌ يستحقّ اليوم لا يُنبَّه عليه إن جرت المهمّة في تلك النافذة. وأربعةُ تواريخَ
افتراضية في نماذج العميل تأخذ ساعةَ الجهاز.

أُضيفت `riyadhMonthKey` و`riyadhMonthStartIso` إلى `utils`، وسِتَّةُ اختباراتٍ تثبّت
الحدود عند ٢٢:٣٠ UTC وعند حدّ السنة. و**شاهدٌ نصّيّ** يمنع عودةَ الصنف في `src/`
كلِّه — وصيغتُه الأولى منعت `toISOString().slice(0, 10)` مطلقًا فأعطت **إنذارين
كاذبين** (تحقّقُ صحّةِ تاريخٍ مُدخَل، وقصُّ يومٍ من تاريخٍ بُني من `riyadhTodayIso`).
والإنذارُ الكاذب يُطفئ الفحص، فصار الشرطُ على **المصدر** لا على الصيغة.

### ٢ · «تسجيل دفعة» في صفحة الفاتورة لم يكن يظهر قطّ

مشروطًا بـ`invoice.zatca_icv != null` — أي **بإصدار الفاتورة لدى هيئة الزكاة**.
والزكاة **خارج النطاق بأمر المالك**، فالعدّاد لا يُكتب أبدًا والزرّ لا يظهر أبدًا.
ومثلُه «إدارة الأقساط». وتتبّعُ الدفعات وعددُ الأقساط **طلبٌ صريحٌ من المالك عبر
واتساب**.

والشرطُ يناقض تعليقَ الملفّ نفسِه فوقه بسطرين: «مسودّةٌ قبضت عربونًا تنقلب إلى
`partially_paid`» — فالتصميم يتوقّع دفعاتٍ على مسودّة. والمسارُ الآخر (تبويب العميل)
يتيحهما بلا شرط: **نسختان من الإجراء نفسه اختلفتا**، والمنعُ في الموضع الطبيعيّ.
صار الشرط: فاتورةٌ غير ملغاة.

### ٣ · زرّان بالاسم نفسه واحدُهما يبتلع خطأه

كتبتُ في شرح زرّ الصفحة أنّ «صيغة الجرس تُطلق التحديث ولا تنظر في نتيجته» — **ثم تركتُ
الجرس كما هو في الالتزام نفسه**. `markAllRead` و`open` صارا يقرآن `error` ويقولانه.
وهو `fix-the-measure-not-the-component` في الملفّ الذي أصلحتُ جارَه.

### ٤ · حقلا حوار الدفعة بلا `htmlFor` — والكنسة لم تفتحه أصلًا

`OPENS_FORM` في `a11y-sweep` كان `جديد|إضافة|رفع` فحسب، و«تسجيل دفعة» ليس منها:
الحوارُ **لم يُفتح في أيّ تشغيل**. وُسِّع إلى «تسجيل …» و«إدارة …» ⇒ **١٠ حوارات ⇐ ١٣**
و١٠٥٠ عنصرًا ⇐ **١٠٦٦**. ⚠️ **وحدٌّ مقيسٌ يُقال:** شُغّلت الكنسة على الإنتاج وفيه
الحقلان بلا `htmlFor` **فمرّت بلا مخالفة** — `axe` لا تمسك هذه الحالة هنا، والذي
أمسكها `getByLabel` في رحلة Playwright. فالتوسيع زاد **مدى النظر** لا قدرةَ الكشف عن
هذا الصنف.

### ورحلةُ الفاتورة صارت تمشي الدفعة

كانت تُنشئ فاتورةً بلا دفع، فسطرا «المدفوع/المتبقّي» لا يُصيَّران فيها — ودليلُهما
الوحيد كان لقطةً حُذفت. الآن: يُشترط **غيابُهما** على فاتورةٍ جديدة، ثم تُسجَّل دفعة
٤٦٠ ويُشترط ظهورُهما بالقيمتين المحسوبتين (١١٥٠ − ٤٦٠ = ٦٩٠).

### وفي رسالة المالك

البند ٨ نُقل من ✅ إلى ⚠️ **جزئيّ**، والنصفُ الناقص مُسمّى: سطرُ المالك يقول «QR
**للتحقق من صحة الفاتورة**»، والرمزُ المطبوع اليوم **داخليٌّ يفتح خلف تسجيل الدخول** —
فالعميلُ الذي يمسحه يقع على شاشة دخول. والسببُ أنّ أرقام الفواتير متسلسلة. والحلّ حلُّ
الشهادات (رمزٌ عشوائيّ + صفحةٌ عامّة) وهو **غيرُ مبنيٍّ للفواتير**، وأُضيف سؤالٌ للمالك.
والخلاصةُ صارت: **١٩ مكتملًا · ٣ جزئيّ · ١ مؤجَّل**.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٦٩٥ اختبارًا / ٦٣ ملفًّا** ·
`next build` ✅ · e2e staging ✅ · الكنسة ✅ ٥٨ محطة · ١٣ حوارًا · ١٠٦٦ عنصرًا · لا مخالفات.

### وثلاثةٌ من مراجعة ما دفعتُه — أخطرُها ما ادّعيتُه في تعليق

**١ · «والخادم يحرس البقيّة» — لم يكن يحرس شيئًا.** كتبتُ ذلك في تعليق `canTakePayment`
حين رفعتُ شرطَ الزكاة. وبالفحص: `recordPaymentAction` فيها `requireFinanceManage` وحدها،
**ولا شرطَ على حالة الفاتورة إطلاقًا**. فدفعةٌ على فاتورةٍ **ملغاة** كانت تمرّ — والثغرةُ
قائمةٌ من قبل عبر تبويب العميل (زرُّه بلا شرطٍ أصلًا)، فرفعي للشرط كشفها ولم يُنشئها.
وهذا بالضبط الصنفُ الذي أمضيتُ الجولة أُزيله: **ادّعاءٌ في تعليقٍ لم يُقَس**.

والعلاج نقيٌّ ومشترك: `lib/finance/payment-eligibility` — `canRecordPaymentOn(status)`
تقرأها الواجهةُ و`recordPaymentAction` و`createInstallmentsAction` معًا، فلا نسختان
تتباعدان. وخمسةُ اختبارات: الحالاتُ الستّ كلُّها محكومٌ عليها، والملغاةُ وحدها تُمنع،
والمسودّةُ **تُقبل بقصد** (وهي ما كان شرطُ الزكاة يمنعه: العربون قبل الإصدار)، و**الحالةُ
الغائبة تُمنع** — الغيابُ ليس إذنًا. وتعذّرُ قراءة الحالة يمنع كذلك: لا تُكتب حركةُ مالٍ
على حالةٍ لا نعرفها.

**٢ · `chartsStart` كان يبدأ متأخّرًا ثلاث ساعات.** `${riyadhMonthStartIso(5)}T00:00:00Z`
— يومٌ بتقويم الرياض ثمّ `Z`، فيصير الثالثة فجرًا بالرياض: تسقط أوّلُ ثلاث ساعاتٍ من
أقدم شهرٍ في نافذة الرسم، بينما `riyadhMonthKey` يُوزّع ما وصل بتقويم الرياض — **حدُّ
الجلب يخالف حدَّ التوزيع بمقدار الإزاحة نفسِها التي أزلتُها للتوّ**. صار `+03:00`.
و`monthStart` سليمٌ لأنّ `received_date` عمودُ `date`.

⚠️ **وشاهدُ التقويم لا يرى هذا الصنف**: تحويلٌ صحيحٌ أُلحقت به إزاحةٌ خاطئة. كُتب الحدُّ
في رأس الملفّ: كلُّ نصٍّ زمنيٍّ يُبنى من يوم رياضٍ يحمل `+03:00` لا `Z`.

**٣ · معرّفٌ حرفيّ في حوارٍ يُصيَّر مرّةً لكلّ صفّ.** `id="pay-amount"` — وحوارُ الدفعة
يُصيَّر لكلّ فاتورةٍ في تبويب العميل، فالمعرّفُ يتكرّر وتُربَط التسميةُ بأوّل حقلٍ وجدته.
صار `useId()` كما في `NumField`.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧٠٠ اختبارًا / ٦٤ ملفًّا** ·
`next build` ✅ · e2e staging ✅ · e2e إنتاج ✅ ٣٣ ناجحًا · الكنسة ✅ ٥٨/١٣/١٠٦٦ بلا مخالفات.

---

## جولة ٢٠٢٦-٠٨-٢٩ — «هل كلُّ ما طلبه موجود؟» ⇐ ما لم يُمَسّ، لم يكن يعمل

**المنهج:** لا ادّعاءَ مصدرُه قراءةُ كود. كلُّ سطرٍ هنا رجع من قياسٍ على قاعدةٍ حيّة أو
من صفحةٍ فُتحت.

### ١ · ما أُثبت سليمًا بالقياس (وكان مسجَّلًا ثغرةً في الخطة الأمّ)

الخطة الأمّ تسجّل «تجاوزُ سقف التحقّق باستدعاء الـRPC بلا IP» ثغرةً **مؤكَّدة** بدليل
`0018:27`. وهي **مُغلقةٌ منذ `0020`** — قرأتُ ملفَّ الهجرة القديم لا التعريفَ الحيّ.
والقياس على staging:

- **٧٠ نداءً متتاليًا بلا `p_ip`** ⇒ الردّ `rate_limited` عند **النداء ٦١**. الدلو
  المشترك `(no-ip)` يعمل، ولا يُتجاوَز بحذف الوسيط. وIP آخر يبدأ من صفر كما يجب.
- **التصعيد من الرقم المتسلسل إلى الحمولة الكاملة مُغلق:** الجواب بالرقم عشرةُ مفاتيح
  و`reduced=true`؛ وبالرمز المبهم ثمانيةٌ وعشرون. **تسعةَ عشرَ مفتاحًا** لا تُعطى إلا
  بالرمز، منها `client_name` و`project_name` و`results` و`title`.

### ٢ · عيبٌ لم يُقَس قطّ: حركةُ المال لا تتبع حالة الفاتورة في القاعدة

`verify-rls-finance.mjs` ‏— **قياسٌ عدائيّ بتوكِنٍ حقيقيّ على REST مباشرةً**. أربعةَ عشرَ
فحصًا مرّت من أوّل تشغيل (الفنّي والمهندس والمجهول لا يقرؤون `invoices`/`payments`/
`client_agreements`/`installment_plans`؛ والمحاسب يقرأ). **وواحدٌ رسب:**

> دفعةٌ على فاتورةٍ **ملغاة** رجعت `201`، وأُصدر لها إيصال `RCT-2026-00006`.

والحارسُ الذي أضفتُه أمس يعيش في الواجهة وفي `recordPaymentAction` — ويُتجاوَز بطلبٍ
واحد. وأثرُه ليس صفًّا زائدًا: `recompute_invoice_paid` **ترجع مبكرًا** عند الإلغاء،
فالإيصالُ يقول ٥٠ والفاتورةُ تقول المدفوع صفر — **سجلٌّ يناقض نفسَه**.

و`0035` تنقل الحكم إلى القاعدة **وفي الاتّجاهين**: لا دفعةَ ولا قسطَ على ملغاةٍ أو
محذوفة، **ولا إلغاءَ لفاتورةٍ عليها دفعات** (وإلّا فهي الحالةُ نفسُها من الشبّاك).
مطبَّقةٌ على staging وعلى الإنتاج، والإنتاج نظيفٌ مقيسًا قبل التطبيق: لا فاتورةَ ملغاة،
ولا `paid_amount` يخالف مجموعَ دفعاته.

### ٣ · والعيبُ الأكبر خرج من **رسالة** الحارس، لا من الحارس

`0035` تقول «احذف الدفعات أوّلًا». فمشيتُ المخرجَ بدل افتراضه — وهو نفسُ خطأ «والخادم
يحرس البقيّة» — فرجع: **`unknown entity payments`**.

`_entity_delete_perm` كانت `case` **تُعاد كتابتُها كاملة** في كلّ هجرةٍ تُضيف كيانًا،
وكلُّ مرّةٍ من نسخةٍ في ذهن كاتبها لا من النسخة الحيّة:

| الهجرة | أضافت | **أسقطت** |
|---|---|---|
| 0003 | `invoices` · `payments` | — |
| 0006 | `equipment` | **`invoices` · `payments`** |
| 0009 | `reports` · `report_attachments` | — |
| 0021 | `borehole_strata` | — |
| **0033** | `client_agreements` | **`borehole_strata` · `equipment` · `reports` · `report_attachments`** |

الخريطةُ الحيّة على الإنتاج **٧** كيانات، والتطبيق ينادي **١١**. أي أنّ **خمسةَ أزرارِ
حذفٍ حقيقيّة** — الفاتورة · الدفعة · الجهاز · التقرير · طبقةُ الجسّة — كانت تُظهر
«تعذّر تنفيذ العملية» في كلّ ضغطةٍ منذ أشهر، لأنّ `unknown entity` ليست عربيّة فتسقط
إلى الرسالة العامّة في `arDbError`. لم يحمرّ شيء: الدالّة سليمةٌ نحويًّا، والسياساتُ
سليمة، والمفقود **سطر**.

و`0036` تُبدّل **الشكل** لا السطر: `entity_delete_perms` جدولٌ تُضاف إليه الصفوف
بـ`on conflict`، فالهجرةُ التالية تُضيف كيانَها **ولا تملك** أن تمسّ ما قبله. الثلاثةَ
عشرَ كيانًا تُحلّ على الإنتاج مقيسةً. ويحرسها شاهدٌ يقابل `p_entity` في `src/` بصفوف
الهجرات — أُثبت بالكسر: أُسقطت `payments` فسمّاها، ثمّ أُعيدت. (وصيغتُه الأولى التقطت
أيّ زوجٍ `('x','y')` في أيّ هجرة فكانت تخضرّ بلا سبب — فحُصرت بجملة الإدراج وحدها.)

### ٤ · خطأٌ إنجليزيٌّ خامّ على شاشة الدخول — في الصندوق منذ أسبوعين

`app_errors` على الإنتاج: صفّان (`JA5L-VW2M` و`Z642-ZZ4P`، النشرة `bd3ca96`، المسار
`/login`) برسالة Next «An unexpected response was received from the server» — **أوّلُ
شاشةٍ في النظام**. وهو **فارقُ النسخة**: نُشر إصدارٌ والصفحةُ مفتوحة، فبَطَل معرّفُ
إجراء الخادم في الحزمة القديمة.

وزرُّ «إعادة المحاولة» كان **دربًا مسدودًا يبدو مخرجًا**: `reset()` يُعيد التصيير من نفس
الحزمة التي فُقد معرّفُها. الآن: إبلاغٌ أوّلًا (`keepalive` يُنجي الطلب من التحميل الذي
يليه) ثمّ تحميلٌ **مرّةً واحدة** في الدقيقة، وإن تكرّر ظهرت الشاشةُ بالعربيّة وبزرٍّ
يُحدِّث فعلًا. و«حمايةُ الفارق» في Vercel تُلغي الصنف من أصله لكنّها في خطّةٍ مدفوعة.

### ٥ · وسطحان خارج كلّ كنسة، وتخطٍّ كان يمكن أن يقع في البيئتين

- **`/login`** — أوّلُ صفحةٍ يراها كلُّ مستخدم — كانت الأداةُ **تعبرها** لتضغط زرّ الدور
  ولا تُدقّقها قطّ. و**`/s/<code>`** صفحةُ ما بعد الماسح لم تُفتح مرّة. المحطّات
  ٥٨ ⇐ **٦١**، والعناصر ١٠٦٦ ⇐ **١٠٨٤**، بلا مخالفات.
- فحصُ سقف الإشعارات كان `test.skip` **مطلقًا** عند صندوقٍ فارغ ⇒ لو خلت البيئتان معًا
  لاختفت التغطيةُ خلف «متخطّاة» خضراء. صار `skipUnlessWritable`: يُخفق على بيئة الكتابة
  حيث `approval-chain` تضمن الإشعارات — **ومقيسٌ: يمرّ على staging ولا يُتخطّى**.
- **٤٠٤ الجذرية** كانت تدفع زائرًا عامًّا — من مسح رمزًا من ورقةٍ متآكلة — إلى شاشة
  دخولٍ لا حساب له فيها. بابان الآن: «التحقّق من شهادة» و«لوحة التحكم».

### ٦ · وخطأٌ في شاهدي نفسِه، أُصلح قبل أن يُعلَن

فحصُ عزل الإشعارات قرأ هويّة الفنّي بـ`employees?limit=1` ظنًّا أنّ RLS تُعيد صفَّه —
وسجلُّ الموظّفين مقروءٌ للجميع بقصد، فأعلن **٣٤ إشعارًا «أجنبيًّا» وهي كلُّها له**.
الهويّة الآن من التوكِن. وإنذارٌ كاذبٌ يُطفئ الفحص، وهو العطبُ الذي بُني الملفُّ لمنعه.

### ٧ · وأمرٌ يخصّني: طبعتُ كلمات مرور staging

في بحثٍ عن مراجع المشاريع خرج `.env.staging` بقيمه، فطُبعت كلماتُ مرور الحسابات الخمسة
في سجلّ الجلسة. القاعدةُ عندي **الأسماء والوجود فقط**، وقد خالفتُها. دُوِّرت الخمسُ
كلُّها (staging وحدها)، وحُدِّث الملفّ بلا طباعة أيّ قيمة، ومُقيسٌ بأنّ التحقّق
يُسجّل الدخول بالجديدة.

**بوابات هذه الجولة:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧٠٥ اختبارًا / ٦٦ ملفًّا** ·
`next build` ✅ · `gate:integration` ✅ (ومعه `verify-rls-finance` **٢٠/٢٠**، وكان
**١٥ ناجحًا و١ فاشلًا** قبل `0035`، و**١٨ و٢** قبل `0036`) · الكنسة ✅ ٦١/١٣/١٠٨٤.

### ٨ · وأخطرُ ما في الجولة كلِّها: «المبالغ المستحقة» رقمٌ واثقٌ خاطئ

‏قِيس على **بيانات الإنتاج** يوم ٢٠٢٦-٠٨-٢٩:

| الفاتورة | الحالة | الزكاة | الإجمالي | المدفوع | المتبقّي | تُحتسب؟ |
|---|---|---|---|---|---|---|
| أ | `partially_paid` | `not_submitted` | ١٣٨٠٠ | ٤٦٠٠ | **٩٢٠٠** | ❌ |
| ب | `issued` | `reported` | ٨٦٢٫٥٠ | ٠ | ٨٦٢٫٥٠ | ✅ |

‏الشاشةُ تقول **٨٦٢٫٥٠**، والصحيح **١٠٠٦٢٫٥٠**. و٩٢٠٠ ر.س دَينٌ قائمٌ لا يظهر في أيّ
‏مؤشّر.

‏السبب: `isCollectable` كانت تشترط `zatca_status ∈ {cleared, reported}`. والزكاةُ خارج
‏النطاق بأمر المالك، فكلُّ فاتورةٍ تُنشأ اليوم تبقى `not_submitted` **إلى الأبد** ⇒ الدالّة
`false` ‏لكلّ شيء، والمؤشّرات الثلاثة (المستحقّ · المتأخّر · مبيعات الشهر) تنحدر إلى صفر
‏على لوحة التحكّم و`/finance` معًا.

‏وهو **نفسُ العطب** الذي عطّل «تسجيل دفعة» خلف `zatca_icv`: ميزةٌ مُطفأةٌ بأمرٍ صريح
‏تُستعمل شرطًا لميزةٍ عاملة. وأخطرُ منه: لا يُخفي زرًّا بل يطبع **رقمًا**. وأنا أصلحتُ في
‏الجولة السابقة «الصفرَ الذي يعني تعذّرت القراءة» في هذه الخانة بالذات — والرقمُ كان
‏خاطئًا لسببٍ آخر تحته، ولم أنزل إليه لأنّ القراءة كانت تنجح.

‏والاختبارُ القديم **يثبّت العطب** بسطرٍ أخضر:
`isCollectable({status:"issued", zatca_status:"signed"}) === false`.

‏صار الحكمُ بحالة الفاتورة وحدها، وحالةُ الزكاة إشارةً مستقلّة في `needsAttention`.
‏وشاهدٌ بأرقام الإنتاج حرفيًّا يشترط ١٠٠٦٢٫٥٠، أُثبت بالكسر: بإعادة الشرط يرجع ٨٦٢٫٥٠.

### ٩ · وحارسٌ على بابٍ لا يُطرق

‏مشيتُ حارسَ `0035` على مسار الإنسان فوجدتُ **الإلغاء نفسَه بلا زرّ**: المنتج يعرف
‏«ملغاة» في ثلاثة مواضع ولا يملك طريقًا إليها — فمسودّةٌ نقيّة تُحذف، وفاتورةٌ صدرت خطأً
‏تبقى أبدًا. بُني المسار بسببٍ إلزاميّ يُحفظ في الملاحظات وفي التدقيق.

‏ثمّ سقطت رحلةُ e2e عند آخر تأكيد: السببُ **محفوظٌ ولا يُرى**. `notes` كانت تُقرأ وتُمرَّر
‏إلى حوار التعديل وحده — وهو زرٌّ لا يظهر إلا على مسودّةٍ نقيّة. **ووعدٌ لا يُرى كوعدٍ لم
‏يقع**، والرحلةُ هي التي أسقطت الادّعاء لا القراءة.

### ١٠ · وتسعُ رسائل من رسائلنا كانت تصل عمياء

`arDbError` ‏تمرّر العربيّة وتُترجم الرموز، وما بينهما — ما نرفعه **بالإنجليزية** — يسقط
‏إلى «تعذّر تنفيذ العملية — حاول مرة أخرى». وأخطرُها ثلاثٌ مرمَّزةٌ `42501` فتُقرأ
**«ليست لديك صلاحية»** — والصلاحيةُ موجودة، والمانعُ حالةُ السجلّ، ونصُّها الإنجليزيّ
‏يسمّي المخرجَ بالضبط («ألغِ الشهادة أوّلًا» · «افصل نسخةً مسودّة»). فالضائعُ **الطريق**
‏لا الاسم. ويحرسها شاهدٌ يقرأ كلّ `raise exception` إنجليزيّة في الهجرات — **وهو الذي
‏كشف الثلاثَ الأخيرة، لا أنا**.

### ١١ · وأثباتٌ على الإنتاج بلا لمس صفّ

`app_soft_delete` ‏تقرأ الخريطة قبل فحص الصلاحية. فنداءٌ **مجهول** يميّز: `forbidden`
‏تعني أنّ الكيان معروف، و`unknown entity` تعني أنّه ضائع. الثلاثةَ عشرَ كيانًا رجعت
`forbidden` ‏على الإنتاج، وكيانٌ مختلَق رجع `unknown entity` — فالفحصُ شاهدُ نفسِه.

### ١٢ · مراجعةُ التخطّي — بالاسم لا بالصنف

‏كنتُ أكتب «كلُّ المتخطَّى رحلاتُ كتابة» وهو **حكمٌ على الصنف**، وذاك بعينه ما أخفى أعمقَ
‏رحلةٍ عندنا شهرًا. فسُمِّيت كلُّها:

| البيئة | المتخطّى | يعمل في |
|---|---|---|
| staging | ٤ — كلُّها `describeShowcase` (صفحة «ابدأ من هنا» ×٣ + قالب الحقل) | ✅ الإنتاج: مرّت ١٣–١٦ |
| الإنتاج | ٩ — كلُّها `describeWrites` (الاعتماد ×٢ · أتربرغ · الجسّة · اتّفاق العميل · رفع الحقل ×٢ · الفاتورة ×٢) | ✅ staging: مرّت ١–٩ بالترتيب نفسِه |

**لا رحلةَ واحدة لا تُنفَّذ في مكانٍ ما** — مقابَلةً سطرًا بسطر، لا استنتاجًا.

**بوابات الجولة النهائية:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧١٠ / ٦٧ ملفًّا** ·
`next build` ✅ · `gate:integration` ✅ (`verify-rls-finance` **٢٠/٢٠**) ·
e2e staging ✅ **٣٨ ناجحًا · ٤ متخطّاة** · e2e إنتاج ✅ **٣٣ ناجحًا · ٩ متخطّاة** ·
الإنتاج على `1476003`.

### ١٣ · وما أُثبت بالنظر على صفحة الإنتاج نفسِها

- `/dashboard` بعرض ٣٩٠: **«المبالغ المستحقة: 10,062.50 ر.س»** (كانت ٨٦٢٫٥٠).
- `/finance/reports`: «إجمالي الذمم المدينة المفتوحة **10,062.50**»، وفي الجدول صفٌّ
  ‏لشركة الإعمار بـ**9,200.00 ر.س** لم يكن يظهر.
- ‏وبتبديل الفترة إلى «الربع السابق» ظهر الشريط: **«استُبعدت 1 وثيقة صادرة في هذه الفترة
  ‏بضريبة 1,800.00 ر.س … فالأرقام أعلاه لا تمثّل مبيعات الفترة»** — وكان الجدول يطبع
  ‏صفرًا صامتًا.
- ‏و`app_soft_delete` على الإنتاج بنداءٍ **مجهول**: الثلاثةَ عشرَ كيانًا ترجع `forbidden`
  (‏أي الخريطة تحلّها)، وكيانٌ مختلَق يرجع `unknown entity` — فالفحصُ شاهدُ نفسِه.


### ١٤ · وجولةٌ تالية — من صندوق الأخطاء، لا من قراءة الكود

**١ · سعرٌ لم يقُله أحد كان يُكتب صفرًا.** زرّ «أنشئ فاتورة» في صفحة الطلب يملأ
البنود من فحوص الطلب، وتعليقُه المكتوب يقول «price left blank for the accountant»
— **ولم يكن فارغًا**: كان `unit_price: 0`. والحوارُ يمنع الحفظ ما دام المجموع
صفرًا فبدا الأمرُ محروسًا؛ لكنّ الشرط على **المجموع** لا على البند: متى سعّر
المحاسبُ بندًا واحدًا من ثلاثة صار المجموعُ موجبًا و**مرّ البندان الآخران بصفرٍ
صامت**. وهي القاعدةُ المكتوبة في `CLAUDE.md` حرفًا: حقلٌ ناقص يُحذف ولا يُملأ.

صار `unit_price` **اختياريًّا** في `initialItems`، وصفحةُ الطلب تحذف الحقل فيصل
فارغًا فيوقظ حارسَ الحوار القائم: «البند ٢: أدخل سعر الوحدة» — يسمّي البندَ بعينه.
وخمسةُ اختبارات في `lib/finance/invoice-line-prefill`، منها حارسٌ نصّيّ على صفحة
الطلب **أُثبت بإعادة العيب فسقط بالاسم**. ومعه: الزرُّ المعطَّل صار له سببٌ مكتوب
تحته ومربوطٌ به بـ`aria-describedby` — زرٌّ معطَّلٌ بلا سبب طريقٌ مسدود.

**٢ · صندوقُ الأخطاء على الإنتاج — قُرئ بعد تقسيمه بالفاعل والزمن.** أربعةُ صفوف
فقط منذ إنشائه: صفّان لانحراف الإصدار على `/login` (٢٠٢٦-٠٨-١٤، مؤشَّران
كمُعالَجين، وهو الصنفُ الذي أُغلق بـ`version-skew`)، وصفّان من **حارس التشغيل**
لا من مستخدم. **لا خطأ واحد يواجه مستخدمًا** خارج ذينك الصفّين.

والحارسُ نفسُه مقيسٌ الآن: **٤٢٢٦ نبضة في ١٥ يومًا، منها اثنتان فاشلتان** —
كلٌّ نبضةٌ واحدة عادت في التي تليها. أي ٩٩٫٩٥٪. و`/api/health` يردّ `200`
(‏قيس مرّتين: `21fb0a7` عند ١٤:٢٥، ثمّ `ea73cdd` عند ١٤:٤٠ بعد دفع هذه الجولة).

**٣ · لكنّ رسالةَ التعافي التي تصل المدير كانت رقمًا واثقًا وخاطئًا.** «انقطاع منذ
2026-08-28 09:05 بتوقيت الرياض (10 دقيقة)» — والانقطاعُ نبضةٌ واحدة: ٠٩:٠٥ فشلت
و٠٩:١٠ نجحت. خطآن معًا:

- ‏`now() - v_down_since` و`now()` **لحظةُ اكتشاف** العودة لا لحظتُها (pg_net غير
  متزامن: نبضةٌ تُطلق الطلب والتي تليها تقرأ جوابه) ⇒ الرسالةُ تدّعي أنّ الموقع
  ‏بقي ساقطًا إلى ٠٩:١٥ وقد عاد ٠٩:١٠.
- ‏`min(checked_at) where ok=false and checked_at > now() - '7 days'` — **نافذةٌ
  ‏زمنية لا انقطاعٌ واحد**. نجا هذا صدفةً: بين الانقطاعين ١٣ يومًا. وبقياسٍ على
  ‏بيانات الإنتاج نفسِها لو وقعا داخل النافذة لطُبع للمدير **17945 دقيقة** عن خمس.

هجرة `0037` تقول ما نُعرف فقط: المدى بين آخر نبضةٍ سليمة وأوّل نبضةٍ سليمة —
«الانقطاع بين 09:00 و09:10 بتوقيت الرياض — 10 دقيقة على الأكثر». طُبِّقت على
staging والإنتاج، والحارسُ ضرب نبضتين بعدها (14:30 و14:35) بلا عطل.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧١٥ اختبارًا / ٦٨ ملفًّا** ·
`next build` ✅ · كنسة الوصولية ✅ ٦١ محطة / ١٣ حوارًا / ١٠٨٤ عنصرًا / بلا مخالفات.

⚠️ ‏وعددُ الكنسة **سابقٌ** لتغيير التعبئة، فلا يصحّ أن يشهد له. فمُشي المسارُ بالعين على
‏الإنتاج (`ea73cdd`) بعرض ٣٩٠: أربعةُ بنودٍ **أسعارُها فارغة**، والحفظُ معطَّلٌ ومعه سببُه
‏مربوطًا بـ`aria-describedby`، ولا فيضَ أفقيّ (`scrollWidth = 390`). ثمّ سُعِّر البندُ
‏الأوّل وحدَه وضُغط الحفظ: **«البند 2: أدخل سعر الوحدة»** — وهي الرسالةُ التي لم يكن
‏لها سبيلٌ للظهور قطّ. وعددُ الفواتير على الإنتاج قبلها وبعدها **٢** — لم يُكتب شيء.

### ١٥ · مشيُ مسار المختبر بالعين — طلب ← عيّنة ← اختبار ← شهادة

‏هذا المسار هو ما رفضه م. حمزة أوّل مرّة، ولم يكن قد مُشي في هذه الجولة. ثلاثةُ أشياء
‏خرجت منه، وواحدٌ ظنّ نفسه عيبًا فلم يكن.

**١ · تسعُ صفحات إدخالٍ من تسع تنزاح أفقيًّا — والكنسةُ تطبع «سليم».** بعرض ٣٩٠ على
‏الإنتاج: ٦px في سبع صفحات و٢٧px في اثنتين. الجاني صفٌّ واحد في بطاقة الأجهزة —
`flex items-center` ‏بخمسة أبناء بلا `flex-wrap` ولا `min-w-0`، فاسمُ جهازٍ عربيٍّ طويل
‏لا يُسمح له بالانكماش (حدُّ العنصر المرن `min-content` ما لم يُقَل غيرُ ذلك) فيدفع
‏الصفحة كلَّها. وهي **أكثرُ شاشةٍ يقضي عليها الفنّي يومَه**.

**٢ · والمِسبارُ الذي أضفتُه كذب أوّلَ مرّة.** كتبتُ في الكنسة مقياسًا يحاول التمرير
‏أفقيًّا وينظر هل تحرّك `scrollX` — فطبع **«٠ انزياحًا»**. والسبب أنّ الكنسة تعمل
‏بـ`isMobile: true`، **وكروم عندها يوسّع شاشة التخطيط لتسع المحتوى**: `innerWidth`
‏صار ٣٩٦ على شاشةٍ طلبناها ٣٩٠، فلا شيء يتمرّر. وبإطفاء `isMobile` ظهر الانزياح ٦px
‏على الصفحة نفسِها. صار المقياس يقارن `scrollWidth` **بالعرض المطلوب** لا بما يقوله
‏المتصفّح — فسمّت الكنسة المحطات التسع بأسمائها **قبل** الإصلاح، وطبعت `0` بعده.
‏وهذه ثالثُ مرّة يتكرّر فيها الصنف: `feedback-a-clean-tool-is-a-claim`.

**٣ · اختباراتُ الطلب كانت مجلوبةً ولا تُعرض.** الصفحة تسحب `tests` منذ البداية —
‏لبناء بنود الفاتورة وحدها. فطلبٌ فيه أربعةُ اختبارات لا يُظهر منها شيئًا، وتعليقُ
‏الصفحة نفسِه يقول إنّ غرضها «تتبّع حالة الطلب من الاستلام للتسليم». والمقيس على
‏الإنتاج: `JPR-2026-00006` حالتُه **«مكتمل»** وثلاثةٌ من اختباراته الأربعة **«قيد
‏الانتظار»** — تناقضٌ لم يكن في الصفحة ما يُظهره. صار له جدولٌ يربط كلَّ اختبارٍ
‏بصفحته وعيّنته وحالته، وفوقه: **«1 معتمد من 4 — لم تكتمل بعدُ كلُّ اختبارات هذا
‏الطلب»**. مقروءًا بالعين على الإنتاج.

**٤ · وما لم يكن عيبًا: `JPR-CERT-2026-00014` تطبع «العميل: —».** شهادةٌ سارية بلا
‏اسم عميل — ويبدو عطبًا جسيمًا (ISO 17025 §7.8.2.1(e)). وبالفحص: العطبُ **مُصلَحٌ**
‏بالفعل في `lib/reports/party` (الطرف يُشتقّ حيًّا من اختبارات التقرير وقت الإصدار،
‏والتضاربُ يُرفض ولا يُختار منه واحد)، وهذه الشهادة صدرت ١٩/٠٨ **قبله**. ولقطتُها
‏مجمَّدةٌ بقصد — والتجميد هو الميزة. **فلم تُلمس.**

**بوابات هذه الجولة:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧١٥ / ٦٨** · `next build` ✅ ·
`gate:integration` ✅ **٢٠/٢٠** · الكنسة على الإنتاج ✅ **٦١ محطة · ١٣ حوارًا · ١٠٨٥ عنصرًا ·
٦١ عنوانًا · ٠ انزياحًا · بلا مخالفات**.

### ١٦ · والمِسبارُ أمسك مُضيفَه في أوّل فرصة

‏أضفتُ إلى قائمة الطلبات علامةً كهرمانية: «مكتمل» بجواره **«N بلا اعتماد»** متى كانت
‏تحته اختباراتٌ لم تُعتمد — لأنّ الحالة تُغيَّر من القائمة لا من صفحة الطلب، فالقولُ
‏يكون حيث يقع الفعل. ولا يُمنع الفعل: مختبرٌ قد يُغلق طلبًا بحقّ.

‏وكسرت العلامةُ الصفحة. `sr-only` — التي وضعتُها ليقرأ العددَ قارئُ الشاشة على الهاتف —
‏هي `position:absolute` مع `white-space:nowrap`، **ولا سلفَ ذا موضعٍ في صفّ الجدول**،
‏فانفلتت إلى الكتلة الحاوية الأولى ومدّت `documentElement` إلى **٥٠٣px على شاشة ٣٩٠**.
‏وهي حالةٌ خبيثة: `body.scrollWidth` و`main.scrollWidth` يقولان ٣٩٠ **معًا**، فلا شيء
‏داخل الصفحة يشي بها — ولا يظهر إلّا في `documentElement`.

‏وأمسكها **المِسبارُ الذي أُضيف قبل ساعة**، في أوّل تشغيلٍ بعد الدفع، وسمّى الصفحة
‏والعنصر بعينهما: «`/requests` — انزياح أفقي: 114px — TH «الرقم التسلسلي»». صارت
`hidden sm:inline` ‏مع `aria-label` على الغلاف: صفرُ عرضٍ على الهاتف، والاسمُ باقٍ.
‏وأُعيد القياس على الإنتاج بالعين: `scrollWidth = 390`، والتمرير الأفقي **صفر**،
‏والعلامتان ترسمان بـ`aria-label` صحيح («3 اختبارًا لم يُعتمد بعد» و«1»).

**أداةٌ تمسك مُضيفَها في أوّل فرصة أقوى برهانٍ عليها من أيّ تشغيلٍ نظيف.**

**بوابات الإغلاق:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧١٥ / ٦٨** · `next build` ✅ ·
`gate:integration` ✅ **٢٠/٢٠** · e2e staging ✅ **٣٨ ناجحًا · ٤ متخطّاة** · e2e إنتاج ✅
**٣٣ ناجحًا · ٩ متخطّاة** · الكنسة ✅ **٦١ محطة · ١٣ حوارًا · ١١٠٥ عنصرًا · ٦١ عنوانًا ·
٠ انزياحًا · بلا مخالفات** · الإنتاج على `47e7efd`.

### ١٧ · تصدير PDF — الثالثة من قائمة م. حمزة، وكانت الوحيدة بلا نقطة تصدير

‏طلبَ التصدير ثلاثةً: «PDF (حقيقي) + Word + Excel». وWord وExcel نقطتا تصديرٍ منذ زمن،
‏أمّا الـPDF فكان زرَّ «طباعة / PDF» يفتح نافذة المتصفّح — تُخرج A4 مضبوطًا على سطح
‏المكتب، لكنّها **ليست ملفًّا** يُرسَل في واتساب أو يُحفَظ في الأرشيف، ولا سبيل إليها
‏من الهاتف. **صارت نقطة تصديرٍ حقيقية.**

**والمصدرُ صفحةُ التقرير نفسُها لا تخطيطٌ ثانٍ.** متصفّحٌ بلا واجهة يفتح `/reports/<id>`
‏بجلسة الطالب، يُحاكي وسيط الطباعة، ويطبع. وسببُ هذا القرار مقيسٌ في تاريخنا: عرضُ
٢١٧مم ‏على ورقةٍ ٢١٠ ظلّ شهرًا في كلّ مستند، وQR مطبوعٌ لم يُقرأ — وتخطيطٌ ثالث ثالثُ
‏مكانٍ يعود فيه العيب. و`@page { size: A4 }` صار معلَنًا في `globals.css` ويُقرأ
‏بـ`preferCSSPageSize`، فالورقةُ مقاسٌ واحد للشاشة والملفّ معًا.

**وثلاث دوراتٍ حتى عمل، كلُّها مقروءةٌ من سجلّ التشغيل لا مخمَّنة:**

1. ‏`@sparticuz/chromium` مُحزَّمًا ⇒ «The input directory .../bin does not exist».
2. ‏أُخرج من التحزيم (`serverExternalPackages`) ⇒ **نفسُ الرسالة** — والفارقُ أنّ الحزمة
   ‏صارت تُحمَّل من `/var/task/node_modules/...` ومجلّدُ `bin` وحدَه هو الغائب: متتبِّعُ
   Next ‏يتبع الاستيرادات، والأرشيفُ يُقرأ وقتَ التشغيل فلا استيرادَ يدلّ عليه.
3. ‏`outputFileTracingIncludes` بمفتاحٍ حرفيّ (`"/reports/[id]/export/pdf"`) لم يلتقط
   ‏ملفًّا واحدًا، ولا `"/(app)/..."`. **المفتاح لا بدّ أن يكون نمطًا**: `"/reports/**"`
   ‏التقطت الأربعة وقصرت الـ٦٧ ميجابايت على مسارات التقارير. وقيسَ في
   `route.js.nft.json` **‏محلّيًّا** — لا بدورةِ نشرٍ رابعة.

‏والزرُّ لم يُخرج ملفًّا فارغًا في أيٍّ من الثلاث: ردَّ برسالةٍ عربية تسمّي المخرج
(«جرّب طباعة/PDF من المتصفّح») ‏وسجّل العطبَ بنصِّه — فوُجد كلُّ سببٍ في دقيقة.

**والمقيسُ على الإنتاج:** `200 · application/pdf · JuhoodPro_JPR-RPT-2026-00016.pdf ·
٢٤٢ كيلوبايت · **٢١٠×٢٩٧ مم** بالضبط · ٤ صفحات · ١٤ ثانية ببداية باردة*.*

### ١٨ · وأوّلُ PDF خرج كشف عيبًا في الوثيقة نفسِها

‏نظرتُ في الصفحة المطبوعة بالعين: ترويسة، نتائج، ثلاثة منحنيات، معادلات، أجهزة
‏بمعايرتها، مراجع، تواقيع ثلاثية، QR وباركود، والهاتف الصحيح — **وثيقةٌ كاملة إلّا**
**«العميل: —»**، وهو عنصرٌ يوجبه ISO 17025 §7.8.2.1(e).

‏والسبب أنّ `pickReportParty` كانت تُستدعى في مسار **إصدار الشهادة** وحدَه، فتُثبّت
‏العميل عندها؛ فكلُّ تقريرٍ يُطبع أو يُصدَّر **قبل** شهادته يخرج بلا طرف. صارت
`resolveDisplayParty` ‏تشتقّه حيًّا (اختبار ← طلب ← عميل) لصفحة التقرير — وهي مصدرُ
‏الطباعة والـPDF — ولتصدير Word من **الدالّة نفسِها**. وأُعيد النظر بعد النشر:
**«العميل: علي بن أحمد بن جابر آل هيزع العمري · المشروع: فحص قدرة تحمّل التربة
للأساسات»**.

‏وتضاربُ العملاء يُترك فراغًا ولا يُختار منه واحد؛ وتعذّرُ القراءة كذلك — لا اسمَ
‏مخترعًا على وثيقةٍ تخرج لعميل.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧١٥ / ٦٨** · `next build` ✅ ·
`gate:integration` ✅ **٢٠/٢٠** · الكنسة ✅ **٦١ محطة · ١٣ حوارًا · ١٠٩٩ عنصرًا ·
٠ انزياحًا · بلا مخالفات**.

### ١٩ · وما بقي من قائمة م. حمزة

‏بعد الـPDF لم يبقَ من مواصفته إلّا **جدولُ إكسل داخل المتصفّح** (§4.2: معادلات حيّة
‏في شبكةٍ، خلايا مقفلة، استيراد XLSX). والغرضُ نفسُه مخدومٌ اليوم بطريقٍ آخر: رفع
`.xlsx` ‏معبَّأ من الحقل (بقالبٍ يُنزَّل ومعاينةِ أخطاءٍ قبل الاستيراد) ← حاسبات
‏متخصّصة لكلّ فحص ← تصدير `.xlsx` **بمعادلاتٍ حيّة تُعيد الحساب داخل Excel نفسِه**.
‏أي أنّ المعادلات حقيقية، لكنّها في Excel لا في المتصفّح. والبناءُ ممكنٌ بلا عائق
(Univer, Apache-2.0 — ‏و`HyperFormula` ممنوعةٌ برخصتها بلا قرار شراء).

### ٢٠ · وثغرةٌ في الكود الذي كتبتُه قبل ساعة

‏مراجعةٌ أمنية آلية أمسكت سطرًا في مسار الـPDF: `const origin = new URL(req.url).origin`.
‏وقصدي منه كان سليمًا — أردتُ أن **تطبع المعاينةُ نفسَها لا الإنتاج**، فاشتققتُ الأصل
‏من الطلب. لكنّ `req.url` مبنيٌّ على ترويسة `Host` **التي يرسلها الطالب**، والمسارُ
‏يمرّر مع العنوان **كعكةَ جلسة الموظّف** كي تُفتح الصفحة بصلاحياته. فمضيفٌ مزوَّر =
‏إرسال الجلسة إلى خادمٍ غريب.

‏والاحتمالُ ضيّق بحقّ: تلزم جلسةٌ صالحة أصلًا، وVercel يردّ المضيفات غير المعروفة.
‏لكنّ الخسارةَ لو وقع **اعتمادُ دخولٍ لموظّف**، والثمنَ سطران. فلا يُترك للاحتمال —
‏وليست هذه حجّةَ «داخليٌّ فلا يُستغلّ».

`resolvePdfOrigin` ‏تقرأ بيئة الخادم حصرًا **وتحفظ ما أردتُه**: الإنتاجُ نطاقَه الثابت،
‏والمعاينةُ عنوانَ نشرتها. و`pdfTargetUrl` تتحقّق أنّ الهدف داخل ذلك الأصل قبل بناء
‏الرحلة — فحتى لو تسرّب مضيفٌ إلى بناء العنوان لا تخرج الجلسة معه. سبعةُ اختبارات،
‏منها حارسٌ على المصدر **أُثبت بإعادة العيب فسقط بالاسم**.

‏وأُغلق الصنفُ لا الحالة: مسحُ المستودع كلِّه عن `new URL(req.url)` و`headers.get("host")`
‏و`x-forwarded-host` — **لا موضعَ آخر**؛ الثلاثةُ الباقية تعليقاتٌ تشرح العيب.

‏وأُعيد القياس على الإنتاج بعد الإصلاح: `200 · application/pdf · ٢١٠×٢٩٧ مم · ٤ صفحات`.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧٢٢ اختبارًا / ٦٩ ملفًّا** · `next build` ✅ ·
`gate:integration` ✅ **٢٠/٢٠** · e2e إنتاج ✅ **٣٣ ناجحًا / ٩ متخطّاة** · الكنسة ✅ **٦١ محطة ·
٠ انزياحًا · بلا مخالفات**.

### ٢١ · النظرُ في الورقة — ستّةُ أعطابٍ لم يرها مقياسٌ واحد

‏بُنيت أداتان: `pdf-to-png` و`look` — لأنّ كلّ ما عندنا يقرأ DOM أو يعدّ عناصر، ولا
‏واحدةٌ **تنظر في الورقة**. وأوّلُ نظرةٍ في PDF الإنتاج أخرجت ستّة:

**١ · نصُّ المعادلات العربيّ كان يختفي كلّيًّا.** «حمل المرحلة من ضغط الجاك: **معامل
‏المعايرة × معامل التصحيح – ضغط الجاك**» طُبعت «— × (MPa) = P (kN)». لا محرَّفة بل
‏**بيضاء**. والسبب أنّ كومة `font-mono` لاتينيةٌ كلُّها، وحاويةُ توليد الـPDF على Linux
‏بلا خطٍّ عربيّ — فلا فَلْبَك. على الشاشة سليم، وفي الملفّ معطوب: **ولهذا لم يكشفه
‏قياسٌ واحد على جهازي**. أُلحق `--font-tajawal` بالكومة.

**٢ · «1/5» وسهمان مطبوعان** في منحنى الهبوط — مُصفِّحُ الإيضاح في وثيقةٍ ساكنة: السهمُ
‏ميّت وأربعُ مراحل من خمس مفقودة. والعيبُ **كان مُصلَحًا** في راسم التصدير منذ منحنى
‏الدكّ وبقي في المطبوع. صار التحويلُ دالّةً واحدة يستدعيها الراسمان، والمتصفّحيُّ يقيس
‏من الشجرة (`closest("#report")`) لا بخاصّية تُمرَّر.

**٣ · وبإظهار البنود الخمسة انضغطت منطقة الرسم** — `grid.top` ينزل داخل ارتفاعٍ ثابت.
‏فصارت الأسطرُ الزائدة تُضاف إلى ارتفاع الحاوية.

**٤ · مخطّطٌ وحيدٌ في آخر صفّ** يترك بياضًا بعرض نصف الصفحة — صار يمتدّ على العمودين.

**٥ · سطرُ حكم المطابقة ثنائيّ اللغة** كانت نقطتُه تنزلق إلى أقصى اليسار قبل الجملة
‏الإنجليزية — `dir="ltr"` و`bdi`، وهو حدُّ `bidi-isolation-printed-docs` في موضعٍ ثالث.

**٦ · «آخر الأنشطة» على لوحة المالك: ثمانيةٌ من ثمانية من سكربتاتي أنا.** أوّلُ ما
‏سيراه م. حمزة ضجيجُ أدواتي لا عملُ مختبره. صار الصفُّ يُوسَم في `after` حين يأتي
‏بترويسة أدوات المختبر فيُستثنى من الموجز وحدَه — **والتدقيقُ يعرضه كاملًا**. والسبعةُ
‏القائمة وُسِمت بأثرٍ رجعيّ بدل حذفها: حذفُ صفوف تدقيقٍ صحيحة أسوأ من عرضها.

### ٢٢ · والختم — ختمُه هو

‏أُخرج من الصفحة الأولى لتقرير قرص التحميل الذي أصدره المختبر فعلًا: قصٌّ بإحداثيّاتٍ
‏مقيسة، فجعلُ الأبيض شفّافًا، فتشذيبٌ إلى ٤٢٠×٣٦٤ و٤٨ كيلوبايت. **صورةٌ من ختمه لا
‏ختمٌ مُصنَّع** — والعلامةُ القانونية تُصوَّر ولا تُنشأ برمجيًّا. والشرطُ القائم منذ
‏بنائه لم يُمسّ: لا يُطبع إلّا على وثيقةٍ تحمل اعتمادًا.

‏وأوّلُ تشغيلٍ للكنسة بعد تثبيته أمسك عيبًا **لم يكن قابلًا للكنس قبله**: زرُّ «إزالة
‏الختم» لا يُصيَّر إلّا حين توجد صورة، ومقاسُه ٤٩×١٦ دون حدّ ٢٤×٢٤. سطحٌ مشروطٌ بوجود
‏بياناتٍ لا يُكنَس حتى توجد.

**بوابات:** `tsc` ✅ · `eslint` ✅ · `vitest` ✅ **٧٢٢ / ٦٩** · `next build` ✅ ·
`gate:integration` ✅ **٢٠/٢٠** · الكنسة ✅ **٦١ محطة · ١٣ حوارًا · ١٠٨٠ عنصرًا ·
٠ انزياحًا · بلا مخالفات**.

### ٢٣ · بوابات الإغلاق — ومراجعةُ التخطّي بالاسم مرّةً أخرى

| البوابة | النتيجة |
|---|---|
| `tsc` · `eslint` · `next build` | ✅ |
| `vitest` | ✅ **٧٢٢ اختبارًا / ٦٩ ملفًّا** |
| `gate:integration` (staging) | ✅ **٢٠/٢٠** |
| e2e **الإنتاج** | ✅ **٣٣ ناجحًا · ١٠ متخطّاة** |
| e2e **staging** | ✅ **٣٨ ناجحًا · ٥ متخطّاة** |
| كنسة الوصولية (الإنتاج) | ✅ **٦١ محطة · ١٣ حوارًا · ١٠٨٠ عنصرًا · ٠ انزياحًا · بلا مخالفات** |

**وحارسا الختم — كلٌّ يعمل حيث يصحّ شرطُه، لا حيث يصادف:**

| الحارس | الإنتاج (ختمٌ مرفوع) | staging (بلا ختم) |
|---|---|---|
| ‏`:690` الإعدادات تعرض الرافع وتصرّح | ✅ يعمل | ✅ يعمل |
| ‏`:710` لا وثيقة تطبع ختمًا ما دام لا ختم | ⤫ متخطًّى **بحقّ** | ✅ يعمل |
| ‏`:751` الختمُ المرفوع يُطبع على المعتمد وحدَه | ✅ يعمل | ⤫ متخطًّى **بحقّ** |

‏فلا حارسَ معطَّلًا: كلُّ حالةٍ تُنفَّذ في البيئة التي يتحقّق فيها شرطُها. وبقيّةُ
‏المتخطَّى على staging أربعةُ `describeShowcase` (صفحة «ابدأ من هنا») تمرّ على الإنتاج،
‏وعلى الإنتاج تسعةُ `describeWrites` تمرّ على staging.

### ٢٤ · وحزمةُ ما يُرسل لم. حمزة — خمسةُ مرفقات

‏أُعيد توليدُها كلُّها من الإنتاج **بعد** إصلاحات اليوم (الختم · المعادلات · الإيضاح ·
‏الـbidi):

1. `side-by-side-field-density.png` — ورقتُه بجانب ورقتنا، والفرقُ ظاهر: ٩٦٫٦٪ «مطابق»
   ‏عندهم مقابل **٩٢٫٩٪ غير مطابق** عندنا.
2. `side-by-side-plate-load.png`
3. `ours-field-density.pdf` · 4. `ours-plate-load.pdf` — الكشفان بالختم والرمز.
5. `report-engine-plate-load.pdf` — **جديد**: ما ينتجه زرّ «تصدير PDF» بنقرة.

**والسلسلةُ مُشيت كاملة بالفكّ لا بالادّعاء:** رمزُ المرفق فُكَّ بـ`decode-printed-qr`
⇒ `/verify/da0bbc…` ⇒ «شهادة معتمدة وأصلية … الكثافة الجافة 1.672 · نسبة الدك 92.9%»
‏مع اسم العميل والمشروع.

### ٢٥ · النظرُ في **كلّ ما ينتجه النظام** ورقًا — ستّةُ أعطابٍ أخرى

‏بُنيت `scripts/look-printed.mjs`: تُحاكي وسيط الطباعة وتلتقط عقدةَ الوثيقة وحدها،
‏فتُرى الورقةُ كما تخرج من الطابعة. ومُشيت بها ١٩ وثيقة: كشوفُ الفحوص التسعة · تقريرُ
‏المحرّك · الشهادة · ثلاثُ ورقاتِ ملصقات (فارغةً ومملوءة) · الفاتورة الضريبية · سجلّ
‏الجسّة · سجلّ الدكّ المجمَّع.

**١ · رسالةُ تحقّقٍ إنجليزية على وثيقةٍ عربية.** كشفُ بروكتور طبع
«Invalid input: expected number, received undefined». ‏واللغةُ العربية **مضبوطةٌ** في
`lib/zod-ar` — لكنّ `lib/tests/types.ts` الذي يستوردها لأثرها الجانبي يُستورَد هو نفسُه
‏بـ`import type` في كلّ موضع، والمُحزِّم يمحو استيرادَ الأنواع: **أثرٌ جانبيّ في وحدةِ
‏أنواعٍ أثرٌ لا يقع**.

**٢ · وإصلاحُ الاستيراد وحدَه لم يكفِ.** نُقل إلى وحدةٍ تُستورَد لقيمتها، فمرّت
‏الاختباراتُ محلّيًّا **وبقيت الرسالة إنجليزية على الإنتاج**: `z.config` حالةٌ في نسخةِ
‏الوحدة، وحزمُ الخادم قد يُحمّل المخطّطات في نسخةٍ أخرى. فصارت الترجمةُ تُبنى من
`issue.code` ‏نفسِه — لا رهانَ على ترتيب تحميل. ومعها اسمُ الخانة: «قيمة مطلوبة» بلا
‏موضعٍ تترك الفنّيَّ يبحث في نموذجٍ فيه عشراتُ الخانات.

**٣ · رمزُ الفاتورة الضريبية لم يكن يُفكّ.** قِيس بفاكٍّ حقيقيّ: ١٥٠×١٥٠ لحمولةٍ من
٥٤٠ ‏محرفًا **لا تُفكّ عند أيّ تكبير**. والعلّةُ فرضُ عرضٍ بالبكسل: التحجيمُ إلى مقاسٍ
‏ليس مضاعفًا صحيحًا لعدد المربّعات يُذيب الحوافّ — والفكُّ **غيرُ مطّرد** مع العرض
(‏طولُ ١٢٠٠ يُفكّ عند ٥٢٠ و٧٦٠ ويسقط عند ٦٤٠). صار التصييرُ بـ`scale`، وأُثبت الفكُّ
‏على خمسة أطوالٍ من ٢٠٠ إلى ١٨٠٠ محرفًا. **وهذه ثاني مرّة يخرج فيها رمزٌ ميّت على وثيقة
‏عميل.**

**٤ · نصُّ الشهادة كان مؤنّثًا لمذكّر:** «تقرير اختبار مفرد … معتمدة وصحيحة». والعلاجُ
‏ليس جدولَ أجناسٍ يتبع كلّ نوعٍ جديد، بل جملةٌ **لا تُسند صفةً إلى النوع أصلًا**.

**٥ · ورقةُ الملصقات تطبع بياضًا** حين لا يُختَر شيء — الشرحُ داخل `print:hidden`.
**٦ · وعمودُ «العيّنات» في سجلّ الجسّة** أبيضُ بلا كلمة، بينما جارُه يقول «لا توجد
‏قراءات SPT». عمودٌ بعنوانٍ وبلا محتوًى يُقرأ **نقصًا في التسجيل** لا غيابًا للعيّنات.

### ٢٦ · وما رأيتُه سليمًا

‏كشوفُ الفحوص التسعة تخرج بمستوى المختبرات: SPT بمقطعٍ ليثولوجيّ ومنسوبِ مياهٍ ومنحنى
N ‏مع العمق · CBR بجدول الاختراق ومنحنى الإجهاد–الغوص وعلامتَي ٢٫٥٤/٥٫٠٨ · التدرّج
‏بمغلَّفٍ أعلى وأدنى ومعاملات D10/D30/D60 وCu وCc · الكثافة الحقلية طبقَ ورقة المالك
‏حرفًا · الشهادة بختمٍ وباركود وQR وبصمة SHA-256. وشاراتُ «تقديري — غير مُتحقَّق منه
‏مستقلًّا» في مواضعها، وقاعدةُ القرار مطبوعةٌ تحت كلّ حكم.

**بوابات:** `vitest` ✅ **٧٣٤ اختبارًا / ٧٢ ملفًّا** · `tsc` · `eslint` · `next build` ✅ ·
‏الكنسة ✅ **٦١ محطة · ١٠٨٨ عنصرًا · ٠ انزياحًا · بلا مخالفات**.

## 2026-09-05 — P4 بند ٠: المسحُ مفتوحٌ بلا قيد · والحدُّ ينتقل إلى التخمين ويصير ذرّيًّا

**أمرُ المالك:** «أيّ حد يعمله scan يقدر يدخل ويشوف كلّ شيء — لا عوائق ولا قيود على
الشخص الماسح أيًّا كان». نُفِّذ ونُشر (`906a0d2` + هجرة `0038` على staging والإنتاج).

### ثلاثةُ عيوبٍ مقيسة، لا مفترَضة

1. **السقفُ كان يقع على الماسح الشرعيّ** — ٦٠/IP/٢٤س، **يُحتسب فيه النجاحُ بالرمز
   الصحيح** (صفٌّ يُدرَج في `certificate_scans` عند النجاح كما عند الفشل). مكتبُ مقاولٍ
   خلف IP واحد يستهلكه للمنشأة كلِّها؛ وCGNAT مشغّلي الجوّال أسوأ.
   ⇒ **مسارُ الرمز المطبوع بلا سقفٍ إطلاقًا** (يُحلّ **قبل** أيّ عدّ).
2. **ولم يكن يمنع من يجب منعه** — `p_ip` يرسله المستدعي، والدالّة ممنوحةٌ لـ`anon`
   ومفتاحُه في حزمة المتصفّح. ⇒ سُحبت المنحة عن **`public`** (وهي الافتراض في Postgres:
   سحبُها عن `anon`/`authenticated` وحدَهما **لا يغلق شيئًا**) وعنهما، ومُنحت
   لـ`service_role`؛ والصفحةُ تنادي بعميلٍ خادميّ، والعنوانُ يُشتقّ في
   `src/lib/cert/client-ip.ts` من رأس المنصّة — **مع طيّ IPv6 إلى `/64`**، وإلّا فكلُّ
   طلبٍ دلوٌ جديد والحدُّ لا يعدّ شيئًا وهو يبدو قائمًا.
3. **والعدُّ كان سباقَ قراءةٍ ثمّ كتابة** — `count` ثمّ `if` ثمّ `insert`: المتوازيات تقرأ
   العددَ نفسَه فتمرّ كلُّها. صار عبارةً ذرّيةً واحدة على `verify_guess_counters`
   (`insert … on conflict do update … returning`).

**والرقمُ المتسلسل يبقى مختصرًا** — من يمسح يحمل الوثيقة، ومن يكتب رقمًا يُخمِّن.

### تصحيحٌ لخطأٍ ارتكبتُه في التخطيط
نسبتُ إلى م. حمزة عباراتٍ («العميل يمسح الكود ويرى تقريره مباشرة» · «أي شخص يمسحه
يوصل لرابط التحقق») هي في النصّ من **`[17] ASSISTANT`** و**`[53] ASSISTANT`** — كتبها
نموذجٌ سابق. الذي قاله حمزة نصًّا (`[16] USER`، سطر ٢٣٥): «ابغى يكون في **باركود لكل
معاملة ورقم تسلسلي**». وبناءُ قرارٍ أمنيّ على كلامٍ منسوبٍ خطأً من صنف «مصدرٌ أوّليّ أو
لا شيء» — وقعتُ فيه وأُصحّحه.

### بوّابةُ القبول — `scripts/verify-scan-open.mjs` · ١٥ فحصًا على staging
منها: `has_function_privilege` لـ`anon`/`authenticated` = false · **و`PUBLIC` من
`aclexplode` = false** · **ونداءُ REST حقيقيّ بمفتاح anon يجب أن يفشل** · و٢٠٠ مسحةً من
دلوٍ واحد كلُّها تنجح بالحمولة الكاملة · ولا تُحتسب في عدّاد التخمين · و٢٤ محاولةً
متزامنة تُعدّ ٢٤ بالضبط (بلا تحديثٍ ضائع).

**وأُثبت أنّ البوّابة تكشف:** أُعيدت المنحةُ لـ`anon` على staging فاحمرّ الفحصان
(المنحة والنداء المباشر)، ثمّ سُحبت فعادا خضراوين.

**وعلى الإنتاج:** `anon`/`authenticated`/`PUBLIC` كلُّها `false`، `service_role` `true`،
ونداءُ REST المباشر بمفتاح anon يردّ **401**.

### وحارسٌ قائمٌ أمسكني
`migrations-calendar.test.ts` رفض `current_date` في الهجرة وطلب `public.riyadh_today()` —
فنافذةُ العدّ كانت سترتدّ الساعة ٣ فجرًا بتوقيت الرياض. صُحّح.

### عائقٌ يُقال الآن — مضيفُ الرمز المطبوع

الرمزُ المطبوع يشير إلى **`https://juhood-pro.vercel.app/verify/…`** (‏`FALLBACK_SITE_URL`،
ولا نطاقَ مخصَّص على المشروع: `domains` كلُّها `*.vercel.app`). وأمامه طبقتان لا نملكهما:
- **`ssoProtection.enabled = true`** بنمط `all_except_custom_domains` على المشروع.
- **تخفيفُ Vercel التكيّفيّ**: طلباتي المتلاحقة اليوم استدعت `X-Vercel-Mitigated: challenge`
  فصار **كلُّ الموقع 403** من عنواني — صفحةُ «Vercel Security Checkpoint». (عارضٌ ومحصورٌ
  بعنواني، لكنّه يُظهر أنّ بين الماسح وبيننا حارسًا لا نتحكّم فيه.)

⇒ **الطريقُ الوحيد لضمان «لا عوائق على الماسح» هو نطاقٌ مخصَّص** (شراء + DNS + قرارُ
المالك)، ثمّ ضبطُ `NEXT_PUBLIC_SITE_URL` عليه. مسجَّلٌ كعائقٍ ينتظر قرارَه، ولا يُدَّعى
أنّه محلول.

## 2026-09-05 (٢) — P4 الخطوة ١: الجدولُ صار جدولَ إكسل · والخريطةُ العكسية مُصرَّحةٌ ومقيسة

### المصدرُ الذي فاتني: النموذجُ المعتمد
`_spec_source/prototypes/proto_43_2.html` — وردّ م. حمزة على جدول مزايا الإكسل بكلمة
«**نفذ**». فهو **مواصفةٌ معتمدة** لا اقتراح، وفيه: شاشةٌ مستقلّة «جداول Excel» · **شريطُ
معادلة** · **عناوين A·B·C وأرقامُ صفوف** · خليّةٌ محدَّدة بإطارٍ ذهبيّ · تمييزُ المعادلات
بلون · رسمٌ أسفل الجدول. ولم يكن عندنا شيءٌ من ذلك.

### ما بُني (‏`73bc03f` · `e93a1d3` · `a1df2ab` · `f0605dc`)

**مطبِّعٌ واحد** `lib/sheet/cell-input.ts` — كان اثنين: المستوردُ يقرأ `1٫67` والشاشةُ
ترفضها صامتةً. و`to-raw.toNumber` صار يُعيد تصديره، فالاتّفاقُ بنيويّ.

**ورفضُ الملتبس** — كان الحذفُ الأعمى للفواصل يُنتج `1,67 → 167` (‏**مئةَ ضعف**) و`1 2 → 12`.
‏صار القبولُ بأنماطٍ صريحة، والالتباسُ الباقي (`1,234`) **مُعلَنٌ في التوثيق**.

**منطقُ الجدول خارج المكوّن** `lib/sheet/grid-nav.ts` — حركةٌ منطقية لا بصرية (‏`A` يمينًا،
‏والسهمُ الأيمن يقرّب منه) · `planPaste` يقول **ما لم يُلصق ولماذا بعناوينه** · نسخٌ TSV.

**الخريطةُ العكسية مُصرَّحةٌ لا مشتقّة** — قلتُ في التخطيط إنّها تُشتقّ من `placed`،
**وهذا مستحيل**: فيه `{row, cols}` فقط. فصار `XlRow.src` يُصرَّح في السطر الذي يقرأ
القيمة (٣٤ صفًّا / ٨ أوراق)، و**غيابُه يعني: لا يُحفَظ** — فالنسيانُ يُقفل لا يفتح.

⇒ وانفصل مفهومان كانا واحدًا: `kind:"input"` = تُحرَّر مسوّدةً · `save` = تُكتب في الفحص.
   · `plate_load: p,s` من `summary.curve` — **مخرجاتٌ محسوبة**، حفظُها يجعل مشتقًّا «قياسًا».
   · `cbr` **بلا خليّةٍ واحدة قابلةٍ للحفظ**: ثابتان معياريّان · `area`/`zero` لهما افتراض ·
     `pen`/`load` مصفوفتُهما **مُرشَّحة** فرقمُ العمود ≠ فهرسُ العنصر.

**والمسارُ يُقاس لا يُصدَّق** (`source-map.test.ts`): يُقرأ `raw` من كلّ مسارٍ مصرَّح
ويُشترط تطابقُ الرقم. **وأُثبت أنّه يكشف**: بُدّل `wet_soil_g` بحقلٍ **مجاورٍ موجود**
(`can_g`) فاحمرّ. وجردُ «يُحرَّر ولا يُحفَظ» مثبَّتٌ بالاسم — وهو الذي أمسك `sieve.total`
‏المبنيَّ يدًا خارج `input()`.

**والمكوّن** `sheet-grid.tsx`: عناوين A1 مطابقةٌ للملفّ · شريطُ معادلة · إطارٌ ذهبيّ ·
‏أسهم/Tab/Enter/Ctrl+سهم/Shift · **Ctrl+C** إلى TSV · **Ctrl+V** لصقُ كتلة · ومفتاحُ
‏ألوانٍ يقول حدَّ الثقة: بيضاء تُحفَظ · زرقاء محسوبة · **صفراء تُجرَّب ولا تُحفَظ**.
`live-sheet.tsx` ‏حُذف.

### وعطبان لم يظهرا إلّا بالنظر بعد النشر (`look-sheet.mjs`)
1. **«الأسهم تعمل كما في إكسل» كان ادّعاءً غير صحيح**: كلُّ خانةِ قياسٍ حقلُ إدخال،
   ‏والشرطُ كان «داخل حقلٍ ⇒ لا تنقّل» ⇒ الخليّةُ **لا تتحرّك أفقيًّا أبدًا**. قِيس:
   `D6 → ↓ → D7 → ← → D7`. ‏صار كسلوك إكسل: المؤشّرُ يمشي في النصّ ثمّ ينتقل عند الحافّة.
2. **على ٣٩٠px الأرقامُ كلُّها خارج الشاشة** — العناوينُ تملأها، فالورقةُ تُعرض بلا ما فيها.
   ‏فيُخفى عمودُ `Item` الإنجليزي **ومعه حرفُه** (‏A · C · D — كما يعرض إكسل عمودًا مخفيًّا).

### قياس
`vitest` **٧٩٨** (كانت ٧٣٤ أوّل اليوم) · tsc · eslint · build · وبوّابةُ المسح ١٦/١٦.
