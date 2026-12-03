import { randomBytes } from "node:crypto";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { appBaseUrl } from "@/lib/emailBrand";
import { employeeIdLabel } from "@/lib/employeeId";

/** **البطاقةُ الرقمية الذكية (NFC)** — منطقُها كلُّه هنا: لمن تكون، وما يظهر منها، ورابطُ واتساب.
 *
 *  - **لمن:** العضوُ المعتمَد النشط، وكلُّ حسابٍ قياديٍّ نشط. والمرشّحُ لا بطاقةَ له قبل اعتماده.
 *  - **ما يظهر:** ما يختاره صاحبُها وحده (`show*`)؛ والبريدُ مخفيٌّ ما لم يُظهره. ورقمُ الجوال/واتساب **لا يُعرض أبداً**.
 *  - **الرسائل:** لا تُخزَّن. الزائرُ يكتب، والخادمُ يُعيد توجيهه إلى `wa.me` برسالةٍ جاهزة — فلا يرى الرقمَ في
 *    الصفحة ولا يُجمع من شيفرتها، ولا يبقى على المنصّة أثرٌ للرسالة (قرار المؤسس: «بدل ما يكون في ضغط على المنصة»).
 *  - **الرابط:** معرّفٌ عشوائيٌّ (نحو ٦٩ بِتاً) لا يُشتقّ من الاسم ولا الرقم الوظيفي، فلا تُخمَّن بطاقاتُ الآخرين. */

export type CardOwner = { kind: "member"; id: string } | { kind: "user"; id: string };

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // بلا الملتبسات (0/O، 1/l/I)

/** معرّفٌ عامٌّ عشوائي من ١٢ حرفاً — قصيرٌ يتّسع له أصغرُ وسوم NFC (NTAG213: ١٤٤ بايتاً) */
export function newPublicId(): string {
  const bytes = randomBytes(12);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export const PUBLIC_ID_RE = /^[a-kmnp-zA-HJ-NP-Z2-9]{12}$/;

import { BIO_MAX, VISITOR_NAME_MAX, VISITOR_MESSAGE_MAX } from "@/lib/digitalCardLimits";
export { BIO_MAX, VISITOR_NAME_MAX, VISITOR_MESSAGE_MAX };

/** رقمُ واتساب بصيغةٍ دولية أرقاماً فقط — أو `null` إن لم يكن رقماً صالحاً.
 *  يقبل الصيغ السعودية الشائعة (05XXXXXXXX، 5XXXXXXXX، ‎+966…، 00966…) وأيَّ رقمٍ دوليٍّ من ٨ إلى ١٥ رقماً. */
export function normalizeWhatsapp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  // الأرقامُ العربية الهندية تُقبل كما تُكتب على الجوال
  const ascii = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  let d = ascii.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (/^05\d{8}$/.test(d)) d = "966" + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = "966" + d;
  if (!/^[1-9]\d{7,14}$/.test(d)) return null;
  return d;
}

/** رابطُ LinkedIn — https على نطاق linkedin.com وحده، وإلا `null` (لا يُعرض رابطٌ إلى غيره باسمه) */
export function normalizeLinkedin(raw: string | null | undefined): string | null {
  const v = raw?.trim();
  if (!v) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
  if (u.username || u.password) return null;
  u.protocol = "https:";
  u.hash = "";
  return u.toString().slice(0, 300);
}

export function cardOwnerFor(session: Session): CardOwner {
  return session.user.role === "member" ? { kind: "member", id: session.user.id } : { kind: "user", id: session.user.id };
}

const ownerWhere = (o: CardOwner) => (o.kind === "member" ? { memberId: o.id } : { userId: o.id });

/** هل يحقّ لصاحب الجلسة بطاقة؟ العضوُ المعتمَد النشط، أو الحسابُ القياديُّ النشط */
export async function ownerEligible(o: CardOwner): Promise<boolean> {
  if (o.kind === "member") {
    const m = await prisma.member.findUnique({ where: { id: o.id }, select: { isActive: true, terminatedAt: true, approvalStatus: true } });
    return !!m && m.isActive && !m.terminatedAt && m.approvalStatus === "approved";
  }
  const u = await prisma.user.findUnique({ where: { id: o.id }, select: { isActive: true } });
  return !!u?.isActive;
}

export async function cardFor(o: CardOwner) {
  return prisma.digitalCard.findUnique({ where: ownerWhere(o) });
}

/** البطاقةُ أو تُنشأ مطفأةً بمعرّفٍ جديد — لا تُنشأ إلا لصاحبٍ يحقّ له */
export async function getOrCreateCard(o: CardOwner) {
  const existing = await cardFor(o);
  if (existing) return existing;
  for (let i = 0; i < 3; i++) {
    try {
      return await prisma.digitalCard.create({ data: { ...ownerWhere(o), publicId: newPublicId() } });
    } catch (e) {
      // سباقُ إنشاءٍ مزدوج: الأولى فازت
      const again = await cardFor(o);
      if (again) return again;
      if (i === 2) throw e;
    }
  }
  throw new Error("unreachable");
}

