/**
 * ‏**محرّك معادلات A1 — نظام إكسل داخل التطبيق.**
 *
 * ‏طلبُ م. حمزة نصًّا: «وفية نظام اكسل اقدر اشتغل المعادلات» (رسالة ٢٢)، وأعادها في ٤٨.
 * ‏وكان ما عنده ملفًّا **ينزّله** ليشتغل في إكسل — لا جدولًا يشتغل فيه داخل التطبيق.
 *
 * ‏**لماذا محرّكٌ خاصّ بدل مكتبة:**
 *  · `hyperformula` رخصتها **GPL-3.0-only** — ممنوعةٌ بلا قرار شراءٍ موثّق.
 *  · `univer` ‏(Apache-2.0) وزنُها ٧٫٥ ميغابايت، و**دعمُ RTL لمحتوى الورقة عندها ما زال
 *    قيد التطوير** (الواجهةُ وحدها مُكيَّفة) — وتطبيقُنا عربيٌّ من اليمين بالكامل.
 *  · وأوراقُنا تستعمل **١٣ دالّة معدودة** لا مكتبةَ إكسل كاملة.
 *
 * ‏**وحدُّ الثقة صريح:** هذا المحرّك **ليس مرجعًا**. مرجعُ الأرقام محرّكُ الحساب في
 * `lib/tests/…/calc.ts`، والشاهدُ عليه إكسل وLibreOffice. ولذلك يقارن
 * `scripts/cross-check-excel/run.mts` هذا المحرّكَ **أيضًا** بما يُعيده إكسل على نفس
 * ‏الورقة: فإن اختلف، فالعيبُ هنا ويُصلَح — لا يُبرَّر.
 *
 * ‏الدوالّ المدعومة: SUM · AVERAGE · MIN · MAX · COUNT · ROUND · IF · LOG10 · ABS ·
 * SQRT · ISNUMBER · INDEX · MATCH · OFFSET · SLOPE · INTERCEPT · FORECAST · LINEST.
 */

export type CellValue = number | string | null;

type ErrVal = { err: string };
/** ‏قيمةٌ داخليّة: رقم، نصّ، خطأ، أو مصفوفة (ناتج LINEST مثلًا). */
type Val = number | string | ErrVal | Val[];

const isErr = (v: unknown): v is ErrVal =>
  typeof v === "object" && v !== null && !Array.isArray(v) && "err" in (v as object);
const ERR = (e: string): ErrVal => ({ err: e });

// ── مراجع A1 ────────────────────────────────────────────────────────────────

export function colToNum(s: string): number {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

export function numToCol(i: number): string {
  let s = "";
  let x = i;
  while (x > 0) {
    const r = (x - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

const A1_RE = /^\$?([A-Za-z]+)\$?(\d+)$/;

export function parseA1(a: string): { col: number; row: number } | null {
  const m = A1_RE.exec(a.trim());
  return m ? { col: colToNum(m[1]), row: Number(m[2]) } : null;
}

// ── مُعجَم ──────────────────────────────────────────────────────────────────

type Tok =
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "ref"; v: string }
  | { t: "range"; a: string; b: string }
  | { t: "fn"; v: string }
  | { t: "op"; v: string }
  | { t: "lp" }
  | { t: "rp" }
  | { t: "comma" };

function lex(src: string): Tok[] | ErrVal {
  const s = src.trim();
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " ") { i++; continue; }
    if (c === "(") { out.push({ t: "lp" }); i++; continue; }
    if (c === ")") { out.push({ t: "rp" }); i++; continue; }
    if (c === "," || c === ";") { out.push({ t: "comma" }); i++; continue; }
    if (c === '"') {
      let j = i + 1;
      let buf = "";
      while (j < s.length && s[j] !== '"') { buf += s[j]; j++; }
      if (j >= s.length) return ERR("#PARSE!");
      out.push({ t: "str", v: buf });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] ?? ""))) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      if (s[j] === "E" || s[j] === "e") {
        let k = j + 1;
        if (s[k] === "+" || s[k] === "-") k++;
        if (/[0-9]/.test(s[k] ?? "")) { j = k; while (j < s.length && /[0-9]/.test(s[j])) j++; }
      }
      out.push({ t: "num", v: Number(s.slice(i, j)) });
      i = j;
      continue;
    }
    if (/[A-Za-z$]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9$._]/.test(s[j])) j++;
      const word = s.slice(i, j);
      if (s[j] === "(") { out.push({ t: "fn", v: word.toUpperCase() }); i = j; continue; }
      if (s[j] === ":") {
        let k = j + 1;
        while (k < s.length && /[A-Za-z0-9$]/.test(s[k])) k++;
        const b = s.slice(j + 1, k);
        if (!parseA1(word) || !parseA1(b)) return ERR("#REF!");
        out.push({ t: "range", a: word, b });
        i = k;
        continue;
      }
      if (parseA1(word)) { out.push({ t: "ref", v: word }); i = j; continue; }
      const up = word.toUpperCase();
      if (up === "TRUE" || up === "FALSE") { out.push({ t: "num", v: up === "TRUE" ? 1 : 0 }); i = j; continue; }
      return ERR("#NAME?");
    }
    const two = s.slice(i, i + 2);
    if (two === "<=" || two === ">=" || two === "<>") { out.push({ t: "op", v: two }); i += 2; continue; }
    if ("+-*/^%&<>=".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    return ERR("#PARSE!");
  }
  return out;
}

