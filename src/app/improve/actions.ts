"use server";

import { assertNotCandidate } from "@/lib/candidateGate";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import type { ImprovementState } from "@prisma/client";
import {
  advanceImprovement,
  confirmImprovementFix,
} from "@/lib/improvements";

import { getLocale, getDictionary } from "@/i18n/server";
/** إجراءاتُ مركز التحسين (الفرزُ والشهادةُ بالإصلاح). والرفعُ صار من «تال» (`app/taal/actions.ts`).
 *
 *  **والجلسةُ تُقرأ هنا لا تُمرَّر:** إجراءُ الخادم بابٌ مكشوفٌ لمن يَعرف
 *  اسمَه، فلو أُخذ «من رفعها» من حقلٍ في النموذج لأمكن أن يَنسب أحدٌ
 *  ملاحظةً إلى غيره. فصاحبُ الملاحظة هو صاحبُ الجلسة، لا ما كُتب في
 *  حقلٍ خفيّ.
 */

export async function advanceImprovementAction(
  _prev: { error: string | null },
  formData: FormData
): Promise<{ error: string | null }> {
  const L = getDictionary(await getLocale()).rImproveActions;
  const session = await auth();
  // المرشّحُ قبل الاعتماد لا يبلغ إجراءً داخلياً (`lib/candidateGate`)
  assertNotCandidate(session);
  if (!session) return { error: L.youNeedToSign };

  const result = await advanceImprovement({
    ticketId: String(formData.get("ticketId") ?? ""),
    to: String(formData.get("to") ?? "") as ImprovementState,
    note: String(formData.get("note") ?? "") || null,
    session,
  });
  if (!result.ok) return { error: result.reason };
  revalidatePath("/admin/improvements");
  return { error: null };
}

export async function confirmImprovementAction(
  _prev: { error: string | null },
  formData: FormData
): Promise<{ error: string | null }> {
  const L = getDictionary(await getLocale()).rImproveActions;
  const session = await auth();
  // المرشّحُ قبل الاعتماد لا يبلغ إجراءً داخلياً (`lib/candidateGate`)
  assertNotCandidate(session);
  if (!session) return { error: L.youNeedToSign };

  const result = await confirmImprovementFix({
    ticketId: String(formData.get("ticketId") ?? ""),
    verified: formData.get("verified") === "yes",
    note: String(formData.get("note") ?? "") || null,
    session,
  });
  if (!result.ok) return { error: result.reason };
  revalidatePath("/admin/improvements");
  revalidatePath("/member");
  revalidatePath("/admin");
  return { error: null };
}
