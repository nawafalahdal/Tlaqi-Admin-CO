/** «البطاقةُ الرقمية الذكية (NFC)» — الأحكامُ التي لو انكسرت لانكشف ما لم يختر صاحبُها إظهارَه.
 *
 *  ١) المعرّفُ العام عشوائيٌّ بصيغته، فريد، ولا يُشتقّ من الاسم.
 *  ٢) رقمُ واتساب والجوال لا يخرجان من الخادم إلى الصفحة أبداً؛ ويدخلان vCard («حفظ جهة الاتصال») باختيار صاحبها وحده.
 *  ٣) مطفأةٌ، أو صاحبُها موقوفٌ/منتهٍ/غيرُ معتمد ⇒ لا تُعرض (٤٠٤).
 *  ٤) ما يظهر هو ما اختاره صاحبُها وحده (البريدُ مخفيٌّ افتراضاً).
 *  ٥) الرسالة: بلا موافقة صاحبها أو بلا رقم ⇒ لا تحويل؛ ومعها ⇒ `wa.me` برسالةٍ جاهزة، ولا يُخزَّن شيء.
 *  ٦) الحذفُ النهائي لصاحبها يحذفها (Cascade)، ولا تكون لصاحبين.
 *  ٧) (HTTP، إن وُجد خادم) الصفحةُ العامة بلا جلسة، لا تُفهرَس، والإرسالُ يُحوِّل، و`/card/digital` و`/card/print` بجلسة.
 *
 *  التشغيل: DATABASE_URL=… [CHECK_BASE_URL=http://localhost:3999] npx tsx --tsconfig tsconfig.json scripts/e2e-digital-card.ts */
import { PrismaClient } from "@prisma/client";
import {
  newPublicId,
  PUBLIC_ID_RE,
  normalizeWhatsapp,
  normalizeLinkedin,
  getOrCreateCard,
  publicCardView,
  ownerPreviewView,
  whatsappRedirectFor,
  vcardFor,
  contactExtrasFor,
  ownerEligible,
} from "../src/lib/digitalCard";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "")) {
  console.error("قاعدةٌ محلية اصطناعية فقط");
  process.exit(2);
}