// ── مُحلِّل ────────────────────────────────────────────────────────────────

type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "ref"; a: string }
  | { k: "range"; a: string; b: string }
  | { k: "fn"; name: string; args: Node[] }
  | { k: "bin"; op: string; l: Node; r: Node }
  | { k: "un"; op: string; e: Node };

const PREC: Record<string, number> = {
  "<": 1, ">": 1, "=": 1, "<=": 1, ">=": 1, "<>": 1,
  "&": 2,
  "+": 3, "-": 3,
  "*": 4, "/": 4,
  "^": 5,
};

function parse(toks: Tok[]): Node | ErrVal {
  let p = 0;

  function primary(): Node | ErrVal {
    const t = toks[p];
    if (!t) return ERR("#PARSE!");
    if (t.t === "num") { p++; return { k: "num", v: t.v }; }
    if (t.t === "str") { p++; return { k: "str", v: t.v }; }
    if (t.t === "ref") { p++; return { k: "ref", a: t.v }; }
    if (t.t === "range") { p++; return { k: "range", a: t.a, b: t.b }; }
    if (t.t === "op" && (t.v === "-" || t.v === "+")) {
      p++;
      const e = unary();
      if (isErr(e)) return e;
      return { k: "un", op: t.v, e };
    }
    if (t.t === "lp") {
      p++;
      const e = expr(0);
      if (isErr(e)) return e;
      if (toks[p]?.t !== "rp") return ERR("#PARSE!");
      p++;
      return e;
    }
    if (t.t === "fn") {
      const name = t.v;
      p++;
      if (toks[p]?.t !== "lp") return ERR("#PARSE!");
      p++;
      const args: Node[] = [];
      if (toks[p]?.t !== "rp") {
        for (;;) {
          const a = expr(0);
          if (isErr(a)) return a;
          args.push(a);
          if (toks[p]?.t === "comma") { p++; continue; }
          break;
        }
      }
      if (toks[p]?.t !== "rp") return ERR("#PARSE!");
      p++;
      return { k: "fn", name, args };
    }
    return ERR("#PARSE!");
  }

  function unary(): Node | ErrVal {
    const e = primary();
    if (isErr(e)) return e;
    const nxt = toks[p];
    // ‏لاحقةُ النسبة المئوية: 50% = 0.5
    if (nxt && nxt.t === "op" && nxt.v === "%") { p++; return { k: "un", op: "%", e }; }
    return e;
  }

  function expr(min: number): Node | ErrVal {
    let l = unary();
    if (isErr(l)) return l;
    for (;;) {
      const t = toks[p];
      if (!t || t.t !== "op" || PREC[t.v] == null || PREC[t.v] < min) break;
      const op = t.v;
      const prec = PREC[op];
      p++;
      // ‏^ يمينيّ التجميع، وبقيّتها يساريّة.
      const r = expr(op === "^" ? prec : prec + 1);
      if (isErr(r)) return r;
      l = { k: "bin", op, l, r };
    }
    return l;
  }

  const e = expr(0);
  if (isErr(e)) return e;
  if (p !== toks.length) return ERR("#PARSE!");
  return e;
}

