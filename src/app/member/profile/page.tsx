import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requireOnboardingSurveyDone } from "@/lib/onboardingGate";
import { themeFromColor, BRAND } from "@/lib/brand";
import { avatarUrl } from "@/lib/avatarUrl";
import { avatarHasTransparency } from "@/lib/avatars";
import { portraitColorFor } from "@/lib/portraitTone";
import { formatDate } from "@/lib/format";
import { employeeIdLabel } from "@/lib/employeeId";
import { firstName } from "@/lib/personName";
import { shareCardUrl } from "@/lib/bannerToken";
import { businessCardVersion } from "@/lib/businessCardData";
import { openRequestFor } from "@/lib/termination";
import { WELCOME_MAX_SENDS, resenderRoleFor } from "@/lib/welcomeResend";
import { getLocale, getDictionary } from "@/i18n/server";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/PageHeader";
import { PersonAvatar } from "@/components/PersonAvatar";
import { AvatarUpload } from "@/components/AvatarUpload";
import { MyMembershipCard, MY_CARD_READY } from "@/components/MyMembershipCard";
import { WelcomeMailCard } from "@/components/WelcomeMailCard";
import { SecurityGuidance } from "@/components/SecurityGuidance";
import { TerminationRequestCard } from "@/components/TerminationRequestCard";
import { GovernanceCharter } from "@/components/GovernanceCharter";
import { ProfileForm } from "../welcome/ProfileForm";
import { WarningCard } from "../WarningCard";
import { DigitalCardEntry } from "@/components/digitalCard/DigitalCardEntry";

export const dynamic = "force-dynamic";

/** **«بياناتي» — كلُّ ما يخصّ العضوَ نفسَه في صفحةٍ واحدة.**
 *
 *  كانت هذه كلُّها في أسفل الرئيسية تحت المهام والإعلانات: البطاقةُ والصورةُ وكلمةُ المرور وإرشاداتُ
 *  الأمان وبريدُ الترحيب وطلبُ الإنهاء والميثاق وسجلُّ التنبيهات — فصارت الرئيسيةُ ستّةَ عشر قسماً في عمودٍ
 *  ضيّق. والرئيسيةُ الآن لما ينتظر العضوَ ويعمل عليه، وهذه لهويّته وحسابه. ولم يُحذف منها شيء.
 *
 *  ومنها يُحدّث العضوُ المعتمد بياناته (`saveMemberProfileAction`): كان تنبيهُ «بياناتٌ ناقصة» يرسله إلى
 *  نموذج المرشّح، وذاك يردّ المعتمَدَ إلى الرئيسية — فلا يُكمَل أبداً. */
