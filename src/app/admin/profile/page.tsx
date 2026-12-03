import { redirect } from "next/navigation";
import { avatarUrl } from "@/lib/avatarUrl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { themeFromColor, SUPER_ADMIN_THEME } from "@/lib/brand";
import { Card } from "@/components/ui";
import { AvatarUpload } from "@/components/AvatarUpload";
import { getLocale, getDictionary } from "@/i18n/server";
import { roleTitle } from "@/lib/gender";
import { formatDate } from "@/lib/format";
import { AdminProfileForm } from "./ProfileForm";
import { seniorDepartment, affiliationFor } from "@/lib/seniorAffiliation";
import { PageHeader } from "@/components/PageHeader";
import { MyAssessments } from "@/components/MyAssessments";
import { avatarHasTransparency } from "@/lib/avatars";
import { WELCOME_MAX_SENDS, resenderRoleFor } from "@/lib/welcomeResend";
import { WelcomeMailCard } from "@/components/WelcomeMailCard";
import { PersonAvatar } from "@/components/PersonAvatar";
import { portraitColorFor } from "@/lib/portraitTone";
import { SecurityGuidance } from "@/components/SecurityGuidance";
import { GovernanceCharter } from "@/components/GovernanceCharter";
import { MyMembershipCard, MY_CARD_READY } from "@/components/MyMembershipCard";
import { DigitalCardEntry } from "@/components/digitalCard/DigitalCardEntry";
import { shareCardUrl } from "@/lib/bannerToken";
import { businessCardVersion } from "@/lib/businessCardData";
import { employeeIdLabel } from "@/lib/employeeId";
import { firstName } from "@/lib/personName";

/** بيانات صاحب الحساب الإداري.
 *
 *  كان العضو يسجّل بياناته كاملة قبل اختباره بينما الحسابات الإدارية —
 *  الفاوندر والتنفيذي والمشغّل وقادة الأقسام — بلا سجلّ إلا اسم وبريد.
 *  اللقب لا يُغني عن السجلّ: من يقود الفريق جزءٌ منه. */
