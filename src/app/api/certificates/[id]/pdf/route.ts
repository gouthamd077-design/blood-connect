import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { generateCertificatePdf } from "@/lib/services/certificate-pdf";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { id } = await context.params;
  const store = getStore();
  const cert = await store.getCertificate(id);
  if (!cert) {
    return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  }

  // Certificates are private by default; only the owning donor or admin may download unless donor made achievements public
  const donor = await store.getDonorProfile(cert.donorUid);
  const canDownload =
    user.uid === cert.donorUid ||
    user.role === "admin" ||
    Boolean(donor?.achievementsPublic);

  if (!canDownload) {
    return NextResponse.json(
      { error: "This certificate is private." },
      { status: 403 }
    );
  }

  const pdfBytes = await generateCertificatePdf(cert);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${cert.id}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
