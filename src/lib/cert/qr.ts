import "server-only";
import QRCode from "qrcode";
import { toBuffer as bwipToBuffer } from "bwip-js/node";

/**
 * Certificate QR / barcode generation (server-only).
 *
 * IMPORTANT: the verify URL baked into a QR is PERMANENT once a stamp is printed.
 * It must point at the PRODUCTION domain regardless of the environment that issued
 * the certificate — otherwise a stamp printed from a dev/preview session ships a dead
 * link forever. So the base defaults to https://jpro.sa and only an explicit
 * NEXT_PUBLIC_SITE_URL (set to the real domain) overrides it.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://jpro.sa"
).replace(/\/+$/, "");

const BRAND_NAVY = "#01122C";

/** Public verification URL for a certificate code (cert number or token). */
export function verifyUrl(code: string): string {
  return `${SITE_URL}/verify/${encodeURIComponent(code)}`;
}

/** PNG data URL of a QR encoding the public verify URL (navy on white, brand-styled). */
export async function qrDataUrl(code: string, size = 240): Promise<string> {
  return QRCode.toDataURL(verifyUrl(code), {
    width: size,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: BRAND_NAVY, light: "#FFFFFF" },
  });
}

/** PNG data URL of a Code-128 barcode of the certificate number (for legacy scanners). */
export async function barcodeDataUrl(text: string): Promise<string> {
  const png = await bwipToBuffer({
    bcid: "code128",
    text,
    scale: 3,
    height: 12,
    includetext: true,
    textxalign: "center",
    textsize: 9,
    paddingwidth: 4,
    paddingheight: 2,
  });
  return `data:image/png;base64,${png.toString("base64")}`;
}
