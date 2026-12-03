import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicCardView } from "@/lib/digitalCard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** صورةُ صاحب البطاقة — للبطاقة المفعّلة التي اختار صاحبُها إظهارَ صورتها وحدها.
 *  بمسارها الخاص: مسارُ الصور الداخلي (`/api/avatar`) يبقى بجلسة. ولا يُقدَّم إلا PNG/JPEG/WebP — لا SVG
 *  (يحمل شيفرةً تُنفَّذ على نطاقنا). والتخزينُ قصير وخاص: إن أخفاها صاحبُها لم تبقَ في وسيطٍ مشترك. */
export async function GET(_request: Request, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const view = await publicCardView(publicId);
  if (!view?.hasPhoto) return new NextResponse(null, { status: 404 });
  const card = await prisma.digitalCard.findUnique({
    where: { publicId },
    select: { member: { select: { avatarData: true } }, user: { select: { avatarData: true } } },
  });
  const dataUrl = card?.member?.avatarData ?? card?.user?.avatarData;
  const match = dataUrl ? /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(dataUrl) : null;
  if (!match) return new NextResponse(null, { status: 404 });
  const bytes = Buffer.from(match[2], "base64");
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": match[1].toLowerCase(),
      "Content-Length": String(bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=600",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