export default async function AdminProfilePage() {
  const locale = await getLocale();
  const L = getDictionary(locale).rProfilePage;
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role === "member") redirect("/member");

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.user.id },
    include: { department: true },
  });

  // المؤسس والتنفيذي ومسؤول التشغيل من الإدارة العليا بدورهم — `seniorAffiliation`.
  // فلا يُسأل أحدهم عن قسمه، وكان المؤسس يُسجّله بنفسه هنا مرّة.
  const shownDepartment = affiliationFor(user.role, user.department, await seniorDepartment());

  const t = getDictionary(locale);
  const tp = t.adminProfile;
  const theme = themeFromColor(user.department?.colorHex ?? SUPER_ADMIN_THEME.colorHex);
  // بجنس صاحبه وقسمه: «قائدة قسم التسويق»
  const roleLabel = roleTitle(user.role, user.gender, user.role === "department_admin" ? user.department?.name : null, locale);
  const identityColor = shownDepartment?.colorHex ?? SUPER_ADMIN_THEME.colorHex;

  return (
    <div className="min-h-screen bg-page">

      <main className="page-shell">
        <PageHeader
          title={tp.title}
          description={tp.subtitle}
          actions={
            <a href="#edit" className="wizard-btn-2">{L.editYourDetails}</a>
          }
        />

        {/* اختبارٌ مطلوبٌ منك (اختبارُ العضو القائم أو منصبُ الإدارة العليا) — لا يمسّ حسابك */}
        <MyAssessments session={session} />

        {/* الهوية في سطرٍ واحد: من أنت في الفريق — كبطاقة ملف الشخص تماماً */}
        <Card className="flex flex-wrap items-center gap-4 p-5" style={{ borderTop: `5px solid ${identityColor}` }}>
          <PersonAvatar
            src={avatarUrl("user", session.user.id, user.avatarVersion)}
            name={user.fullName}
            gender={user.gender}
            color={portraitColorFor(user.role, shownDepartment)}
            className="h-20 w-20"
            textClassName="text-2xl"
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold">{user.fullName}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-black/60">
              {shownDepartment && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: shownDepartment.colorHex }} />
                  {shownDepartment.name}
                </span>
              )}
              <span>· {roleLabel}</span>
              {user.employeeNo != null && (
                <span>
                  · {t.member.employeeId}: <span dir="ltr" className="font-bold tracking-wide">{employeeIdLabel(user.employeeNo)}</span>
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${
                  user.totpEnabled ? "bg-green-50 text-green-800 ring-green-200" : "bg-amber-50 text-amber-900 ring-amber-200"
                }`}
              >
                {user.totpEnabled ? L.twoFactorAuthenticationIs : L.twoFactorAuthenticationIs2}
              </span>
            </p>
            <p className="mt-1 text-xs text-black/45">
              {tp.since}: {formatDate(user.createdAt)}
            </p>
          </div>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* الهوية: تُعرض ولا تُعدَّل من هنا */}
          <Card className="p-5">
            <h2 className="text-base font-bold">{L.account}</h2>
            <dl className="mt-3 divide-y divide-black/[0.06]">
              <Row label={tp.email} value={user.email} ltr />
              <Row label={tp.since} value={formatDate(user.createdAt)} />
              <Row
                label={tp.completedAt}
                value={user.profileCompletedAt ? formatDate(user.profileCompletedAt) : tp.notCompleted}
              />
            </dl>
            <p className="mt-3 text-xs text-black/40">{tp.identityNote}</p>
          </Card>

          <div className="flex flex-col gap-5">
            {/* بطاقة الانضمام: إيصالُها، و«لم تصلني» بلاغٌ لمسؤول التشغيل */}
            <WelcomeMailCard
              theme={theme}
              sentAt={user.welcomeEmailSentAt ? formatDate(user.welcomeEmailSentAt) : null}
              // المؤسسُ لنفسه بلا سقف؛ وغيرُه بطاقةُ الاعتماد وإعادةٌ واحدة
              canReport={user.role === "super_admin" || user.welcomeEmailCount < WELCOME_MAX_SENDS}
              selfSend={user.role === "super_admin" ? user.id : undefined}
              resenderLabel={t.shell.roles[resenderRoleFor(user.role)]}
            />
            <Card className="p-5">
              <h2 className="text-base font-bold">{L.security}</h2>
              <p className="mt-1 text-xs leading-relaxed text-black/50">
                {user.totpEnabled
                  ? L.yourSignInIs
                  : L.yourSignInHangs}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href="/admin/security" className="wizard-btn-2">{L.twoFactorAuthentication}</a>
                <a href="/change-password" className="wizard-btn-2">{L.changePassword}</a>
              </div>
            </Card>
          </div>
        </div>

        {/* الصورة الشخصية — لكل شخصٍ لا للقادة وحدهم */}
        <AvatarUpload
          current={avatarUrl("user", session.user.id, user.avatarVersion)}
          theme={theme}
          opaque={(await avatarHasTransparency(user.avatarData)) === false}
        />

        {/* «بطاقتي» للجميع لا للأعضاء وحدهم (قرار المؤسس): المؤسسُ والإدارةُ العليا والقادةُ هنا،
            بطاقةُ الحساب نفسِه (`user`) الرسميةُ المعتمدة بصورته */}
        <MyMembershipCard
          card={
            MY_CARD_READY
              ? {
                  url: shareCardUrl(
                    "business",
                    { kind: "user", id: user.id },
                    "",
                    businessCardVersion({
                      fullName: user.fullName,
                      jobTitle: user.jobTitle,
                      role: user.role,
                      departmentName: shownDepartment?.name ?? null,
                      colorHex: shownDepartment?.colorHex ?? null,
                      gender: user.gender,
                      avatarVersion: user.avatarVersion,
                      employeeNo: user.employeeNo,
                    })
                  ),
                  fileName: `TLAQI-${firstName(user.fullName)}`,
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

        <DigitalCardEntry title={t.digitalCard.openSettings} hint={t.digitalCard.openSettingsHint} />

        <Card className="p-5 sm:p-6" id="edit">
          <h2 className="text-base font-bold">{tp.formTitle}</h2>
          <p className="mb-4 mt-1 text-xs leading-relaxed text-black/45">{tp.formHint}</p>
          <AdminProfileForm
            theme={theme}
            defaults={{
              fullName: user.fullName,
              phone: user.phone ?? "",
              jobTitle: user.jobTitle ?? "",
              specialization: user.specialization ?? "",
              section: user.section ?? "",
              gender: user.gender ?? null,
            }}
          />
        </Card>

        {/* المرجع: يُفتح عند الحاجة ولا يُطيل الصفحة */}
        <details className="group rounded-2xl">
          <summary className="wizard-btn-2 cursor-pointer list-none">{L.passwordRulesAndTwo}</summary>
          <div className="mt-3">
            <SecurityGuidance theme={theme} totpEnabled={user.totpEnabled} />
          </div>
        </details>
        <details className="group rounded-2xl">
          <summary className="wizard-btn-2 cursor-pointer list-none">{L.governanceWhatIsRequired}</summary>
          <div className="mt-3">
            <GovernanceCharter theme={theme} />
          </div>
        </details>
      </main>
    </div>
  );
}

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="text-xs text-black/45">{label}</dt>
      <dd className={`text-sm font-semibold ${ltr ? "break-all" : ""}`} dir={ltr ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}