const prisma = new PrismaClient();
const log: string[] = [];
const chk = (name: string, ok: boolean, detail = "") => log.push(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
const MARK = `e2e-dc-${Date.now().toString(36)}`;
const BASE = process.env.CHECK_BASE_URL;
const WA = "0551234567";
const WA_INTL = "966551234567";

async function main() {
  const made: { members: string[]; users: string[]; invites: string[] } = { members: [], users: [], invites: [] };
  try {
    // ── ١) المعرّف
    const ids = new Set(Array.from({ length: 2000 }, () => newPublicId()));
    chk("المعرّفُ بصيغته (١٢ حرفاً بلا الملتبسات)", [...ids].every((x) => PUBLIC_ID_RE.test(x)));
    chk("وألفان بلا تكرار", ids.size === 2000);
    chk("ولا يُقبل معرّفٌ بغير الصيغة", !PUBLIC_ID_RE.test("../../etc") && !PUBLIC_ID_RE.test("abcdefghijk0") && !PUBLIC_ID_RE.test("short"));

    // ── المدخلات
    chk("واتساب: 05… ⇒ 966…", normalizeWhatsapp("055 123 4567") === WA_INTL);
    chk("واتساب: ‎+966 و00966 والأرقام العربية", normalizeWhatsapp("+966551234567") === WA_INTL && normalizeWhatsapp("00966551234567") === WA_INTL && normalizeWhatsapp("٠٥٥١٢٣٤٥٦٧") === WA_INTL);
    chk("واتساب: الحروف والقصير يُرفضان", normalizeWhatsapp("abc") === null && normalizeWhatsapp("12345") === null && normalizeWhatsapp("0" + "1".repeat(20)) === null);
    chk("LinkedIn: يُقبل بلا بروتوكول ويُصبح https", normalizeLinkedin("linkedin.com/in/someone") === "https://linkedin.com/in/someone");
    chk("LinkedIn: معاملاتُ التتبّع تُزال", normalizeLinkedin("https://www.linkedin.com/in/x?utm_source=share_via&utm_medium=member_ios") === "https://www.linkedin.com/in/x");
    chk("LinkedIn: نطاقٌ آخر أو نطاقٌ منتحَل يُرفض", normalizeLinkedin("https://evil.com/linkedin.com") === null && normalizeLinkedin("https://linkedin.com.evil.com/x") === null && normalizeLinkedin("javascript:alert(1)") === null);

    // ── أصحاب اصطناعيون
    const dept = await prisma.department.findFirst({ where: { parentId: null, leadershipOnly: false }, select: { id: true, name: true } });
    const track = await prisma.testTrack.findFirst({ select: { id: true } });
    const founder = await prisma.user.findFirst({ where: { role: "super_admin" }, select: { id: true } });
    if (!dept || !track || !founder) throw new Error("القاعدة الاصطناعية تحتاج قسماً ومساراً ومؤسساً");
    const mkMember = async (tag: string, extra: Record<string, unknown> = {}) => {
      const email = `${MARK}-${tag}@synthetic.invalid`;
      const invite = await prisma.invite.create({ data: { fullName: tag, email, targetRole: "member", departmentId: dept.id, testTrackId: track.id, invitedById: founder.id, status: "used" } });
      made.invites.push(invite.id);
      const m = await prisma.member.create({
        data: { fullName: `${MARK} ${tag}`, email, phone: WA, departmentId: dept.id, inviteId: invite.id, passwordHash: "x", approvalStatus: "approved", testStatus: "passed", isActive: true, mustChangePassword: false, jobTitle: "مصممة", ...extra },
      });
      made.members.push(m.id);
      return m;
    };
    const m = await mkMember("owner");
    const lead = await prisma.user.create({ data: { fullName: `${MARK} lead`, email: `${MARK}-lead@synthetic.invalid`, passwordHash: "x", role: "department_admin", departmentId: dept.id, phone: WA } });
    made.users.push(lead.id);

    // ── ٣) مطفأةٌ افتراضاً
    const card = await getOrCreateCard({ kind: "member", id: m.id });
    chk("تُنشأ مطفأةً بمعرّفٍ صالح", !card.enabled && PUBLIC_ID_RE.test(card.publicId));
    chk("وإنشاؤها ثانيةً يُعيد البطاقة نفسَها", (await getOrCreateCard({ kind: "member", id: m.id })).id === card.id);
    chk("المطفأةُ لا تُعرض", (await publicCardView(card.publicId)) === null);
    chk("ومعاينةُ صاحبها تعمل ولو مطفأة", (await ownerPreviewView({ kind: "member", id: m.id }))?.fullName === m.fullName);

    // ── ٤) ما يظهر
    await prisma.digitalCard.update({ where: { id: card.id }, data: { enabled: true, bioAr: "نبذة", linkedinUrl: "https://www.linkedin.com/in/x", whatsapp: WA_INTL } });
    const v1 = (await publicCardView(card.publicId))!;
    chk("المفعّلةُ تُعرض باسمه ومسمّاه وقسمه", !!v1 && v1.fullName === m.fullName && v1.title === "مصممة" && v1.department?.name === dept.name);
    chk("البريدُ مخفيٌّ افتراضاً", v1.email === null);
    const json = JSON.stringify(v1);
    chk("٢) لا رقمَ واتساب ولا جوالَ فيما يخرج للصفحة", !json.includes("551234567") && !("whatsapp" in v1) && !("phone" in v1));
    chk("والرسائلُ مقفلةٌ بلا موافقة صاحبها", v1.canMessage === false);
    chk("٥) بلا موافقة ⇒ لا تحويل", (await whatsappRedirectFor(card.publicId, { name: "زائر", message: "مرحبا" }, "ar")) === null);

    await prisma.digitalCard.update({ where: { id: card.id }, data: { showTitle: false, showDepartment: false, showEmail: true, showLinkedin: false, showPhoto: false, allowMessages: true } });
    const v2 = (await publicCardView(card.publicId))!;
    chk("إخفاءُ المسمّى والقسم وLinkedIn يُحترم", v2.title === null && v2.department === null && v2.linkedinUrl === null);
    chk("وإظهارُ البريد باختياره", v2.email === m.email);
    chk("والصورةُ لا تُقدَّم إن أخفاها", v2.hasPhoto === false);

    // ── ٥) الرسالة
    const wa = await whatsappRedirectFor(card.publicId, { name: "سارة", org: "شركة", message: "أودّ التواصل\nبخصوص فعالية" }, "ar");
    chk("بالموافقة ⇒ wa.me برقمه الدولي", !!wa && wa.startsWith(`https://wa.me/${WA_INTL}?text=`));
    const text = wa ? decodeURIComponent(wa.split("?text=")[1]) : "";
    chk("والرسالةُ جاهزةٌ باسم الزائر وجهته ونصّه", text.includes("سارة") && text.includes("شركة") && text.includes("بخصوص فعالية"));
    const long = await whatsappRedirectFor(card.publicId, { name: "x".repeat(500), message: "y".repeat(5000) }, "en");
    chk("والطولُ مقصوصٌ بحدّه", !!long && decodeURIComponent(long.split("?text=")[1]).length < 1300);
    // لا يُخزَّن شيءٌ من الرسالة: أعمدةُ الجدول هي هذه بالضبط (`allowMessages` موافقةُ صاحبها لا رسالة)
    const cols = (await prisma.$queryRawUnsafe<{ c: string }[]>(`select column_name c from information_schema.columns where table_schema='public' and table_name='DigitalCard' order by 1`)).map((r) => r.c);
    const expected = ["allowMessages", "bioAr", "bioEn", "createdAt", "enabled", "id", "linkedinUrl", "memberId", "publicId", "showDepartment", "showEmail", "showLinkedin", "showPhone", "showPhoto", "showTitle", "updatedAt", "userId", "whatsapp"];
    chk("ولا عمودَ لرسائل الزوّار في جدول البطاقة (لا تُخزَّن)", JSON.stringify(cols) === JSON.stringify(expected), cols.join(","));
    chk("ولا جدولَ آخر للبطاقة", (await prisma.$queryRawUnsafe<{ n: bigint }[]>(`select count(*)::bigint n from information_schema.tables where table_schema='public' and table_name ilike '%card%'`))[0].n === BigInt(1));

    // ── vCard («حفظ جهة الاتصال»)
    const vc = vcardFor(v2);
    chk("vCard بلا إضافاتٍ: بلا جوال", !vc.includes("TEL") && !vc.includes("551234567") && vc.includes("FN:") && vc.includes(`EMAIL;TYPE=INTERNET:${m.email}`));
    chk("والاسمُ مقسوم (الأول؛ العائلة) — فلا يطلب iPhone «إضافة اسم»", vc.includes(`N:owner;${MARK};;;`));
    chk("البطاقةُ الجديدة تبدأ برقمها في جهة الاتصال", card.showPhone === true);
    const x1 = await contactExtrasFor(v2);
    chk("الرقمُ في جهة الاتصال: رقمُ واتساب البطاقة دولياً", x1.phone === `+${WA_INTL}`, String(x1.phone));
    chk("وفي ملفّ vCard سطرَ جوال", vcardFor(v2, x1).includes(`TEL;TYPE=CELL,VOICE:+${WA_INTL}`));
    await prisma.member.update({ where: { id: m.id }, data: { phone: "0559998888" } });
    await prisma.digitalCard.update({ where: { id: card.id }, data: { whatsapp: null, allowMessages: false } });
    chk("بلا رقم واتساب ⇒ جوالُه من بياناته", (await contactExtrasFor(v2)).phone === "+966559998888");
    await prisma.digitalCard.update({ where: { id: card.id }, data: { showPhone: false } });
    chk("وإن أطفأ صاحبُها الخيار ⇒ لا رقم", (await contactExtrasFor(v2)).phone === null);
    await prisma.digitalCard.update({ where: { id: card.id }, data: { showPhone: true, whatsapp: WA_INTL, allowMessages: true } });
    await prisma.member.update({ where: { id: m.id }, data: { phone: WA } });
    chk("والرقمُ لا يدخل ما يُعرض في الصفحة ولو كان الخيارُ مفعّلاً", !JSON.stringify(await publicCardView(card.publicId)).includes("551234567"));

    // ── ٣) حالُ صاحبها
    await prisma.member.update({ where: { id: m.id }, data: { isActive: false } });
    chk("صاحبُها موقوف ⇒ لا تُعرض", (await publicCardView(card.publicId)) === null);
    chk("ولا يحقّ له إعدادُها", !(await ownerEligible({ kind: "member", id: m.id })));
    await prisma.member.update({ where: { id: m.id }, data: { isActive: true, terminatedAt: new Date() } });
    chk("منتهيةٌ عضويتُه ⇒ لا تُعرض", (await publicCardView(card.publicId)) === null);
    await prisma.member.update({ where: { id: m.id }, data: { terminatedAt: null } });
    chk("وتعود بعودته", (await publicCardView(card.publicId)) !== null);

    // ── القائد
    const lc = await getOrCreateCard({ kind: "user", id: lead.id });
    await prisma.digitalCard.update({ where: { id: lc.id }, data: { enabled: true } });
    chk("للقائد بطاقتُه كذلك", (await publicCardView(lc.publicId))?.fullName === lead.fullName);

    // ── ٦) لصاحبٍ واحد، وتُحذف بحذفه
    let twoOwners = false;
    try {
      await prisma.digitalCard.create({ data: { publicId: newPublicId(), memberId: m.id, userId: lead.id } });
      twoOwners = true;
    } catch {}
    chk("لا تكون لصاحبين", !twoOwners);
    let noOwner = false;
    try {
      await prisma.digitalCard.create({ data: { publicId: newPublicId() } });
      noOwner = true;
    } catch {}
    chk("ولا بلا صاحب", !noOwner);

    // ── ٧) HTTP
    if (BASE) {
      const page = await fetch(`${BASE}/c/${card.publicId}`, { redirect: "manual" });
      const html = await page.text();
      chk("HTTP: الصفحةُ العامة تُفتح بلا جلسة", page.status === 200 && html.includes(m.fullName), String(page.status));
      chk("HTTP: لا تُفهرَس", /<meta name="robots" content="noindex, nofollow/.test(html));
      chk("HTTP: والرقمُ ليس في HTML ولا في الشيفرة", !html.includes("551234567"));
      chk("HTTP: نموذجُ الرسالة إلى مسار الإرسال", html.includes(`action="/c/${card.publicId}/send"`));
      const bad = await fetch(`${BASE}/c/${card.publicId}/send`, { method: "POST", redirect: "manual", body: new URLSearchParams({ name: "x", message: "y" }) });
      chk("HTTP: بلا موافقة ⇒ عودةٌ بتنبيه", bad.status === 303 && (bad.headers.get("location") ?? "").includes("?e=1"), `${bad.status} ${bad.headers.get("location")}`);
      const ok = await fetch(`${BASE}/c/${card.publicId}/send`, { method: "POST", redirect: "manual", body: new URLSearchParams({ name: "زائر", message: "مرحبا", consent: "1" }) });
      chk("HTTP: بالموافقة ⇒ 303 إلى wa.me", ok.status === 303 && (ok.headers.get("location") ?? "").startsWith(`https://wa.me/${WA_INTL}?text=`), `${ok.status}`);
      const photo = await fetch(`${BASE}/c/${card.publicId}/photo`, { redirect: "manual" });
      chk("HTTP: الصورةُ المخفيّة ⇒ ٤٠٤", photo.status === 404, String(photo.status));
      const vcf = await fetch(`${BASE}/c/${card.publicId}/vcard`);
      const vcfText = await vcf.text();
      chk("HTTP: vCard يُنزَّل", vcf.status === 200 && (vcf.headers.get("content-type") ?? "").startsWith("text/vcard"));
      chk("HTTP: وفيه رقمُ الجوال (باختيار صاحبها)", vcfText.includes(`TEL;TYPE=CELL,VOICE:+${WA_INTL}`));
      const off = await fetch(`${BASE}/c/${newPublicId()}`, { redirect: "manual" });
      chk("HTTP: معرّفٌ غيرُ موجود ⇒ ٤٠٤", off.status === 404, String(off.status));
      const junk = await fetch(`${BASE}/c/..%2F..%2Fadmin`, { redirect: "manual" });
      chk("HTTP: معرّفٌ عابث ⇒ ٤٠٤", junk.status === 404, String(junk.status));
      const settings = await fetch(`${BASE}/card/digital`, { redirect: "manual" });
      chk("HTTP: الإعدادُ بجلسة", settings.status === 307 && (settings.headers.get("location") ?? "").includes("/login"), `${settings.status}`);
      const print = await fetch(`${BASE}/card/print`, { redirect: "manual" });
      chk("HTTP: والطباعةُ باقيةٌ بجلسة", print.status === 307 && (print.headers.get("location") ?? "").includes("/login"), `${print.status}`);
      await prisma.digitalCard.update({ where: { id: card.id }, data: { enabled: false } });
      const offNow = await fetch(`${BASE}/c/${card.publicId}`, { redirect: "manual" });
      const offSend = await fetch(`${BASE}/c/${card.publicId}/send`, { method: "POST", redirect: "manual", body: new URLSearchParams({ name: "x", message: "y", consent: "1" }) });
      chk("HTTP: بعد الإطفاء ⇒ ٤٠٤ للصفحة والإرسال", offNow.status === 404 && offSend.status === 404, `${offNow.status} ${offSend.status}`);
    } else {
      log.push("… (HTTP) تُخطّى — لا CHECK_BASE_URL");
    }

    // ── ٦) الحذفُ النهائي
    await prisma.member.delete({ where: { id: m.id } });
    made.members = made.members.filter((x) => x !== m.id);
    chk("حذفُ صاحبها نهائياً يحذف بطاقتَه", (await prisma.digitalCard.count({ where: { id: card.id } })) === 0);
    await prisma.user.delete({ where: { id: lead.id } });
    made.users = [];
    chk("وكذلك القائد", (await prisma.digitalCard.count({ where: { id: lc.id } })) === 0);
  } finally {
    if (made.members.length) await prisma.member.deleteMany({ where: { id: { in: made.members } } });
    if (made.users.length) await prisma.user.deleteMany({ where: { id: { in: made.users } } });
    if (made.invites.length) await prisma.invite.deleteMany({ where: { id: { in: made.invites } } });
  }
  const failed = log.filter((l) => l.startsWith("✗")).length;
  console.log(log.join("\n"));
  console.log(`\n${log.length - failed}/${log.length} passed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
