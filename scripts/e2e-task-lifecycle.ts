/** «دورةُ حياة المهمّة» من القسم إلى العضو — في الأنظمة الثلاثة، بأدوارٍ مختلفة.
 *
 *  البلاغ: «القسمُ يُنشئ مهمّةً لعضو؛ يراها العضوُ وتفاصيلَها وموعدَها، ثم يُرفض تحديثُها: غيرُ مخوّل / غيرُ مرتبط».
 *  السببُ الجذري (مُعادٌ إنتاجُه): كلُّ أسبوعٍ مقفلٌ للتنفيذ حتى يُفتح بعد دورته كاملة — والعضوُ يرى المهمّةَ قبلها.
 *  قرارُ المؤسس: **المكلَّفُ يعمل على مهمّته فورَ إسنادها** ما لم يُغلَق أسبوعُها؛ وما سواه بقفله.
 *  وقرارُه بعدها (ديسمبر ٢٠٢٦): **خطةُ القسم بيد قائده** — يبنيها على توجّه تلاقي العام، ويُقفل مهامَّها كلَّها (مهامَّ أعضائه
 *  ومهامَّه)، ويُمدّد ويُسقط؛ والرئيسُ التنفيذيُّ يعتمد الخطةَ العامة وحدها، ويبقى احتياطاً لقسمٍ شغر مقعدُ قائده.
 *  وفي التسويق: كان المُسنَدُ إليه يفقد حقَّ تحديث مهمّته إن عُدّلت قدراتُه بعد الإسناد — وهي باقيةٌ في «مهامي».
 *
 *  التشغيل على قاعدةٍ اصطناعية: DATABASE_URL=… npx tsx --tsconfig tsconfig.json scripts/e2e-task-lifecycle.ts */
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/credentials";
import { currentAndNextPeriod } from "@/lib/execution";
import { ensureWeekPlan } from "@/lib/carryover";
import { createTask, updateTaskState, submitTaskWork, reviewTask, changeTaskDeadline } from "@/lib/tasks";
import { proposeObjective, createGoal, decideGoal } from "@/lib/goals";
import { alertsForUser } from "@/lib/alerts";
import { myTasks } from "@/lib/executionViews";
import { orgActor } from "@/lib/org/actor";
import { decideCommittee } from "@/lib/committees";
import { createCommittee } from "@/lib/org/committeeService";
import { createCommitteeTask, updateCommitteeTaskStatus } from "@/lib/org/committeeWork";
import { marketingActor } from "@/lib/marketing/access";
import { addTeamMember, setCapabilities, setMemberActive } from "@/lib/marketing/team";
import { createCampaign, addCampaignMember, removeCampaignMember } from "@/lib/marketing/campaigns";
import { createTask as createMkTask, setTaskStatus } from "@/lib/marketing/tasks";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "")) {
  console.error("قاعدةٌ محلية اصطناعية فقط");
  process.exit(2);
}

