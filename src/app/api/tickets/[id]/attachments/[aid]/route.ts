import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { attachmentFor } from "@/lib/improvements";
import { isCandidateSession } from "@/lib/candidateGate";

export const dynamic = "force-dynamic";

/** مرفقُ ملاحظةٍ من «تال» — لصاحبها ولمن يفرز الصندوق وحدهما (`attachmentFor`).
 *
 *  ومن لا يملكه يُردّ بـ404 لا 403: لا يُعرف من الرد أن للتذكرة مرفقاً. والصورةُ تُعرض في مكانها
 *  (`inline`) بنوعها المفحوص عند الرفع، مع `nosniff` فلا يفسّرها المتصفّح شيئاً آخر،
 *  ولا تُخزَّن في ذاكرةٍ مشتركة. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; aid: string }> }) {
  const session = await auth();
  if (!session || isCandidateSession(session)) return new NextResponse(null, { status: 404 });
  const { id, aid } = await ctx.params;
  const file = await attachmentFor(session, id, aid);
  if (!file) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.fileName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
}
