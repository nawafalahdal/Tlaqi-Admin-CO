import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { requireOnboardingSurveyDone } from "@/lib/onboardingGate";
import { prisma } from "@/lib/prisma";
import { themeFromColor, BRAND } from "@/lib/brand";
import { Card } from "@/components/ui";
import { ThemedLockup } from "@/components/Logo";
import { MyTicketCard } from "./MyTicketCard";
import { AlertsPanel } from "@/components/AlertsPanel";
import { MyAssessments } from "@/components/MyAssessments";
import { alertsForMember } from "@/lib/alerts";
import { MyTasks } from "@/components/execution/MyTasks";
import { myTasks } from "@/lib/executionViews";
import { TicketCta } from "@/components/tickets/TicketCta";
import { sweepTicketEscalation, ticketVisibilityWhere, TICKET_LIST_TAKE } from "@/lib/tickets";
import { getLocale, getDictionary } from "@/i18n/server";
import { announcementsForSession } from "@/lib/announcements";
import { AnnouncementList } from "@/app/admin/hub/AnnouncementList";
import { scheduleDueSweeps } from "@/lib/sweepThrottle";
import { WorkspaceOverview } from "@/components/dashboard/WorkspaceOverview";
import { myCommittees } from "@/lib/org/queries";
import { MyCommittees } from "@/app/committees/_components/MyCommittees";
import { employeeIdLabel } from "@/lib/employeeId";

