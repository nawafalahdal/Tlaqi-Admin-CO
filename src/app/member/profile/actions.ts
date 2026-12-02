"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { assertNotCandidate } from "@/lib/candidateGate";
import { syncMemberLifecycleRow } from "@/lib/workflow";
import { appendMemberEvent } from "@/lib/googleSheets";
import { safeErrorMessage } from "@/lib/safeError";
import { parseGender } from "@/lib/gender";
import { getLocale, getDictionary } from "@/i18n/server";

/** **تحديثُ العضو المعتمد لبياناته من «بياناتي».**
 *
 *  كان تنبيهُ «بياناتٌ ناقصة» يرسل العضوَ المعتمد إلى نموذج المرشّح (`/member/welcome`)، وتلك الصفحةُ
 *  تردّ كلَّ معتمَدٍ إلى الرئيسية — فلا يستطيع إكمالها أبداً. والحقولُ هنا حقولُ ذلك النموذج نفسُها،
 *  والمسمّى الوظيفيُّ والبريدُ لا يُكتبان (تحدّدهما الإدارة)، وصاحبُ البيانات صاحبُ الجلسة لا حقلٌ في الطلب.
 *  ولا يُعاد توجيهٌ إلى الاختبار: العضوُ المعتمد يبقى في صفحته ويُقال له إنها حُفظت. */
export async function saveMemberProfileAction(
  _prev: { error: string | null; saved?: boolean },
  formData: FormData
): Promise<{ error: string | null; saved?: boolean }> {
  const locale = await getLocale();
  const L = getDictionary(locale).rMemberWelcomeActions;
  const session = await auth();
  assertNotCandidate(session);
  if (!session || session.user.role !== "member") return { error: L.notAllowed };

  const fullName = String(formData.get("fullName") ?? "").trim().slice(0, 120);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40);
  const specialization = String(formData.get("specialization") ?? "").trim().slice(0, 120);
  const section = String(formData.get("section") ?? "").trim().slice(0, 120);
  const gender = parseGender(formData.get("gender"));
  if (!fullName || fullName.length < 3 || !phone || !specialization || !gender) return { error: L.nameFormOfAddress };

  try {
    const current = await prisma.member.findUnique({ where: { id: session.user.id }, select: { approvalStatus: true, isActive: true } });
    if (!current || current.approvalStatus !== "approved" || !current.isActive) return { error: L.notAllowed };
    const member = await prisma.member.update({
      where: { id: session.user.id },
      data: { fullName, phone, specialization, gender, section: section || null, profileCompletedAt: new Date() },
      include: { department: true },
    });
    await appendMemberEvent({
      fullName: member.fullName,
      email: member.email,
      roleOrDepartment: member.department?.name ?? "—",
      event: "تحديث العضو لبياناته",
      details: `التخصص: ${specialization}${section ? ` — Section: ${section}` : ""}`,
      at: new Date(),
    });
    await syncMemberLifecycleRow(member.id);
  } catch (err) {
    return { error: safeErrorMessage(err) };
  }
  revalidatePath("/member");
  revalidatePath("/member/profile");
  return { error: null, saved: true };
}
