import type { Session } from "next-auth";
import { canResendWelcome, canRequestWelcomeResend } from "@/lib/welcomeResend";
import { isSigningRole } from "@/lib/signatures";
import { canEnterMarketing, marketingActor } from "@/lib/marketing/access";
import { seniorNavCapabilities } from "@/lib/governance/senior";
import type { NavViewer } from "@/lib/navigation";

/** **من يرى أيَّ بندٍ في القائمة — مصدرٌ واحد.** تقرؤه القائمةُ الجانبية و«تال» معاً:
 *  فما لا يظهر في قائمة صاحبه لا يَدلّه عليه المساعد، وما يظهر له يَعرفه المساعد.
 *  والقراءاتُ متوازيةٌ لا متتابعة — والقائمةُ في كل صفحة. */
export async function navViewerFor(session: Session): Promise<NavViewer> {
  const [canWelcomeCards, canMarketing, seniorCaps] = await Promise.all([
    canResendWelcome(session).then((ok) => ok || canRequestWelcomeResend(session)),
    // بندٌ لا شرطٌ للصفحة: إن تعذّرت القراءة (جدولٌ لم يُرحَّل بعد مثلاً) سقط البندُ وبقيت القائمة
    marketingActor(session).then(canEnterMarketing).catch((err) => {
      console.error("تعذّر حسابُ دخول وكيل التسويق:", err instanceof Error ? err.name : typeof err);
      return false;
    }),
    seniorNavCapabilities(session).catch((err) => {
      console.error("تعذّر حسابُ بنود الإدارة العليا:", err instanceof Error ? err.name : typeof err);
      return new Set<string>();
    }),
  ]);
  return {
    role: session.user.role,
    departmentSlug: session.user.departmentSlug,
    canSign: isSigningRole(session.user.role),
    canWelcomeCards,
    canMarketing,
    canSenior: seniorCaps.has("board_view"),
    canGovernanceLog: seniorCaps.has("governance_log_view"),
    canMembershipDecide: seniorCaps.has("membership_decide"),
    canAssessments: session.user.role === "super_admin" || session.user.role === "executive",
    canAgreementsAdmin: seniorCaps.has("agreements_view") || seniorCaps.has("agreements_manage"),
  };
}