export default async function MemberPortalPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.role !== "member") redirect("/admin");

  const member = await prisma.member.findUniqueOrThrow({
    where: { id: session.user.id },
    include: { department: true, warnings: { orderBy: { createdAt: "desc" } } },
  });

  // حارس المرحلة من قاعدة البيانات: المرشّح يملك حساباً حقيقياً منذ إنشائه،
  // فلا تفتح له البوابة قبل اجتياز الاختبار والاعتماد
  if (member.approvalStatus !== "approved") {
    redirect(member.testStatus === "not_started" ? "/member/test" : "/member/pending");
  }
  await requireOnboardingSurveyDone(session);

  const theme = themeFromColor(member.department?.colorHex ?? BRAND.temptress);
  const t = getDictionary(await getLocale());

  scheduleDueSweeps({ ticket_escalation: () => sweepTicketEscalation() });

  if (!member.isActive) {
    return (
      <main className="auth-page flex min-h-screen flex-col items-center justify-center gap-6 px-4">
        <ThemedLockup height={32} />
        <div className="w-full max-w-md auth-card rounded-3xl bg-white p-8 text-center shadow-xl">
          <h1 className="mb-2 text-lg font-bold text-red-700">{t.member.deactivatedTitle}</h1>
          <p className="text-sm text-black/60">{t.member.deactivatedBody}</p>
        </div>
      </main>
    );
  }

  const unacknowledged = member.warnings.filter((w) => !w.acknowledgedAt).length;

  // وجهاتُ التذكرة صارت لصفحة الرفع (`/member/tickets/new`)
  const [tickets, announcements] = await Promise.all([
    // تذاكره: ما رفعه، وما وُجِّه إليه باسمه، وما وُجِّه إلى قسمه.
    // الأخير كان ناقصاً: مسار العمل اليومي (محتوى ← تصميم ← نشر) يُوجَّه
    // إلى القسم لا إلى شخصٍ بعينه، فكانت تذاكر القسم لا يراها أحد من
    // أعضائه — تُرفع فتقف عند قائده وحده.
    prisma.ticket.findMany({
      where: ticketVisibilityWhere(session),
      orderBy: { createdAt: "desc" },
      take: TICKET_LIST_TAKE,
    }),
    announcementsForSession(session, 6),
  ]);

  const [tasks, committees] = await Promise.all([myTasks({ memberId: member.id }), myCommittees(member.id)]);

  const alerts = await alertsForMember({
    memberId: member.id,
    mustChangePassword: member.mustChangePassword,
    profileCompletedAt: member.profileCompletedAt,
    avatarVersion: member.avatarVersion,
    phone: member.phone,
    unacknowledgedWarnings: unacknowledged,
  }, await getLocale());


  const P = t.memberProfile;
  // التذاكرُ الأحدث خمسٌ ظاهرة، والباقي تحت «كل تذاكري» — لا يطول العمودُ بقائمةٍ لا تنتهي
  const recentTickets = tickets.slice(0, 5);
  const olderTickets = tickets.slice(5);
  const ticketCard = (tk: (typeof tickets)[number]) => (
    <MyTicketCard
      key={tk.id}
      theme={theme}
      ticket={{
        id: tk.id,
        ticketNumber: tk.ticketNumber,
        subject: tk.subject,
        description: tk.description,
        status: tk.status,
        stage: tk.stage,
        stageDueAt: tk.stageDueAt.toISOString(),
        resolutionNote: tk.resolutionNote,
      }}
    />
  );

  /** **رئيسيةُ العضو — ما ينتظره وما يعمل عليه، لا كلُّ ما في المنصة.**
   *
   *  كانت ستّةَ عشر قسماً في عمودٍ بعرض ٦٧٢ بكسل حتى على الشاشات الواسعة (≈٥٠٠٠ بكسل طولاً). وصارت:
   *  «يحتاج إجراءك» أعلاها، ثم عمودان — الرئيسيُّ لما يعمل عليه (الهدف، مهامي، لجاني، الإعلانات، تذاكري)،
   *  والجانبيُّ لما يُرجَع إليه (قسمي وبياناتي، الاجتماعات، التقويم) — يصيران عموداً واحداً حين يضيق المكان.
   *  وما يخصّ العضوَ نفسَه (البطاقة، الصورة، كلمة المرور، الأمان، بريد الترحيب، طلب الإنهاء، الميثاق، سجلّ
   *  التنبيهات) انتقل كلُّه إلى «بياناتي» (`/member/profile`) ولم يُحذف منه شيء. */
  return (
    <div className="min-h-screen bg-page">
      <main className="page-shell">
        <WorkspaceOverview
          session={session}
          layout="columns"
          lead={
            <TicketCta
              href="/member/tickets/new"
              title={t.composer.homeCtaTitle}
              body={t.composer.homeCtaBody}
              cta={t.composer.cta}
            />
          }
          // ما ينتظره أوّلاً — ولا يُقرأ بالتجوال في الصفحات. والتنبيهاتُ غيرُ المُقرّ بها تنبيهٌ هنا،
          // وتفاصيلُها وإقرارُها في «بياناتي» — فلا تتكرّر بطاقاتُها في الصفحتين.
          needs={
            <>
              <AlertsPanel alerts={alerts} title={P.needsAction} />
              {/* اختبارٌ مطلوبٌ منك (تقييمٌ أو منصبٌ في الإدارة العليا) — لا يمسّ عضويتك */}
              <MyAssessments session={session} />
            </>
          }
          main={
            <>
              {/* ما عليه هذا الأسبوع — بمعاييره وأدلّته */}
              {tasks.length > 0 ? (
                <MyTasks tasks={tasks} theme={theme} />
              ) : (
                // «مهامي» قسمٌ ثابت: غيابُه يُقرأ عطلاً، وحالتُه الفارغة تقول ما سيظهر فيه ومتى
                <section data-my-tasks-empty>
                  <Card className="p-5">
                    <h2 className="text-base font-bold">{P.tasksTitle}</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-black/50">{P.noTasks}</p>
                  </Card>
                </section>
              )}
              {/* لجانُه ومهامُّه فيها — منفصلةٌ عن مهامّ الخطة الأسبوعية */}
              <MyCommittees data={committees} L={t.org} theme={theme} />

              <section id="announcements" className="scroll-mt-24">
                <h2 className="mb-3 text-base font-bold sm:text-lg">{t.hub.announcementsTitle}</h2>
                <AnnouncementList
                  viewerId={null}
                  announcements={announcements.map((a) => ({
                    id: a.id,
                    title: a.title,
                    body: a.body,
                    audience: a.audience,
                    departmentName: a.department?.name ?? null,
                    authorId: a.authorId,
                    authorName: a.authorName,
                    createdAt: a.createdAt.toISOString(),
                    meetingUrl: a.meetingUrl,
                    linkUrl: a.linkUrl,
                    linkLabel: a.linkLabel,
                  }))}
                />
              </section>

              <section id="my-tickets" className="scroll-mt-24">
                <h2 className="mb-3 text-base font-bold sm:text-lg">
                  {P.myTickets} {tickets.length > 0 && <span className="text-sm font-normal text-black/45">({tickets.length})</span>}
                </h2>
                {tickets.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-black/45">{t.member.myTicketsEmpty}</Card>
                ) : (
                  <div className="flex flex-col gap-3">
                    {recentTickets.map(ticketCard)}
                    {olderTickets.length > 0 && (
                      <details className="group">
                        <summary className="cursor-pointer select-none rounded-xl px-1 py-2 text-sm font-bold text-black/60 hover:text-black/80">
                          {P.allTickets.replace("{n}", String(tickets.length))}
                        </summary>
                        <div className="mt-3 flex flex-col gap-3">{olderTickets.map(ticketCard)}</div>
                      </details>
                    )}
                  </div>
                )}
              </section>
            </>
          }
          aside={
            // قسمُه وهويّتُه في سطرين — والبابُ إلى «بياناتي» حيث البطاقةُ والحساب
            <Card className="p-5" style={{ borderTop: `4px solid ${member.department?.colorHex ?? BRAND.temptress}` }}>
              <p className="text-xs text-black/45">{P.myDepartment}</p>
              <p className="mt-0.5 text-lg font-bold">{member.department?.name ?? t.member.departmentFallback}</p>
              {member.jobTitle && <p className="text-sm text-black/55">{member.jobTitle}</p>}
              {member.employeeNo != null && (
                <p className="mt-2 text-xs text-black/50">
                  {t.member.employeeId}:{" "}
                  <span dir="ltr" className="font-bold tracking-wide text-black/70">{employeeIdLabel(member.employeeNo)}</span>
                </p>
              )}
              <a href="/member/profile" className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-black/10 px-3.5 py-2.5 hover:bg-black/[0.03]" data-profile-link>
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{P.openProfile}</span>
                  <span className="block text-[11px] leading-relaxed text-black/50">{P.openProfileHint}</span>
                </span>
                <span aria-hidden className="text-lg text-black/35 rtl:rotate-0 ltr:rotate-180">‹</span>
              </a>
            </Card>
          }
        />
      </main>
    </div>
  );
}