export default async function MemberProfilePage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role !== "member") redirect("/admin/profile");

  const member = await prisma.member.findUniqueOrThrow({
    where: { id: session.user.id },
    include: { department: true, warnings: { orderBy: { createdAt: "desc" } } },
  });
  if (member.approvalStatus !== "approved") redirect(member.testStatus === "not_started" ? "/member/test" : "/member/pending");
  await requireOnboardingSurveyDone(session);
  // الحسابُ الموقوف يرى رسالةَ إيقافه في الرئيسية — لا صفحةَ بياناتٍ يعدّلها
  if (!member.isActive) redirect("/member");

  const locale = await getLocale();
  const t = getDictionary(locale);
  const P = t.memberProfile;
  const theme = themeFromColor(member.department?.colorHex ?? BRAND.temptress);
  const [openTermination, opaque] = await Promise.all([openRequestFor(session.user.id), avatarHasTransparency(member.avatarData)]);
  const shownDepartment = member.department ? { name: member.department.name, colorHex: member.department.colorHex } : null;

  return (
    <div className="min-h-screen bg-page">
      <main className="page-shell">
        <PageHeader title={P.title} description={P.subtitle} actions={<a href="#edit" className="wizard-btn-2">{P.editTitle}</a>} />

        {/* الهويّة في سطرٍ واحد — كبطاقة ملفّ القائد تماماً */}
        <Card className="flex flex-wrap items-center gap-4 p-5" style={{ borderTop: `5px solid ${member.department?.colorHex ?? BRAND.temptress}` }}>
          <PersonAvatar
            src={avatarUrl("member", member.id, member.avatarVersion)}
            name={member.fullName}
            gender={member.gender}
            color={portraitColorFor("member", shownDepartment)}
            className="h-20 w-20"
            textClassName="text-2xl"
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold">{member.fullName}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-black/60">
              {shownDepartment && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: shownDepartment.colorHex }} />
                  {shownDepartment.name}
                </span>
              )}
              {member.jobTitle && <span>· {member.jobTitle}</span>}
              {member.employeeNo != null && (
                <span>
                  · {t.member.employeeId}: <span dir="ltr" className="font-bold tracking-wide">{employeeIdLabel(member.employeeNo)}</span>
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-black/45">
              {P.since}: {formatDate(member.createdAt)}
            </p>
          </div>
        </Card>

        <div className="profile-grid">
          <div className="dash-col">
            {/* «بطاقتي» — الرسميةُ بصورته، بوجهيها وطباعتها */}
            <section id="card" className="scroll-mt-24">
              <MyMembershipCard
                card={
                  MY_CARD_READY
                    ? {
                        url: shareCardUrl(
                          "business",
                          { kind: "member", id: member.id },
                          "",
                          businessCardVersion({
                            fullName: member.fullName,
                            jobTitle: member.jobTitle,
                            role: session.user.role,
                            departmentName: member.department?.name ?? null,
                            colorHex: member.department?.colorHex ?? null,
                            gender: member.gender,
                            avatarVersion: member.avatarVersion,
                            employeeNo: member.employeeNo,
                          })
                        ),
                        fileName: `TLAQI-${firstName(member.fullName)}`,
                      }
                    : null
                }
                theme={theme}
                L={{
                  title: t.member.myCardTitle,
                  hint: t.member.myCardHint,
                  save: t.member.myCardSave,
                  alt: t.member.myCardAlt,
                  soon: t.member.myCardSoon,
                  soonHint: t.member.myCardSoonHint,
                  flip: t.member.myCardFlip,
                  front: t.member.myCardFront,
                  back: t.member.myCardBack,
                  print: t.member.myCardPrint,
                  printSheet: t.member.myCardPrintSheet,
                }}
              />
            </section>
            <AvatarUpload current={avatarUrl("member", member.id, member.avatarVersion)} theme={theme} opaque={opaque === false} />
            <DigitalCardEntry title={t.digitalCard.openSettings} hint={t.digitalCard.openSettingsHint} />
          </div>

          <div className="dash-col">
            <Card className="scroll-mt-24 p-5" id="edit">
              <h2 className="text-base font-bold">{P.editTitle}</h2>
              <p className="mb-4 mt-1 text-xs leading-relaxed text-black/50">{P.editHint}</p>
              <ProfileForm
                mode="member"
                theme={theme}
                defaults={{
                  fullName: member.fullName,
                  email: member.email,
                  phone: member.phone ?? "",
                  jobTitle: member.jobTitle ?? "",
                  gender: member.gender,
                  specialization: member.specialization ?? "",
                  section: member.section ?? "",
                }}
              />
            </Card>

            <Card className="p-5">
              <h2 className="text-base font-bold">{P.accountTitle}</h2>
              <div className="mt-3">
                {/* تغييرُ كلمة المرور هنا وحدها — لا في القائمة الجانبية (قرار المؤسس) */}
                <a href="/change-password" className="wizard-btn-2">
                  {t.common.changePassword}
                </a>
              </div>
            </Card>
            <SecurityGuidance theme={theme} totpEnabled={null} />
            <WelcomeMailCard
              theme={theme}
              sentAt={member.welcomeEmailSentAt ? formatDate(member.welcomeEmailSentAt) : null}
              canReport={member.welcomeEmailCount < WELCOME_MAX_SENDS}
              resenderLabel={t.shell.roles[resenderRoleFor("member")]}
            />
          </div>
        </div>

        {/* سجلُّ التنبيهات كاملاً — وما لم يُقرّ به منها يظهر أيضاً في «يحتاج إجراءك» بالرئيسية */}
        <section id="warnings" className="scroll-mt-24">
          <h2 className="mb-3 text-base font-bold sm:text-lg">{P.warningsAll}</h2>
          {member.warnings.length === 0 ? (
            <Card className="p-6 text-center text-sm text-black/45">{t.member.warningsEmpty}</Card>
          ) : (
            <div className="flex flex-col gap-3">
              {member.warnings.map((w) => (
                <WarningCard
                  key={w.id}
                  theme={theme}
                  warning={{ id: w.id, reason: w.reason, createdAt: w.createdAt.toISOString(), acknowledgedAt: w.acknowledgedAt ? w.acknowledgedAt.toISOString() : null }}
                />
              ))}
            </div>
          )}
        </section>

        <section id="membership" className="scroll-mt-24 flex flex-col gap-4">
          <h2 className="text-base font-bold sm:text-lg">{P.membershipTitle}</h2>
          <TerminationRequestCard
            theme={theme}
            open={
              openTermination
                ? {
                    id: openTermination.id,
                    status: openTermination.status,
                    reason: openTermination.reason,
                    assignmentLabel: openTermination.assignmentLabel,
                    submittedAt: formatDate(openTermination.submittedAt),
                    requestedEndDate: openTermination.requestedEndDate ? formatDate(openTermination.requestedEndDate) : null,
                    decisionNote: openTermination.decisionNote,
                    meetingNote: openTermination.meetingNote,
                  }
                : null
            }
          />
          <GovernanceCharter theme={theme} />
        </section>
      </main>
    </div>
  );
}
