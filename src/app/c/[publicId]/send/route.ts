import { NextResponse } from "next/server";
import { whatsappRedirectFor, PUBLIC_ID_RE, VISITOR_MESSAGE_MAX, VISITOR_NAME_MAX } from "@/lib/digitalCard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** **رسالةُ الزائر ← واتساب صاحب البطاقة** — لا تُخزَّن ولا تُرسَل من المنصّة.
 *
 *  يتحقّق الخادمُ من الاسم والرسالة والموافقة، ثم يُحوِّل (303) إلى `wa.me` برسالةٍ جاهزة يُرسلها الزائرُ بنفسه من
 *  واتسابه. فرقمُ صاحب البطاقة لا يظهر في الصفحة ولا يُجمع من شيفرتها، ولا تمرّ الرسالةُ بقاعدة البيانات ولا بالسجلّات.
 *  وما كان ناقصاً يعود إلى البطاقة بتنبيه (`?e=1`)، ومطفأةٌ أو بلا موافقة صاحبها ⇒ ٤٠٤. */
export async function POST(request: Request, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  if (!PUBLIC_ID_RE.test(publicId)) return new NextResponse(null, { status: 404 });
  const origin = new URL(request.url).origin;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.redirect(new URL(`/c/${publicId}?e=1#message`, origin), 303);
  }
  const str = (k: string, max: number) => {
    const v = form.get(k);
    return typeof v === "string" ? v.slice(0, max) : "";
  };
  const name = str("name", VISITOR_NAME_MAX).trim();
  const org = str("org", VISITOR_NAME_MAX).trim();
  const message = str("message", VISITOR_MESSAGE_MAX).trim();
  const consent = form.get("consent") === "1";
  const locale = form.get("locale") === "en" ? "en" : "ar";
  if (!name || !message || !consent) {
    return NextResponse.redirect(new URL(`/c/${publicId}?e=1#message`, origin), 303);
  }
  const target = await whatsappRedirectFor(publicId, { name, org, message }, locale);
  if (!target) return new NextResponse(null, { status: 404 });
  const res = NextResponse.redirect(target, 303);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

/** فتحُ المسار مباشرةً يعود إلى البطاقة */
export async function GET(request: Request, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  if (!PUBLIC_ID_RE.test(publicId)) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(new URL(`/c/${publicId}`, new URL(request.url).origin), 303);
}