const log: string[] = [];
const chk = (name: string, ok: boolean, detail = "") => log.push(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
const MARK = `e2e-tl-${Date.now().toString(36)}`;
const DOMAIN = "@task-lifecycle.test";
const why = (r: { ok: boolean; reason?: string }) => (r.ok ? "" : (r as { reason: string }).reason);
const code = (r: unknown) => JSON.stringify(r);
const sess = (id: string, role: string, name: string, departmentId: string | null, departmentSlug: string | null = null) =>
  ({ user: { id, role, name, email: `${id}${DOMAIN}`, departmentId, departmentSlug } }) as unknown as Session;

async function main() {
  const made = { users: [] as string[], members: [] as string[], invites: [] as string[], depts: [] as string[], tasks: [] as string[], campaigns: [] as string[], objectives: [] as string[], goals: [] as string[] };
  const founder = await prisma.user.findFirstOrThrow({ where: { role: "super_admin" }, select: { id: true, fullName: true } });
  const tech = await prisma.department.findFirstOrThrow({ where: { slug: "tech", parentId: null } });
  const mkt = await prisma.department.findFirstOrThrow({ where: { slug: "marketing", parentId: null } });
  const hr = await prisma.department.findFirstOrThrow({ where: { slug: "hr", parentId: null } });
  const track = await prisma.testTrack.findFirstOrThrow({ select: { id: true } });
  const pw = await hashPassword(`${MARK}-x`);
  // لا يجتمع رئيسان تنفيذيان نشطان: يُنحّى من في نسخة الفحص
  const prevExecs = await prisma.user.findMany({ where: { role: "executive", isActive: true }, select: { id: true } });
  await prisma.user.updateMany({ where: { id: { in: prevExecs.map((e) => e.id) } }, data: { isActive: false } });
  const mkUser = async (key: string, role: "department_admin" | "executive", departmentId: string | null) => {
    const u = await prisma.user.create({ data: { fullName: `${MARK} ${key}`, email: `${MARK}-${key}${DOMAIN}`, passwordHash: pw, role, departmentId, isActive: true } });
    made.users.push(u.id);
    return u;
  };
  const mkMember = async (key: string, departmentId: string) => {
    const email = `${MARK}-${key}${DOMAIN}`;
    const inv = await prisma.invite.create({ data: { fullName: key, email, targetRole: "member", departmentId, testTrackId: track.id, invitedById: founder.id, status: "used" } });
    made.invites.push(inv.id);
    const m = await prisma.member.create({
      data: { fullName: `${MARK} ${key}`, email, departmentId, inviteId: inv.id, passwordHash: pw, approvalStatus: "approved", testStatus: "passed", isActive: true, mustChangePassword: false },
    });
    made.members.push(m.id);
    return m;
  };

  const { current } = await currentAndNextPeriod();
  const periodWas = current.state;
  try {
    const lead = await mkUser("lead", "department_admin", tech.id);
    const exec = await mkUser("exec", "executive", null);
    const [m1, m2, m3] = [await mkMember("m1", tech.id), await mkMember("m2", tech.id), await mkMember("m3", tech.id)];
    const outsider = await mkMember("out", hr.id);
    const L = sess(lead.id, "department_admin", lead.fullName, tech.id, "tech");
    const E = sess(exec.id, "executive", exec.fullName, null);
    const M1 = sess(m1.id, "member", m1.fullName, tech.id, "tech");
    const M2 = sess(m2.id, "member", m2.fullName, tech.id, "tech");
    const OUT = sess(outsider.id, "member", outsider.fullName, hr.id, "hr");

    // ═══ ١) خطةُ القسم الأسبوعية (PlanTask)
    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: "draft" } });
    const plan = await ensureWeekPlan(current.id, tech.id);
    const t = await createTask({
      planId: plan.id, title: `${MARK} مهمّة العضو`, acceptanceCriteria: "تقريرٌ بالأرقام", ownerMemberId: m1.id,
      dueAt: new Date(Date.now() + 3 * 86400e3), weight: 1, session: L,
    });
    chk("١ · القائدُ يُنشئ مهمّةً لعضوٍ في قسمه والأسبوعُ قيد البناء", t.ok, why(t));
    if (!t.ok) throw new Error("stop");
    made.tasks.push(t.id);
    chk("٢ · وتظهر للعضو في «ما عليّ»", (await myTasks({ memberId: m1.id })).some((x) => x.id === t.id));
    chk("٢ · ولا تظهر لزميله", !(await myTasks({ memberId: m2.id })).some((x) => x.id === t.id));

    const start = await updateTaskState({ taskId: t.id, state: "in_progress", session: M1 });
    chk("٣ · العضوُ المكلَّف يبدأ مهمّتَه قبل فتح الأسبوع (كان يُرفض)", start.ok, why(start));
    const noReason = await updateTaskState({ taskId: t.id, state: "blocked", blockedReason: "  ", session: M1 });
    chk("٤ · والمعوّقُ لا يُعلَن بلا سبب", !noReason.ok);
    const blocked = await updateTaskState({ taskId: t.id, state: "blocked", blockedReason: "ننتظر بيانات القسم المالي", session: M1 });
    chk("٤ · ويُعلن معوّقاً بسببه", blocked.ok, why(blocked));
    const resume = await updateTaskState({ taskId: t.id, state: "in_progress", session: M1 });
    chk("٤ · ويستأنف", resume.ok, why(resume));

    const peer = await updateTaskState({ taskId: t.id, state: "in_progress", session: M2 });
    chk("٥ · زميلُه في القسم لا يُحدِّث مهمّتَه", !peer.ok, why(peer));
    const foreign = await updateTaskState({ taskId: t.id, state: "in_progress", session: OUT });
    chk("٥ · ولا عضوُ قسمٍ آخر", !foreign.ok, why(foreign));
    // لا إذنَ فتحٍ للأسبوع بعد الآن: القائدُ يدير خطةَ قسمه في كل أسبوعٍ لم يُغلَق
    const byLeadDraft = await updateTaskState({ taskId: t.id, state: "in_progress", session: L });
    chk("٥ · والقائدُ يُحدِّثها في خطة قسمه بلا انتظار إذنِ فتح", byLeadDraft.ok, why(byLeadDraft));

    const noEvidence = await submitTaskWork({ taskId: t.id, note: "أنجزتُ التقرير", session: M1 });
    chk("٦ · والتسليمُ بلا دليلٍ يُرفض", !noEvidence.ok);
    const peerSubmit = await submitTaskWork({ taskId: t.id, note: "x", evidenceUrl: "https://docs.google.com/document/d/x", session: M2 });
    chk("٦ · ولا يرفعه غيرُ صاحبها", !peerSubmit.ok);
    const sub = await submitTaskWork({ taskId: t.id, note: "أنجزتُ التقرير", evidenceUrl: "https://docs.google.com/document/d/abc", session: M1 });
    chk("٦ · والمكلَّفُ يرفع تسليمَه بدليله", sub.ok, why(sub));
    chk("٦ · فتصير «بانتظار التحقّق» لا «منجزة»", (await prisma.planTask.findUniqueOrThrow({ where: { id: t.id } })).execState === "submitted");

    const selfReview = await reviewTask({ taskId: t.id, decision: "verified", session: M1 });
    chk("٧ · العضوُ لا يتحقّق من عمله", !selfReview.ok);

    // ── من يُقفل: مهمّةُ العضو عند قائد قسمه — لا زميلُه ولا قائدُ قسمٍ آخر
    const hrLead = await mkUser("hrlead", "department_admin", hr.id);
    const HRL = sess(hrLead.id, "department_admin", hrLead.fullName, hr.id, "hr");
    const otherLead = await reviewTask({ taskId: t.id, decision: "verified", session: HRL });
    chk("٧أ · قائدُ قسمٍ آخر لا يُقفل مهمّةَ العضو", !otherLead.ok, why(otherLead));
    const peerVerify = await reviewTask({ taskId: t.id, decision: "verified", session: M2 });
    chk("٧أ · ولا زميلُه", !peerVerify.ok, why(peerVerify));
    const leadAlerts = await alertsForUser(L);
    chk(
      "٧أ · وقائدُ قسمه يُنبَّه بأن تسليماً ينتظر قفلَه — ورابطُه خطةُ قسمه",
      leadAlerts.some((a) => a.id === "exec-verify" && a.href.includes("/admin/departments/tech")),
      leadAlerts.map((a) => a.id).join(",")
    );
    const returnNoReason = await reviewTask({ taskId: t.id, decision: "returned", session: L });
    chk("٧ب · والردُّ بلا سببٍ مكتوب يُرفض", !returnNoReason.ok);
    const returned = await reviewTask({ taskId: t.id, decision: "returned", note: "ينقص جدول الأرقام", session: L });
    chk("٧ب · وقائدُ قسمه يردّها بسببٍ مكتوب", returned.ok, why(returned));
    const resub = await submitTaskWork({ taskId: t.id, note: "أضفتُ الجدول", evidenceUrl: "https://docs.google.com/document/d/abc2", session: M1 });
    chk("٧ب · فيُعيد العضوُ تسليمَه", resub.ok, why(resub));
    const verified = await reviewTask({ taskId: t.id, decision: "verified", note: "مطابق", session: L });
    chk("٧ب · وقائدُ قسمه يُقفلها (يتحقّق منها)", verified.ok, why(verified));
    const vt = await prisma.planTask.findUniqueOrThrow({ where: { id: t.id }, select: { execState: true, verifiedByName: true } });
    chk("٧ب · فتصير «متحقَّقاً منها» باسم قائدها", vt.execState === "verified" && vt.verifiedByName === lead.fullName, `${vt.execState} / ${vt.verifiedByName}`);

    // ── التزامُ القائد نفسه: جزءٌ من خطة قسمه، يُقفله بنفسه (قرار المؤسس) — ويُحاسَب بنسبة قسمه في اجتماع السبت
    const lt = await createTask({
      planId: plan.id, title: `${MARK} التزامُ القائد`, acceptanceCriteria: "خطةُ الربع مكتوبة", ownerUserId: lead.id,
      dueAt: new Date(Date.now() + 3 * 86400e3), weight: 1, session: L,
    });
    if (lt.ok) made.tasks.push(lt.id);
    const lsub = lt.ok ? await submitTaskWork({ taskId: lt.id, note: "كتبتُ الخطة", evidenceUrl: "https://docs.google.com/document/d/lead", session: L }) : { ok: false as const, reason: "no lt" };
    chk("٧ج · القائدُ يرفع تسليمَ التزامه هو", lsub.ok, why(lsub));
    const hrLeadOnIt = lt.ok ? await reviewTask({ taskId: lt.id, decision: "verified", session: HRL }) : { ok: true as const, message: "" };
    chk("٧ج · ولا يُقفله قائدُ قسمٍ آخر", !hrLeadOnIt.ok, why(hrLeadOnIt as { ok: boolean; reason?: string }));
    const selfLead = lt.ok ? await reviewTask({ taskId: lt.id, decision: "verified", note: "اكتملت", session: L }) : { ok: false as const, reason: "no lt" };
    chk("٧ج · والقائدُ يُقفل التزامَه بنفسه", selfLead.ok, why(selfLead));

    // ── القائدُ يدير خطتَه: يُمدّد الموعدَ بسببه — والعضوُ لا؛ والرئيسُ التنفيذيُّ احتياطٌ لقسمٍ تأخّر قائدُه
    const t2x = await createTask({
      planId: plan.id, title: `${MARK} مهمّةٌ تُمدَّد`, acceptanceCriteria: "معيار", ownerMemberId: m1.id,
      dueAt: new Date(Date.now() + 2 * 86400e3), weight: 1, session: L,
    });
    if (t2x.ok) made.tasks.push(t2x.id);
    const memberExt = t2x.ok ? await changeTaskDeadline({ taskId: t2x.id, newDueAt: new Date(Date.now() + 9 * 86400e3), reason: "أحتاج وقتاً", session: M1 }) : { ok: true as const, message: "" };
    chk("٧د · العضوُ لا يُمدّد موعدَه", !memberExt.ok, why(memberExt as { ok: boolean; reason?: string }));
    const noReasonExt = t2x.ok ? await changeTaskDeadline({ taskId: t2x.id, newDueAt: new Date(Date.now() + 9 * 86400e3), reason: " ", session: L }) : { ok: true as const, message: "" };
    chk("٧د · والتمديدُ بلا سببٍ يُرفض", !noReasonExt.ok);
    const ext = t2x.ok ? await changeTaskDeadline({ taskId: t2x.id, newDueAt: new Date(Date.now() + 9 * 86400e3), reason: "طلب العضو", session: L }) : { ok: false as const, reason: "no t2x" };
    chk("٧د · وقائدُ القسم يُمدّد موعدَ مهمّةٍ في خطته بسببٍ مكتوب", ext.ok, why(ext));
    const extended = t2x.ok ? await prisma.planTask.findUniqueOrThrow({ where: { id: t2x.id }, select: { dueAt: true, originalDueAt: true } }) : null;
    chk("٧د · والموعدُ الأصليُّ محفوظ", !!extended && extended.originalDueAt.getTime() < extended.dueAt.getTime());
    const hrExt = t2x.ok ? await changeTaskDeadline({ taskId: t2x.id, newDueAt: new Date(Date.now() + 10 * 86400e3), reason: "x", session: HRL }) : { ok: true as const, message: "" };
    chk("٧د · ولا يُمدّد قائدُ قسمٍ آخر", !hrExt.ok, why(hrExt as { ok: boolean; reason?: string }));
    const t3 = await createTask({
      planId: plan.id, title: `${MARK} مهمّة الزميل`, acceptanceCriteria: "معيار", ownerMemberId: m2.id,
      dueAt: new Date(Date.now() + 3 * 86400e3), weight: 1, session: L,
    });
    if (t3.ok) made.tasks.push(t3.id);
    if (t3.ok) await submitTaskWork({ taskId: t3.id, note: "تم", evidenceUrl: "https://docs.google.com/document/d/m2", session: M2 });
    const execFallback = t3.ok ? await reviewTask({ taskId: t3.id, decision: "verified", note: "تأخّر قائدها", session: E }) : { ok: false as const, reason: "no t3" };
    chk("٧د · وللرئيس التنفيذي أن يُقفل مهمّةَ العضو إن تأخّر قائدُها", execFallback.ok, why(execFallback));

    // ── الهدفُ غيرُ المهمّة: هدفُ القسم من خطته يضعه قائدُه فيسري — والخطةُ العامة للرئيس التنفيذي
    const obj = await proposeObjective({ departmentId: tech.id, title: `${MARK} هدفُ القسم الرئيسي`, session: L });
    if (obj.ok) made.objectives.push(obj.id);
    chk("٧هـ · قائدُ القسم يضع هدفَ قسمه فيسري فوراً — بلا اعتمادٍ تنفيذي", obj.ok && obj.status === "approved", obj.ok ? obj.status : why(obj));
    const hrObj = await proposeObjective({ departmentId: tech.id, title: `${MARK} هدفٌ لقسمٍ ليس قسمَه`, session: HRL });
    chk("٧هـ · ولا يضع قائدٌ هدفاً لقسمٍ غير قسمه", !hrObj.ok, why(hrObj));
    const memberObj = await proposeObjective({ departmentId: tech.id, title: `${MARK} عضوٌ يضع هدفاً`, session: M1 });
    chk("٧هـ · ولا العضو", !memberObj.ok, why(memberObj));
    const leadGoal = await createGoal({
      title: `${MARK} هدفٌ عامٌّ من القائد`, description: "و", rationale: "س", successCriteria: "م",
      startDate: new Date(), dueDate: new Date(Date.now() + 30 * 86400e3), session: L,
    });
    if (leadGoal.ok) made.goals.push(leadGoal.id);
    chk("٧هـ · وخطةُ تلاقي العامة لا تسري من القائد — يقترحها", leadGoal.ok && leadGoal.status === "proposed", leadGoal.ok ? leadGoal.status : why(leadGoal));
    const leadDecidesGoal = leadGoal.ok ? await decideGoal({ goalId: leadGoal.id, decision: "approved", session: L }) : { ok: true as const, message: "" };
    chk("٧هـ · ولا يعتمدها هو", !leadDecidesGoal.ok, why(leadDecidesGoal as { ok: boolean; reason?: string }));
    const execDecidesGoal = leadGoal.ok ? await decideGoal({ goalId: leadGoal.id, decision: "approved", session: E }) : { ok: false as const, reason: "no goal" };
    chk("٧هـ · والرئيسُ التنفيذيُّ يعتمد الخطةَ العامة", execDecidesGoal.ok, why(execDecidesGoal));

    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: "open" } });
    const t2 = await createTask({
      planId: plan.id, title: `${MARK} مهمّة ثانية`, acceptanceCriteria: "معيار", ownerMemberId: m1.id,
      dueAt: new Date(Date.now() + 3 * 86400e3), weight: 1, session: L,
    });
    if (t2.ok) made.tasks.push(t2.id);
    const byLeadOpen = t2.ok ? await updateTaskState({ taskId: t2.id, state: "in_progress", session: L }) : { ok: false as const, reason: "no t2" };
    chk("٨ · وبعد الفتح يُحدِّثها القائدُ كما كان", byLeadOpen.ok, why(byLeadOpen));
    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: "closed" } });
    const closed = t2.ok ? await updateTaskState({ taskId: t2.id, state: "blocked", blockedReason: "x", session: M1 }) : { ok: true };
    chk("٩ · والأسبوعُ المُغلَق لا يكتب فيه صاحبُ المهمّة", !closed.ok, why(closed as { ok: boolean; reason?: string }));
    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: periodWas } });

    // ═══ ٢) مهامُّ اللجنة (CommitteeTask)
    const LA = (await orgActor(L))!;
    const com = await createCommittee(LA, tech.id, {
      name: `${MARK} لجنة`, purpose: "غرض", description: "وصف", scope: "نطاق", kind: "permanent",
      leadMemberId: m3.id, memberIds: [m1.id, m2.id], submit: true,
    } as Parameters<typeof createCommittee>[2]);
    chk("١٠ · لجنةٌ بقائدٍ وعضوين", com.ok, com.ok ? "" : code(com));
    if (com.ok) {
      made.depts.push(com.id);
      await decideCommittee({ committeeId: com.id, decision: "approved", session: E });
      const CL = (await orgActor(sess(m3.id, "member", m3.fullName, tech.id)))!;
      const A1 = (await orgActor(M1))!;
      const A2 = (await orgActor(M2))!;
      const AO = (await orgActor(OUT))!;
      const ct = await createCommitteeTask(CL, com.id, { title: `${MARK} مهمّة لجنة`, assigneeMemberId: m1.id, dueAt: new Date(Date.now() + 86400e3).toISOString().slice(0, 10) });
      chk("١١ · قائدُ اللجنة يُسند مهمّةً لعضو", ct.ok, ct.ok ? "" : code(ct));
      if (ct.ok) {
        const s1 = await updateCommitteeTaskStatus(A1, ct.id, "in_progress");
        chk("١١ · والمُسنَدُ إليه يبدأها", s1.ok, s1.ok ? "" : code(s1));
        const s2 = await updateCommitteeTaskStatus(A2, ct.id, "done");
        chk("١١ · وزميلُه في اللجنة لا يُنجزها", !s2.ok);
        const s3 = await updateCommitteeTaskStatus(AO, ct.id, "done");
        chk("١١ · ولا من هو خارجها", !s3.ok);
        const s4 = await updateCommitteeTaskStatus(A1, ct.id, "cancelled");
        chk("١١ · والإلغاءُ لقائد اللجنة لا للمُسنَد إليه", !s4.ok);
        const s5 = await updateCommitteeTaskStatus(A1, ct.id, "done");
        chk("١١ · والمُسنَدُ إليه يُنجزها", s5.ok, s5.ok ? "" : code(s5));
        await prisma.committeeTask.delete({ where: { id: ct.id } });
      }
    }

    // ═══ ٣) مهامُّ حملات التسويق (MarketingTask)
    const mLead = await mkUser("mlead", "department_admin", mkt.id);
    const mm = await mkMember("writer", mkt.id);
    const MK = (await marketingActor(sess(mLead.id, "department_admin", mLead.fullName, mkt.id, "marketing")))!;
    const team = await addTeamMember(MK, { kind: "member", id: mm.id, capabilities: ["writer"] });
    chk("١٢ · قائدةُ التسويق تضمّ عضواً كاتباً", team.ok, team.ok ? "" : code(team));
    const camp = await createCampaign(MK, { name: `${MARK} حملة`, channels: ["instagram"] });
    if (team.ok && camp.ok) {
      made.campaigns.push(camp.campaignId);
      const added = await addCampaignMember(MK, camp.campaignId, { marketingMemberId: team.memberId, role: "writer" });
      chk("١٢ · وتضيفه إلى فريق الحملة كاتباً", added.ok, added.ok ? "" : code(added));
      const mt = await createMkTask(MK, camp.campaignId, { title: `${MARK} كتابة`, assigneeId: team.memberId, dueAt: new Date(Date.now() + 86400e3) });
      chk("١٢ · وتُسند إليه مهمّة", mt.ok, mt.ok ? "" : code(mt));
      if (mt.ok) {
        const W = async () => (await marketingActor(sess(mm.id, "member", mm.fullName, mkt.id, "marketing")))!;
        const a = await setTaskStatus(await W(), mt.taskId, "in_progress");
        chk("١٣ · والكاتبُ يبدأ مهمّتَه", a.ok, a.ok ? "" : code(a));
        await setCapabilities(MK, team.memberId, ["designer"]);
        const b = await setTaskStatus(await W(), mt.taskId, "done");
        chk("١٣ · وبعد تعديل قدراته يُنجز المهمّةَ المُسنَدةَ إليه (كانت تُرفض: «من مسؤولية المسنَد إليه»)", b.ok, b.ok ? "" : code(b));
        const back = await setTaskStatus(await W(), mt.taskId, "in_progress");
        chk("١٣ · وإعادةُ فتح المنجزة للمنسّق لا له", !back.ok);
        const cm = await prisma.marketingCampaignMember.findFirstOrThrow({ where: { campaignId: camp.campaignId, memberId: team.memberId } });
        await setTaskStatus(MK, mt.taskId, "in_progress");
        await removeCampaignMember(MK, camp.campaignId, cm.id);
        const c = await setTaskStatus(await W(), mt.taskId, "done");
        chk("١٤ · ومن خرج من فريق الحملة لا يُحدِّث مهامَّها", !c.ok, code(c));
        await addCampaignMember(MK, camp.campaignId, { marketingMemberId: team.memberId, role: "designer" });
        await setMemberActive(MK, team.memberId, false);
        const d = await setTaskStatus(await W(), mt.taskId, "done");
        chk("١٤ · ولا العضوُ المُعطَّل في الفريق", !d.ok, code(d));
      }
    }
  } finally {
    await prisma.planTask.deleteMany({ where: { id: { in: made.tasks } } });
    await prisma.departmentObjective.deleteMany({ where: { id: { in: made.objectives } } });
    await prisma.workChange.deleteMany({ where: { goalId: { in: made.goals } } }).catch(() => {});
    await prisma.strategicGoal.deleteMany({ where: { id: { in: made.goals } } }).catch(() => {});
    for (const c of made.campaigns) await prisma.marketingCampaign.delete({ where: { id: c } }).catch(() => {});
    await prisma.marketingEvent.deleteMany({ where: { OR: [{ actorName: { startsWith: MARK } }, { campaignId: { in: made.campaigns } }] } });
    await prisma.marketingMember.deleteMany({ where: { OR: [{ memberId: { in: made.members } }, { userId: { in: made.users } }] } });
    if (made.depts.length) {
      await prisma.committeeTask.deleteMany({ where: { committeeId: { in: made.depts } } });
      await prisma.committeeMembership.deleteMany({ where: { committeeId: { in: made.depts } } });
      await prisma.orgAuditEvent.deleteMany({ where: { entityId: { in: made.depts } } }).catch(() => {});
      await prisma.department.deleteMany({ where: { id: { in: made.depts } } }).catch(() => {});
    }
    await prisma.member.deleteMany({ where: { id: { in: made.members } } }).catch(() => {});
    await prisma.invite.deleteMany({ where: { id: { in: made.invites } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => {});
    await prisma.user.updateMany({ where: { id: { in: prevExecs.map((e) => e.id) } }, data: { isActive: true } });
    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: periodWas } }).catch(() => {});
  }
  const failed = log.filter((l) => l.startsWith("✗")).length;
  console.log(log.join("\n"));
  console.log(`\n${log.length - failed}/${log.length} passed`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(log.join("\n"));
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
