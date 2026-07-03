import "server-only";
import QRCode from "qrcode";

/**
 * Render the ZATCA Phase-2 QR as a PNG data URL. The QR content is the base64 TLV string exactly
 * as produced by the signer / returned in the cleared invoice — scanners decode it to the 9 tags.
 * Unlike the certificate QR (which bakes a verify URL), this encodes the TLV verbatim.
 */
export async function zatcaQrDataUrl(tlvBase64: string, size = 200): Promise<string> {
  return QRCode.toDataURL(tlvBase64, {
    width: size,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#01122C", light: "#FFFFFF" },
  });
}
