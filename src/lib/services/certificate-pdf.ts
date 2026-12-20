import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { CertificateRecord } from "../types";

/**
 * Generates a clean verification PDF certificate with NO medical details and NO fake seals.
 */
export async function generateCertificatePdf(
  cert: CertificateRecord
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([842, 595]); // A4 landscape
  const { width, height } = page.getSize();

  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Canvas warm off-white border framing
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height,
    color: rgb(0.969, 0.961, 0.949), // #F7F5F2
  });

  page.drawRectangle({
    x: 36,
    y: 36,
    width: width - 72,
    height: height - 72,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.898, 0.878, 0.847),
    borderWidth: 1.5,
  });

  // Subtle top accent line in Verified green
  page.drawRectangle({
    x: 36,
    y: height - 48,
    width: width - 72,
    height: 12,
    color: rgb(0.094, 0.514, 0.294), // #18834B
  });

  // Brand label
  page.drawText("BloodConnect  |  Mandya, Karnataka", {
    x: 72,
    y: height - 102,
    size: 13,
    font: fontBold,
    color: rgb(0.745, 0.129, 0.259), // #BE2142
  });

  // Heading
  page.drawText("You Made a Difference!", {
    x: 72,
    y: height - 160,
    size: 36,
    font: fontBold,
    color: rgb(0.094, 0.514, 0.294), // #18834B
  });

  page.drawText("Verified Blood Donation Record Certificate", {
    x: 72,
    y: height - 196,
    size: 16,
    font: fontRegular,
    color: rgb(0.322, 0.376, 0.455), // #526074
  });

  // Horizontal divider
  page.drawLine({
    start: { x: 72, y: height - 220 },
    end: { x: width - 72, y: height - 220 },
    thickness: 1,
    color: rgb(0.898, 0.878, 0.847),
  });

  // Recipient name
  page.drawText("Awarded to", {
    x: 72,
    y: height - 266,
    size: 12,
    font: fontRegular,
    color: rgb(0.322, 0.376, 0.455),
  });
  page.drawText(cert.donorName, {
    x: 72,
    y: height - 304,
    size: 28,
    font: fontBold,
    color: rgb(0.098, 0.157, 0.243), // #19283E
  });

  // Detail fields
  const fields = [
    ["Facility", cert.facilityName],
    ["Donation Date", cert.donationDate],
    ["Record Status", "Verified"],
    ["Certificate ID", cert.id],
    ["Issued On", cert.issuedAt.slice(0, 10)],
  ];

  let y = height - 365;
  for (const [label, value] of fields) {
    page.drawText(`${label}:`, {
      x: 72,
      y,
      size: 12,
      font: fontBold,
      color: rgb(0.322, 0.376, 0.455),
    });
    page.drawText(String(value), {
      x: 210,
      y,
      size: 13,
      font: fontRegular,
      color: rgb(0.098, 0.157, 0.243),
    });
    y -= 28;
  }

  // Disclaimer footer
  page.drawLine({
    start: { x: 72, y: 98 },
    end: { x: width - 72, y: 98 },
    thickness: 1,
    color: rgb(0.898, 0.878, 0.847),
  });

  page.drawText(
    "This coordination record intentionally excludes medical or screening details. It is not a medical clearance certificate.",
    {
      x: 72,
      y: 74,
      size: 10,
      font: fontRegular,
      color: rgb(0.322, 0.376, 0.455),
    }
  );
  page.drawText("BloodConnect Pilot Coordination Platform", {
    x: 72,
    y: 56,
    size: 10,
    font: fontRegular,
    color: rgb(0.322, 0.376, 0.455),
  });

  return doc.save();
}
