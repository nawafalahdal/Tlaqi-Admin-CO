import { prisma } from "@/lib/prisma";
import { roleTitle } from "@/lib/gender";
import { departmentColor } from "@/lib/departmentColor";
import { seniorDepartment, affiliationFor } from "@/lib/seniorAffiliation";
import { defaultPortrait } from "@/lib/defaultPortraits";
import sharp from "sharp";
import { renderBusinessCard, type BusinessCardData } from "@/lib/shareCards";
import { CARD_CONTENT_ID, CARD_INLINE_WIDTH } from "@/lib/cardInline";
import { cardFingerprint, type BannerSubject } from "@/lib/bannerToken";
import { firstName } from "@/lib/personName";
import { employeeIdLabel } from "@/lib/employeeId";

/** **بيانات البطاقة الرسمية من السجلّ** — مصدرٌ واحدٌ لرسالة الترحيب و«بطاقتي» معاً، فلا تختلف البطاقةُ بين موضعين.
 *
 *  لا يُكتب فيها إلا ما في السجلّ: الاسم، والمنصبُ كما تقوله المنصة، والمهمّةُ (المسمّى الوظيفي)، والقسمُ ولونُه
 *  (الإدارةُ العليا لأهلها، واللجنةُ بلون قسمها) — والصورةُ التي رفعها، وإلا الهيئةُ الافتراضية بجنسه (`defaultPortraits`). */

/** صورةُ الحساب المخزَّنة (`data:image/…;base64,…`) بايتاتٍ — أو `null` */
function avatarBytes(dataUrl: string | null | undefined): Buffer | null {
  const m = dataUrl ? /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl) : null;
  return m ? Buffer.from(m[2], "base64") : null;
}

/** بصمةُ ما يُرسم في البطاقة — رابطُها يتجدّد إن تغيّر شيءٌ منه، وإلا خُزِّن.
 *  من الحقول لا من الصورة نفسها: الصفحةُ تحسبها مما حمّلته دون أن تجلب بايتات الصورة */
export function businessCardVersion(parts: {
  fullName: string;
  jobTitle: string | null;
  role: string;
  departmentName: string | null;
  colorHex: string | null;
  gender: string | null;
  avatarVersion: Date | null;
  employeeNo?: number | null;
}): string {
  return cardFingerprint([
    // biz3: تصميمُ ديسمبر ٢٠٢٦ (الحصاةُ وحلقتُها بلون القسم، الاسمُ مطوَّلاً، المنصبُ بالعربية والإنجليزية) — يُجدّد كلَّ الروابط المخزَّنة
    "biz3",
    parts.fullName,
    parts.jobTitle,
    parts.role,
    parts.departmentName,
    parts.colorHex,
    parts.gender,
    parts.avatarVersion?.toISOString(),
    String(parts.employeeNo ?? ""),
    // إضافةُ الهيئة الافتراضية لاحقاً تُجدّد بطاقاتِ من لا صورة لهم
    String(defaultPortrait(parts.gender)?.length ?? 0),
  ]);
}

export async function businessCardData(
  subject: BannerSubject
): Promise<{ data: BusinessCardData; version: string } | null> {
  const deptSelect = { select: { name: true, colorHex: true, parent: { select: { colorHex: true } } } } as const;
  let row: {
    fullName: string;
    jobTitle: string | null;
    gender: string | null;
    avatarData: string | null;
    avatarVersion: Date | null;
    employeeNo: number | null;
    role: string;
    department: { name: string; colorHex: string; parent?: { colorHex: string } | null } | null;
  } | null = null;

  if (subject.kind === "member") {
    const m = await prisma.member.findUnique({
      where: { id: subject.id },
      select: { fullName: true, jobTitle: true, gender: true, avatarData: true, avatarVersion: true, employeeNo: true, department: deptSelect, invite: { select: { targetRole: true } } },
    });
    if (m) row = { ...m, role: m.invite.targetRole };
  } else {
    const u = await prisma.user.findUnique({
      where: { id: subject.id },
      select: { fullName: true, jobTitle: true, gender: true, avatarData: true, avatarVersion: true, employeeNo: true, role: true, department: deptSelect },
    });
    if (u) {
      // الإدارةُ العليا لأهلها بدورهم — قسمٌ أصيلٌ لا أبَ له
      const senior = await seniorDepartment();
      row = { ...u, department: affiliationFor(u.role, u.department, senior ? { name: senior.name, colorHex: senior.colorHex, parent: null } : null) };
    }
  }
  if (!row) return null;

  const deptName = row.department?.name ?? null;
  const colorHex = row.department ? departmentColor(row.department) : null;
  const position = roleTitle(row.role, row.gender as never, row.role === "department_admin" ? deptName : null);
  const task = taskBeyondPosition(row.jobTitle, position);
  const data: BusinessCardData = {
    fullName: row.fullName,
    position,
    task,
    titleAr: cardTitleAr(row.role, position, task, deptName),
    titleEn: cardTitleEn(row.role, deptName),
    departmentName: deptName,
    colorHex,
    photo: avatarBytes(row.avatarData) ?? defaultPortrait(row.gender),
    employeeId: employeeIdLabel(row.employeeNo),
  };
  const version = businessCardVersion({
    fullName: row.fullName,
    jobTitle: row.jobTitle,
    role: row.role,
    departmentName: deptName,
    colorHex,
    gender: row.gender,
    avatarVersion: row.avatarVersion,
    employeeNo: row.employeeNo,
  });
  return { data, version };
}

