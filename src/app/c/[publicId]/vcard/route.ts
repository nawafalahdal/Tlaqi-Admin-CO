import { NextResponse } from "next/server";
import { contactExtrasFor, publicCardView, vcardFor } from "@/lib/digitalCard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** «حفظ جهة الاتصال» — vCard بما اختار صاحبُ البطاقة إظهارَه، ورقمُه وصورتُه إن اختار إضافتهما */
export async function GET(_request: Request, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const view = await publicCardView(publicId);
  if (!view) return new NextResponse(null, { status: 404 });
  return new NextResponse(vcardFor(view, await contactExtrasFor(view)), {
    status: 200,
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": 'attachment; filename="tlaqi-contact.vcf"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
