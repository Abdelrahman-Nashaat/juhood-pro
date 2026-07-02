import "server-only";
import JSZip from "jszip";

/**
 * Fix RTL tables in a `@turbodocx/html-to-docx` output.
 *
 * turbodocx honours `direction:'rtl'` at the section/paragraph/run level (emits
 * `w:bidi` + `w:rtl`) but NEVER emits table-level `w:bidiVisual`. Per OOXML, a
 * multi-column table WITHOUT `w:bidiVisual` lays its columns out left-to-right even
 * inside an RTL section — so an Arabic results table (الخاصية | القيمة | الوحدة) would
 * render mirrored (label column on the wrong side). Table RTL is the whole reason we
 * chose turbodocx over `docx`, so this is a correctness fix, not cosmetics.
 *
 * We inject `<w:bidiVisual/>` into every `<w:tblPr>` across the document, header and
 * footer parts. This is:
 *  - additive & idempotent (only inserts when absent — turbodocx never emits it);
 *  - order-correct: in `CT_TblPrBase`, `bidiVisual` precedes `tblW`/`jc`, and
 *    turbodocx opens `<w:tblPr>` with `tblW`, so inserting right after the opening tag
 *    keeps the schema order valid (no Word "repair");
 *  - safe from double-flip: turbodocx preserves HTML cell order (label,value), so
 *    flipping the visual column direction is exactly what makes label land on the right.
 */
export async function fixDocxRtlTables(buf: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buf);
  const parts = Object.keys(zip.files).filter(
    (n) => /^word\/(document|header\d+|footer\d+)\.xml$/.test(n) && !zip.files[n].dir,
  );
  for (const name of parts) {
    const xml = await zip.file(name)!.async("string");
    if (!xml.includes("<w:tbl>")) continue;
    // 1) tables WITH <w:tblPr>: insert bidiVisual as its first child (before tblW/jc).
    let fixed = xml.replace(/<w:tblPr>(?!\s*<w:bidiVisual\b)/g, "<w:tblPr><w:bidiVisual/>");
    // 2) tables WITHOUT a <w:tblPr>: add a minimal one (tblPr must be the table's first child).
    fixed = fixed.replace(/<w:tbl>(?!\s*<w:tblPr[\s/>])/g, "<w:tbl><w:tblPr><w:bidiVisual/></w:tblPr>");
    if (fixed !== xml) zip.file(name, fixed);
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
