import type { Session } from "next-auth";
import { canResendWelcome, canRequestWelcomeResend } from "@/lib/welcomeResend";
import { canIssueCertificates } from "@/lib/recognitionDesk";
import { canManageOnboardingSurvey } from "@/lib/onboardingSurvey";
import { canAssignAssessments } from "@/lib/assessments";

/** تبويباتُ «الأعضاء» — مصدرٌ واحد تقرؤه الصفحةُ و«تال» معاً، فلا يَدلّ المساعدُ على تبويبٍ لا يظهر لصاحبه. */
export const PEOPLE_VIEWS = ["register", "invites", "joins", "assessments", "terminations", "welcome", "onboarding"] as const;
export type PeopleView = (typeof PEOPLE_VIEWS)[number];

/** من يرى أيَّ تبويب — **الشروطُ نفسُها التي كانت على كل صفحةٍ وحدها**، وكلُّ تبويبٍ يفحص صلاحيته ثانيةً، والإجراءاتُ في الخادم */
export async function peopleViewsFor(session: Session): Promise<PeopleView[]> {
  const r = session.user.role;
  const top = r === "super_admin" || r === "executive";
  const welcome = (await canResendWelcome(session)) || (await canRequestWelcomeResend(session)) || canIssueCertificates(r);
  const can: Record<PeopleView, boolean> = {
    register: top,
    invites: top,
    joins: r !== "member",
    terminations: top || r === "department_admin",
    welcome,
    onboarding: canManageOnboardingSurvey(r),
    // اختباراتُ الأعضاء (تقييمُ عضوٍ قائم) — كانت عنصراً مستقلّاً في القائمة
    assessments: top || (await canAssignAssessments(session)),
  };
  return PEOPLE_VIEWS.filter((v) => can[v]);
}