export function publicCardUrl(publicId: string): string {
  return `${appBaseUrl()}/c/${publicId}`;
}

export type PublicCardView = {
  publicId: string;
  fullName: string;
  title: string | null;
  department: { name: string; colorHex: string } | null;
  employeeId: string | null;
  bioAr: string | null;
  bioEn: string | null;
  email: string | null;
  linkedinUrl: string | null;
  hasPhoto: boolean;
  canMessage: boolean;
  gender: "male" | "female" | null;
};

/** ما يُعرض للزائر — أو `null` (صفحةُ ٤٠٤) إن لم تكن البطاقةُ مفعّلة أو لم يعد صاحبُها فاعلاً.
 *  **لا يخرج من هنا رقمُ واتساب ولا الجوال**: يُقرأ في مسار الإرسال وحده. */
export async function publicCardView(publicId: string): Promise<PublicCardView | null> {
  if (!PUBLIC_ID_RE.test(publicId)) return null;
  return loadView({ publicId }, true);
}

/** معاينةُ صاحب البطاقة في صفحة إعدادها — بما يراه الزائر نفسِه، ولو كانت مطفأة */
export async function ownerPreviewView(o: CardOwner): Promise<PublicCardView | null> {
  return loadView(ownerWhere(o), false);
}

async function loadView(where: { publicId: string } | { memberId: string } | { userId: string }, requireEnabled: boolean): Promise<PublicCardView | null> {
  const card = await prisma.digitalCard.findUnique({
    where,
    include: {
      member: {
        select: {
          fullName: true, jobTitle: true, email: true, gender: true, employeeNo: true, isActive: true, terminatedAt: true, approvalStatus: true,
          avatarVersion: true, department: { select: { name: true, colorHex: true } },
        },
      },
      user: {
        select: {
          fullName: true, jobTitle: true, email: true, gender: true, employeeNo: true, isActive: true,
          avatarVersion: true, department: { select: { name: true, colorHex: true } },
        },
      },
    },
  });
  if (!card || (requireEnabled && !card.enabled)) return null;
  const p = card.member ?? card.user;
  if (!p || !p.isActive) return null;
  if (card.member && (card.member.terminatedAt || card.member.approvalStatus !== "approved")) return null;
  return {
    publicId: card.publicId,
    fullName: p.fullName,
    title: card.showTitle ? p.jobTitle : null,
    department: card.showDepartment && p.department ? { name: p.department.name, colorHex: p.department.colorHex } : null,
    employeeId: employeeIdLabel(p.employeeNo),
    bioAr: card.bioAr,
    bioEn: card.bioEn,
    email: card.showEmail ? p.email : null,
    linkedinUrl: card.showLinkedin ? card.linkedinUrl : null,
    hasPhoto: card.showPhoto && !!p.avatarVersion,
    canMessage: card.allowMessages && !!card.whatsapp,
    gender: p.gender,
  };
}

/** رابطُ واتساب برسالة الزائر — للمسار الخادمي وحده. `null` إن لم يقبل صاحبُ البطاقة الرسائل */
export async function whatsappRedirectFor(
  publicId: string,
  visitor: { name: string; message: string; org?: string },
  locale: "ar" | "en"
): Promise<string | null> {
  if (!PUBLIC_ID_RE.test(publicId)) return null;
  const view = await publicCardView(publicId);
  if (!view?.canMessage) return null;
  const card = await prisma.digitalCard.findUnique({ where: { publicId }, select: { whatsapp: true } });
  const number = normalizeWhatsapp(card?.whatsapp);
  if (!number) return null;
  const name = visitor.name.trim().slice(0, VISITOR_NAME_MAX);
  const org = (visitor.org ?? "").trim().slice(0, VISITOR_NAME_MAX);
  const message = visitor.message.trim().slice(0, VISITOR_MESSAGE_MAX);
  const text =
    locale === "en"
      ? `Hello ${view.fullName}, via your TLAQI digital card.\n\nFrom: ${name}${org ? ` — ${org}` : ""}\n\n${message}`
      : `مرحباً ${view.fullName}، عبر بطاقتك الرقمية في تلاق.\n\nمن: ${name}${org ? ` — ${org}` : ""}\n\n${message}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** بطاقةُ جهة الاتصال (vCard 3.0) — بما اختار صاحبُها إظهارَه فقط */
export function vcardFor(v: PublicCardView): string {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${esc(v.fullName)}`,
    `N:${esc(v.fullName)};;;;`,
    "ORG:TLAQI" + (v.department ? `;${esc(v.department.name)}` : ""),
    ...(v.title ? [`TITLE:${esc(v.title)}`] : []),
    ...(v.email ? [`EMAIL;TYPE=INTERNET:${esc(v.email)}`] : []),
    ...(v.linkedinUrl ? [`URL:${esc(v.linkedinUrl)}`] : []),
    `URL:${esc(publicCardUrl(v.publicId))}`,
    "END:VCARD",
  ];
  return lines.join("\r\n") + "\r\n";
}