/** كلماتُ المسمّى للمقارنة وحدها (لا للعرض): بلا تشكيلٍ ولا تطويل، والألفاتُ والياءُ موحّدة، وتاءُ التأنيث في آخر الكلمة
 *  محذوفةٌ («قائدة» = «قائد»، «التنفيذية» = «التنفيذي»)، وكلمةُ «قسم» ساقطة («قائدة التسويق» = «قائدة قسم التسويق») */
function titleWords(s: string): string[] {
  return s
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .split(/[\s\-–—/·•،,()]+/)
    .filter(Boolean)
    .map((w) => w.replace(/ة$/, ""))
    .filter((w) => w !== "قسم");
}

/** **المهمّةُ إن زادت على المنصب — وإلا لا شيء.**
 *
 *  كان السطران يتكرّران في البطاقة («قائدة قسم التسويق» مرّتين): المنصبُ تحسبه المنصة من الدور، والمهمّةُ هي المسمّى
 *  المسجَّل — ويُكتب للقادة غالباً باسم الدور نفسه، ويُضبط لأعضاء الإدارة العليا بعنوان منصبهم (`governance/senior.ts`).
 *  فتُترك المهمّةُ إن ساوت المنصب أو كانت بعضَه، وتبقى إن زادت عليه («أخصائية محتوى» مع «عضوة»). */
export function taskBeyondPosition(task: string | null | undefined, position: string): string | null {
  const t = task?.trim();
  if (!t) return null;
  const tw = titleWords(t);
  const pw = titleWords(position);
  if (tw.length === 0) return null;
  for (let i = 0; i + tw.length <= pw.length; i++) {
    if (tw.every((w, j) => w === pw[i + j])) return null;
  }
  return t;
}

/** اسمُ ملفّ البطاقة حين تُحفظ أو تُرفق: `TLAQI-<الاسم الأول>.png` */
export function businessCardFileName(fullName: string): string {
  return `TLAQI-${firstName(fullName)}.png`;
}

/** البطاقةُ مرسومةً مرفقاً للبريد — أو `null` إن لم يوجد السجلّ */
export async function businessCardAttachment(subject: BannerSubject): Promise<{ filename: string; content: Buffer } | null> {
  const card = await businessCardData(subject);
  if (!card) return null;
  return { filename: businessCardFileName(card.data.fullName), content: await renderBusinessCard(card.data) };
}

/** **البطاقةُ في رسالة الاعتماد** (البند ٢): مرفقٌ كاملُ الدقّة للحفظ والطباعة كما كان، **ومعه نسخةٌ بحجم البريد تُعرض في
 *  وسط الرسالة** بمعرّف `cid:` — Gmail وApple Mail وOutlook يعرضونها مضمّنةً بلا تحميل صورٍ خارجية. */
export async function businessCardAttachments(
  subject: BannerSubject
): Promise<Array<{ filename: string; content: Buffer; contentId?: string }> | null> {
  const full = await businessCardAttachment(subject);
  if (!full) return null;
  const inline = await sharp(full.content).resize({ width: CARD_INLINE_WIDTH * 2 }).png({ compressionLevel: 9 }).toBuffer();
  return [full, { filename: `inline-${full.filename}`, content: inline, contentId: CARD_CONTENT_ID }];
}

/** **السطرُ العربي في البطاقة:** للقيادة منصبُها الرسمي («قائد قسم التقنية»، «الرئيس التنفيذي») — وللعضو مسمّاه إن سجّله،
 *  وإلا «عضو قسم التقنية» (فلا يبقى «عضو» وحدها بلا قسم). */
export function cardTitleAr(role: string, position: string, task: string | null, deptName: string | null): string {
  if (role !== "member") return position;
  if (task) return task;
  const dept = deptName?.trim();
  if (!dept || dept === "الإدارة العليا") return position;
  return /^(قسم|إدارة|فريق|وحدة|لجنة)\s/.test(dept) ? `${position} ${dept}` : `${position} قسم ${dept}`;
}

/** أسماءُ الأقسام الرسمية بالإنجليزية — للبطاقة وحدها (لا حقلَ إنجليزيَّ للقسم في السجلّ) */
const DEPT_EN: Record<string, string> = {
  "التسويق": "Marketing",
  "التقنية": "Technology",
  "الموارد البشرية": "Human Resources",
  "الإدارة العليا": "Senior Administration",
};
function deptEn(name: string | null): string | null {
  const n = name?.trim().replace(/^قسم\s+/, "");
  return (n && DEPT_EN[n]) || null;
}

/** **السطرُ الإنجليزي في البطاقة** — من الدور («Founder»، «Chief Executive Officer» كما في التصميم المعتمد)، والقسمُ
 *  بالإنجليزية إن عُرف؛ وإلا المسمّى العامّ للدور. لا يُترجَم مسمّى العضو الحرّ آلياً. */
export function cardTitleEn(role: string, deptName: string | null): string | null {
  const en = deptEn(deptName);
  switch (role) {
    case "super_admin":
      return "Founder";
    case "executive":
      return "Chief Executive Officer";
    case "operations_officer":
      return "Operations Officer";
    case "department_admin":
      return en && en !== "Senior Administration" ? `Head of ${en}` : "Department Head";
    case "member":
      return en && en !== "Senior Administration" ? `${en} Team` : "Team Member";
    default:
      return null;
  }
}