// ── التقييم ────────────────────────────────────────────────────────────────

export type CellReader = (addr: string) => CellValue;

const flat = (v: Val): Val[] => (Array.isArray(v) ? v.flatMap(flat) : [v]);

function nums(vs: Val[]): number[] {
  const out: number[] = [];
  for (const v of flat(vs)) if (typeof v === "number" && Number.isFinite(v)) out.push(v);
  return out;
}

function toNum(v: Val): number | ErrVal {
  if (isErr(v)) return v;
  if (Array.isArray(v)) return v.length ? toNum(v[0]) : ERR("#VALUE!");
  if (typeof v === "number") return v;
  if (v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : ERR("#VALUE!");
}

const scalar = (v: Val): number | string =>
  Array.isArray(v) ? (v.length ? scalar(v[0]) : "") : isErr(v) ? "" : v;

function rangeAddrs(a: string, b: string): string[] {
  const p1 = parseA1(a);
  const p2 = parseA1(b);
  if (!p1 || !p2) return [];
  const out: string[] = [];
  for (let r = Math.min(p1.row, p2.row); r <= Math.max(p1.row, p2.row); r++) {
    for (let c = Math.min(p1.col, p2.col); c <= Math.max(p1.col, p2.col); c++) {
      out.push(`${numToCol(c)}${r}`);
    }
  }
  return out;
}

/** ‏الانحدار الخطّي البسيط — أساسُ SLOPE و INTERCEPT و FORECAST. */
function linreg(ys: number[], xs: number[]): { m: number; b: number } | ErrVal {
  const n = Math.min(ys.length, xs.length);
  if (n < 2) return ERR("#DIV/0!");
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  if (den === 0) return ERR("#DIV/0!");
  const m = num / den;
  return { m, b: my - m * mx };
}

/**
 * ‏انحدارٌ متعدّد بالمربّعات الصغرى عبر المعادلات السويّة (Gauss-Jordan).
 * ‏يُعيد المعاملات **بترتيب إكسل**: آخرُ متغيّرٍ أوّلًا، ثم ما قبله، ثم الثابت.
 */
function linest(ys: number[], xrows: number[][]): number[] | ErrVal {
  const k = xrows.length;
  const n = ys.length;
  if (!k || n < k + 1) return ERR("#VALUE!");
  const X: number[][] = [];
  for (let i = 0; i < n; i++) X.push([...xrows.map((c) => c[i]), 1]);
  const p = k + 1;
  const A: number[][] = Array.from({ length: p }, () => new Array(p + 1).fill(0));
  for (let r = 0; r < p; r++) {
    for (let c = 0; c < p; c++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += X[i][r] * X[i][c];
      A[r][c] = s;
    }
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][r] * ys[i];
    A[r][p] = s;
  }
  for (let c = 0; c < p; c++) {
    let piv = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-12) return ERR("#DIV/0!");
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c];
    for (let j = c; j <= p; j++) A[c][j] /= d;
    for (let r = 0; r < p; r++) {
      if (r === c) continue;
      const f = A[r][c];
      if (!f) continue;
      for (let j = c; j <= p; j++) A[r][j] -= f * A[c][j];
    }
  }
  const coef = A.map((r) => r[p]);
  const slopes = coef.slice(0, k).reverse();
  return [...slopes, coef[k]];
}

type Ctx = { read: CellReader };

function evalNode(n: Node, ctx: Ctx): Val {
  switch (n.k) {
    case "num": return n.v;
    case "str": return n.v;
    case "ref": {
      const v = ctx.read(n.a);
      return v == null ? 0 : v;
    }
    case "range":
      return rangeAddrs(n.a, n.b).map((a) => {
        const v = ctx.read(a);
        return v == null ? "" : v;
      });
    case "un": {
      const e = evalNode(n.e, ctx);
      const x = toNum(e);
      if (isErr(x)) return x;
      if (n.op === "-") return -x;
      if (n.op === "%") return x / 100;
      return x;
    }
    case "bin": {
      const l = evalNode(n.l, ctx);
      const r = evalNode(n.r, ctx);
      if (isErr(l)) return l;
      if (isErr(r)) return r;
      if (n.op === "&") return `${String(scalar(l))}${String(scalar(r))}`;
      if (["<", ">", "=", "<=", ">=", "<>"].includes(n.op)) {
        const a = scalar(l);
        const b = scalar(r);
        const cmp = typeof a === "number" && typeof b === "number"
          ? (a < b ? -1 : a > b ? 1 : 0)
          : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
        switch (n.op) {
          case "=": return cmp === 0 ? 1 : 0;
          case "<>": return cmp !== 0 ? 1 : 0;
          case "<": return cmp < 0 ? 1 : 0;
          case ">": return cmp > 0 ? 1 : 0;
          case "<=": return cmp <= 0 ? 1 : 0;
          default: return cmp >= 0 ? 1 : 0;
        }
      }
      const a = toNum(l);
      const b = toNum(r);
      if (isErr(a)) return a;
      if (isErr(b)) return b;
      switch (n.op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": return b === 0 ? ERR("#DIV/0!") : a / b;
        case "^": return a ** b;
        default: return ERR("#PARSE!");
      }
    }
    case "fn": return evalFn(n, ctx);
  }
}

