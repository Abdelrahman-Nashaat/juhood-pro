#  ‏الشاهد المستقلّ: حزمة `geotech` (CRAN، Kyle Elmy & Jim Kaklamanos، GPL-3).
#
#  ‏لماذا هذه: تنفيذٌ **مستقلّ تمامًا** لأربعٍ من وحداتنا (SPT، التدرّج، اللدونة،
#  ‏التصنيف)، مكتوبٌ بلغةٍ أخرى، منشورٌ على CRAN، لا علاقةَ لكاتبه بنا. وهو أقوى من أيّ
#  ‏حاسبة ويب: الشيفرة مقروءة، والتشغيل حقيقيّ لا نقلٌ منّي.
#
#  ‏وحدودُ ما يُثبته: الاتّفاق **شاهدٌ لا سلطة**. لا يرقّى حقلًا من Tier B إلى A —
#  ‏الترقية لا تكون إلا بمصدرٍ أوّليّ. والاختلافُ لا يعني خطأنا: يعني موضعًا يُحكَم فيه
#  ‏بالرجوع إلى المواصفة. (`feedback-formula-trust-model`)
#
#  ‏يُستدعى من `scripts/cross-check-external/run.mts` ولا يُشغَّل وحده.

args <- commandArgs(trailingOnly = TRUE)
pkg_dir <- args[1]   # ‏مجلّد الحزمة المستخرَجة
cases_f <- args[2]   # ‏ملف الحالات (JSON)
out_f   <- args[3]   # ‏ملف النتائج (JSON)

#  ‏نُحمّل الملفّات مباشرة: `source` يُعرّف الدوالّ ولا يحتاج تثبيتًا ولا اعتماديّات رسم.
suppressWarnings({
  source(file.path(pkg_dir, "R", "SubsurfaceExploration.R"))
  source(file.path(pkg_dir, "R", "GrainSize.R"))
  source(file.path(pkg_dir, "R", "Plasticity.R"))
})

#  ‏قارئ JSON بسيط بدل jsonlite: تفادي تثبيت حزمةٍ إضافية على جهاز المستخدم.
#  ‏الحالات يكتبها `run.mts` بصيغةٍ مسطّحة مضمونة الشكل — سطرٌ لكل حقل.
lines <- readLines(cases_f, warn = FALSE)
get <- function(key) {
  m <- grep(paste0("^", key, "="), lines, value = TRUE)
  if (length(m) == 0) return(NULL)
  sub(paste0("^", key, "="), "", m[1])
}
nums <- function(key) {
  v <- get(key)
  if (is.null(v) || v == "") return(numeric(0))
  as.numeric(strsplit(v, ",")[[1]])
}

res <- character(0)
#  ‏قيمةٌ غير عدديّة تُوقف الشاهد ولا تمرّ NA بصمت: أداةٌ تحقُّقٍ تبتلع NA تُبلِّغ
#  ‏«لم يُحسب» فيبدو كأنه نقصُ تغطية، بينما هو عطبٌ في الشاهد نفسه.
add <- function(k, v) {
  x <- suppressWarnings(as.numeric(v)[1])
  if (is.null(x) || is.na(x) || !is.finite(x)) stop(paste0("‏قيمة غير عدديّة للمفتاح ", k))
  res <<- c(res, paste0(k, "=", formatC(x, digits = 12, format = "g")))
}

# ── SPT ────────────────────────────────────────────────────────────────────
#  N60(N, Lr, Db, SS, E, metric) · N160(N60, sigma, metric)
n_spt <- length(nums("spt.N"))
if (n_spt > 0) {
  N   <- nums("spt.N");    Lr <- nums("spt.Lr_m")
  Db  <- nums("spt.Db_mm"); E  <- nums("spt.E")
  SSv <- nums("spt.SS");   sg <- nums("spt.sigma_kPa")
  for (i in seq_len(n_spt)) {
    v60 <- N60(N = N[i], Lr = Lr[i], Db = Db[i], SS = SSv[i] == 1, E = E[i], metric = TRUE)
    add(paste0("spt.n60.", i), v60)
    if (!is.na(sg[i]) && sg[i] > 0) add(paste0("spt.n160.", i), N160(N60 = v60, sigma = sg[i], metric = TRUE))
  }
}

# ── ‏التدرّج الحبيبي ────────────────────────────────────────────────────────
#  Dsize(N, size, percent) · grainSize.coefs → Cu, Cc
sz <- nums("sieve.size_mm"); pc <- nums("sieve.percent")
if (length(sz) > 1) {
  d10 <- Dsize(N = 10, size = sz, percent = pc, metric = TRUE)
  d30 <- Dsize(N = 30, size = sz, percent = pc, metric = TRUE)
  d60 <- Dsize(N = 60, size = sz, percent = pc, metric = TRUE)
  add("sieve.d10", d10); add("sieve.d30", d30); add("sieve.d60", d60)
  add("sieve.cu", d60 / d10); add("sieve.cc", d30^2 / (d10 * d60))
}

# ── ‏حدود أتربرغ ────────────────────────────────────────────────────────────
#  LL(N, w) = ‏انحدارٌ أصغريّ لـw على ln(N)، ثم القيمة عند N=25
bl <- nums("att.blows"); wc <- nums("att.w")
if (length(bl) > 1) {
  add("att.ll", LL(N = bl, w = wc, draw = FALSE))
  pl <- nums("att.pl")
  if (length(pl) == 1) add("att.pi", PI(LL = LL(N = bl, w = wc, draw = FALSE), PL = pl))
}

writeLines(res, out_f)