function evalFn(n: { name: string; args: Node[] }, ctx: Ctx): Val {
  const { name, args } = n;

  // ‏IF لا يُقيَّم فرعاه معًا — وإلّا انفجرت القسمةُ على صفرٍ في فرعٍ لا يُسلَك أصلًا.
  if (name === "IF") {
    if (args.length < 2) return ERR("#VALUE!");
    const c = toNum(evalNode(args[0], ctx));
    if (isErr(c)) return c;
    if (c !== 0) return evalNode(args[1], ctx);
    return args.length > 2 ? evalNode(args[2], ctx) : 0;
  }

  const A = args.map((a) => evalNode(a, ctx));
  for (const a of A) if (isErr(a)) return a;

  switch (name) {
    case "SUM": return nums(A).reduce((s, x) => s + x, 0);
    case "COUNT": return nums(A).length;
    case "AVERAGE": {
      const v = nums(A);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : ERR("#DIV/0!");
    }
    case "MIN": { const v = nums(A); return v.length ? Math.min(...v) : 0; }
    case "MAX": { const v = nums(A); return v.length ? Math.max(...v) : 0; }
    case "ABS": { const x = toNum(A[0]); return isErr(x) ? x : Math.abs(x); }
    case "SQRT": { const x = toNum(A[0]); return isErr(x) ? x : x < 0 ? ERR("#NUM!") : Math.sqrt(x); }
    case "ISNUMBER": return typeof scalar(A[0]) === "number" ? 1 : 0;
    case "LOG10": {
      const x = toNum(A[0]);
      if (isErr(x)) return x;
      return x > 0 ? Math.log10(x) : ERR("#NUM!");
    }
    case "ROUND": {
      const x = toNum(A[0]);
      const d = toNum(A[1] ?? 0);
      if (isErr(x)) return x;
      if (isErr(d)) return d;
      const f = 10 ** d;
      // ‏إكسل يقرّب النصفَ **بعيدًا عن الصفر**، بخلاف Math.round الذي يميل للأعلى دائمًا.
      const scaled = Math.abs(x) * f;
      return (Math.sign(x) * Math.round(scaled + (scaled * Number.EPSILON))) / f;
    }
    case "INDEX": {
      const arr = flat(A[0]);
      if (A.length > 2) {
        const c = toNum(A[2]);
        if (isErr(c)) return c;
        // ‏مصفوفةُ LINEST صفٌّ واحد ⇒ الفهرسةُ الفعّالة بالعمود.
        return arr[c - 1] ?? ERR("#REF!");
      }
      const r = toNum(A[1] ?? 1);
      if (isErr(r)) return r;
      return arr[r - 1] ?? ERR("#REF!");
    }
    case "MATCH": {
      const target = toNum(A[0]);
      if (isErr(target)) return target;
      const arr = nums([A[1]]);
      const type = A.length > 2 ? toNum(A[2]) : 1;
      if (isErr(type)) return type;
      if (type === 0) {
        const i = arr.findIndex((v) => v === target);
        return i < 0 ? ERR("#N/A") : i + 1;
      }
      if (type === 1) {
        // ‏تصاعديّ: أكبرُ قيمةٍ ≤ الهدف.
        let idx = -1;
        for (let i = 0; i < arr.length; i++) { if (arr[i] <= target) idx = i; else break; }
        return idx < 0 ? ERR("#N/A") : idx + 1;
      }
      // ‏type = -1، تنازليّ: أصغرُ قيمةٍ ≥ الهدف.
      let idx = -1;
      for (let i = 0; i < arr.length; i++) { if (arr[i] >= target) idx = i; else break; }
      return idx < 0 ? ERR("#N/A") : idx + 1;
    }
    case "OFFSET": {
      const base = args[0];
      if (!base || (base.k !== "ref" && base.k !== "range")) return ERR("#REF!");
      const p = parseA1(base.a);
      if (!p) return ERR("#REF!");
      const dr = toNum(A[1] ?? 0);
      const dc = toNum(A[2] ?? 0);
      if (isErr(dr)) return dr;
      if (isErr(dc)) return dc;
      const h = A.length > 3 ? toNum(A[3]) : 1;
      const w = A.length > 4 ? toNum(A[4]) : 1;
      if (isErr(h)) return h;
      if (isErr(w)) return w;
      const r0 = p.row + dr;
      const c0 = p.col + dc;
      const out: Val[] = [];
      for (let r = r0; r < r0 + Math.max(1, h); r++) {
        for (let c = c0; c < c0 + Math.max(1, w); c++) {
          const v = ctx.read(`${numToCol(c)}${r}`);
          out.push(v == null ? "" : v);
        }
      }
      return out.length === 1 ? out[0] : out;
    }
    case "SLOPE":
    case "INTERCEPT": {
      const reg = linreg(nums([A[0]]), nums([A[1]]));
      if (isErr(reg)) return reg;
      return name === "SLOPE" ? reg.m : reg.b;
    }
    case "FORECAST": {
      const x = toNum(A[0]);
      if (isErr(x)) return x;
      const reg = linreg(nums([A[1]]), nums([A[2]]));
      if (isErr(reg)) return reg;
      return reg.m * x + reg.b;
    }
    case "LINEST": {
      const ys = nums([A[0]]);
      const xNode = args[1];
      if (!xNode || xNode.k !== "range") {
        const reg = linreg(ys, nums([A[1] ?? []]));
        return isErr(reg) ? reg : [reg.m, reg.b];
      }
      const p1 = parseA1(xNode.a);
      const p2 = parseA1(xNode.b);
      if (!p1 || !p2) return ERR("#REF!");
      const r0 = Math.min(p1.row, p2.row);
      const r1 = Math.max(p1.row, p2.row);
      const c0 = Math.min(p1.col, p2.col);
      const c1 = Math.max(p1.col, p2.col);
      // ‏كلُّ صفٍّ في الكتلة متغيّرٌ مستقلّ (أوراقُنا أفقيّة: صفٌّ لكلّ متغيّر).
      const series: number[][] = [];
      for (let r = r0; r <= r1; r++) {
        const row: number[] = [];
        for (let c = c0; c <= c1; c++) {
          const v = ctx.read(`${numToCol(c)}${r}`);
          if (typeof v === "number") row.push(v);
        }
        if (row.length) series.push(row);
      }
      if (!series.length) return ERR("#VALUE!");
      const res = linest(ys, series.map((s) => s.slice(0, ys.length)));
      return isErr(res) ? res : res;
    }
    default:
      return ERR("#NAME?");
  }
}

export type EvalResult = { value: number | null; text: string | null; error: string | null };

/**
 * ‏يُقيّم معادلةً واحدة بمصدر قراءةٍ للخلايا.
 * ‏لا يعرف شيئًا عن الشبكة — فهو قابلٌ للاختبار وحده، وقابلٌ لإعادة الاستعمال في أيّ جدول.
 */
export function evaluateFormula(formula: string, read: CellReader): EvalResult {
  const src = formula.startsWith("=") ? formula.slice(1) : formula;
  const toks = lex(src);
  if (isErr(toks)) return { value: null, text: null, error: toks.err };
  const ast = parse(toks);
  if (isErr(ast)) return { value: null, text: null, error: ast.err };
  const v = evalNode(ast, { read });
  if (isErr(v)) return { value: null, text: null, error: v.err };
  const s = scalar(v);
  if (typeof s === "number") {
    return Number.isFinite(s)
      ? { value: s, text: null, error: null }
      : { value: null, text: null, error: "#NUM!" };
  }
  return { value: null, text: String(s), error: null };
}
