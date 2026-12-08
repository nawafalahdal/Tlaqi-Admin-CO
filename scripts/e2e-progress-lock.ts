/** **قفلُ تقدّم الأقسام في اجتماع السبت** (قرار المؤسس، ديسمبر ٢٠٢٦) — بأدوارٍ مختلفة، على قاعدةٍ اصطناعية محلية.
 *
 *  الرئيسُ التنفيذيُّ يعتمد خطةَ تلاقي العامة؛ وكلُّ قائدٍ يبني عليها خطةَ قسمه ويُقفل مهامَّها؛ وفي اجتماع السبت يُقفل
 *  **مسؤولُ المتابعة والتشغيل** نسبةَ كل قسم (مقترَحةً من المهامّ المُقفلة، أو مُعدَّلةً بسببها)، ومعه المؤسسُ والرئيسُ
 *  التنفيذيُّ احتياطاً. والنسبةُ العامة متوسّطُ الأقسام — ويراها الجميع. والأسبوعُ يُفتَح عند بدايته، ويُغلَق المنقضي ويُرحَّل.
 *
 *    DATABASE_URL=…(محلية) npx tsx --tsconfig tsconfig.json scripts/e2e-progress-lock.ts */
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/credentials";
import { currentAndNextPeriod, ensurePeriod, periodStartFor } from "@/lib/execution";
import { ensureWeekPlan, sweepCarryover } from "@/lib/carryover";
import { createTask, submitTaskWork, reviewTask } from "@/lib/tasks";
import { createGoal, proposeObjective } from "@/lib/goals";
import { lockWeekProgress, generalPlanProgress, suggestedProgress, workingDepartments } from "@/lib/progressLock";
import { saveMeetingSettings, meetingSettings } from "@/lib/reviewMeeting";

if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "")) {
  console.error("قاعدةٌ محلية اصطناعية فقط");
  process.exit(2);
}

const log: string[] = [];
const chk = (name: string, ok: boolean, detail = "") => log.push(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
const MARK = `e2e-pl-${Date.now().toString(36)}`;
const DOMAIN = "@progress-lock.test";
const why = (r: { ok: boolean; reason?: string }) => (r.ok ? "" : (r as { reason: string }).reason);
const sess = (id: string, role: string, name: string, departmentId: string | null) =>
  ({ user: { id, role, name, email: `${id}${DOMAIN}`, departmentId, departmentSlug: null } }) as unknown as Session;

async function main() {
  const made = { users: [] as string[], members: [] as string[], invites: [] as string[], tasks: [] as string[], goals: [] as string[], objectives: [] as string[], periods: [] as string[] };
  const founder = await prisma.user.findFirstOrThrow({ where: { role: "super_admin" }, select: { id: true, fullName: true } });
  const tech = await prisma.department.findFirstOrThrow({ where: { slug: "tech", parentId: null } });
  const track = await prisma.testTrack.findFirstOrThrow({ select: { id: true } });
  const pw = await hashPassword(`${MARK}-x`);
  // مقعدٌ واحدٌ للتنفيذي ولمسؤول التشغيل: يُنحّى من في نسخة الفحص ويُعاد بعده
  const prevSeats = await prisma.user.findMany({ where: { role: { in: ["executive", "operations_officer"] }, isActive: true }, select: { id: true } });
  await prisma.user.updateMany({ where: { id: { in: prevSeats.map((u) => u.id) } }, data: { isActive: false } });
  const prevGoals = await prisma.strategicGoal.findMany({ where: { status: { in: ["approved", "active"] } }, select: { id: true, status: true } });
  await prisma.strategicGoal.updateMany({ where: { id: { in: prevGoals.map((g) => g.id) } }, data: { status: "draft" } });
  const prevLocks = await prisma.departmentProgressLock.findMany();
  await prisma.departmentProgressLock.deleteMany({});
  const settingsBefore = await meetingSettings();
  const configRow = await prisma.meetingConfig.findUnique({ where: { id: "main" } });
  const mkUser = async (key: string, role: "department_admin" | "executive" | "operations_officer", departmentId: string | null) => {
    const u = await prisma.user.create({ data: { fullName: `${MARK} ${key}`, email: `${MARK}-${key}${DOMAIN}`, passwordHash: pw, role, departmentId, isActive: true } });
    made.users.push(u.id);
    return u;
  };
  const { current } = await currentAndNextPeriod();
  const periodWas = current.state;
  try {
    const lead = await mkUser("lead", "department_admin", tech.id);
    const exec = await mkUser("exec", "executive", null);
    const ops = await mkUser("ops", "operations_officer", null);
    const email = `${MARK}-m1${DOMAIN}`;
    const inv = await prisma.invite.create({ data: { fullName: "m1", email, targetRole: "member", departmentId: tech.id, testTrackId: track.id, invitedById: founder.id, status: "used" } });
    made.invites.push(inv.id);
    const m1 = await prisma.member.create({ data: { fullName: `${MARK} m1`, email, departmentId: tech.id, inviteId: inv.id, passwordHash: pw, approvalStatus: "approved", testStatus: "passed", isActive: true, mustChangePassword: false } });
    made.members.push(m1.id);
    const L = sess(lead.id, "department_admin", lead.fullName, tech.id);
    const E = sess(exec.id, "executive", exec.fullName, null);
    const O = sess(ops.id, "operations_officer", ops.fullName, null);
    const F = sess(founder.id, "super_admin", founder.fullName, null);
    const M = sess(m1.id, "member", m1.fullName, tech.id);

    // ═══ ١) الأسبوعُ يُفتَح عند بدايته — لا إذنَ ينتظره
    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: "draft" } });
    const reopened = (await currentAndNextPeriod()).current;
    chk("١ · الأسبوعُ الجاري يُفتَح وحده عند بدايته", reopened.state === "open", reopened.state);

    // ═══ ٢) الخطةُ العامة من الرئيس التنفيذي، وخطةُ القسم من قائده
    const goal = await createGoal({ title: `${MARK} خطةُ تلاقي العامة`, description: "التوجّه", rationale: "لماذا", successCriteria: "معيار", startDate: new Date(), dueDate: new Date(Date.now() + 90 * 86400e3), session: E });
    if (goal.ok) made.goals.push(goal.id);
    chk("٢ · الرئيسُ التنفيذيُّ يعتمد الخطةَ العامة", goal.ok && goal.status === "approved", goal.ok ? goal.status : why(goal));
    const obj = goal.ok ? await proposeObjective({ departmentId: tech.id, title: `${MARK} هدفُ التقنية`, goalId: goal.id, session: L }) : { ok: false as const, reason: "no goal" };
    if (obj.ok) made.objectives.push(obj.id);
    chk("٢ · وقائدُ التقنية يبني هدفَ قسمه عليها فيسري", obj.ok && obj.status === "approved", obj.ok ? obj.status : why(obj));
    const plan = await ensureWeekPlan(current.id, tech.id);
    const mk = async (title: string, weight: number) => {
      const r = await createTask({ planId: plan.id, title: `${MARK} ${title}`, acceptanceCriteria: "معيار", ownerMemberId: m1.id, dueAt: new Date(Date.now() + 3 * 86400e3), weight, objectiveId: obj.ok ? obj.id : null, session: L });
      if (r.ok) made.tasks.push(r.id);
      return r;
    };
    const a = await mk("مهمّة أ", 1);
    const b = await mk("مهمّة ب", 1);
    chk("٢ · ومهامُّ القسم مربوطةٌ بهدفه", a.ok && b.ok, why(a.ok ? b : a));
    if (a.ok) {
      await submitTaskWork({ taskId: a.id, note: "تم", evidenceUrl: "https://docs.google.com/document/d/pl-a", session: M });
      const v = await reviewTask({ taskId: a.id, decision: "verified", note: "مطابق", session: L });
      chk("٢ · وقائدُها يُقفل ما سلّمه العضو", v.ok, why(v));
    }

    // ═══ ٣) المقترَح من المهامّ المُقفلة
    const sug = await suggestedProgress([tech.id]);
    chk("٣ · المقترَحُ للتقنية ٥٠٪ (مهمّةٌ من مهمّتين بوزنٍ واحد)", sug.get(tech.id)?.percent === 50, String(sug.get(tech.id)?.percent));
    const depts = await workingDepartments();
    chk("٣ · الأقسامُ العاملة بلا الإدارة العليا ولا اللجان", depts.length > 0 && depts.every((d) => d.slug !== "senior-administration"), depts.map((d) => d.name).join("، "));
    const others = depts.filter((d) => d.id !== tech.id);

    // ═══ ٤) من يُقفل
    const entries = [{ departmentId: tech.id, percent: 50 }, ...others.map((d, i) => ({ departmentId: d.id, percent: i === 0 ? 30 : 0 }))];
    const byLead = await lockWeekProgress({ entries, session: L });
    chk("٤ · قائدُ القسم لا يُقفل التقدّم", !byLead.ok, why(byLead));
    const byMember = await lockWeekProgress({ entries, session: M });
    chk("٤ · ولا العضو", !byMember.ok, why(byMember));
    const noNote = await lockWeekProgress({ entries: [{ departmentId: tech.id, percent: 60 }], session: O });
    chk("٤ · ومخالفةُ المقترَح بلا سببٍ تُرفض", !noNote.ok && (noNote as { departmentId?: string }).departmentId === tech.id, why(noNote));
    const over = await lockWeekProgress({ entries: [{ departmentId: tech.id, percent: 101, note: "x" }], session: O });
    chk("٤ · والنسبةُ فوق ١٠٠ تُرفض", !over.ok, why(over));
    const frac = await lockWeekProgress({ entries: [{ departmentId: tech.id, percent: 12.5, note: "x" }], session: O });
    chk("٤ · والكسرُ يُرفض", !frac.ok, why(frac));
    const unknown = await lockWeekProgress({ entries: [{ departmentId: "nope", percent: 10 }], session: O });
    chk("٤ · والقسمُ المجهول يُرفض", !unknown.ok, why(unknown));
    const byOps = await lockWeekProgress({ entries, session: O });
    chk("٤ · ومسؤولُ المتابعة والتشغيل يُقفل تقدّمَ الأسبوع", byOps.ok, why(byOps));
    const p1 = await generalPlanProgress();
    const expected = Math.round(entries.reduce((s, e) => s + e.percent, 0) / entries.length);
    chk("٥ · والنسبةُ العامة متوسّطُ الأقسام بالتساوي", p1.overall === expected, `${p1.overall} / ${expected}`);
    chk("٥ · ولا تبلغ ١٠٠ ما لم يبلغها كلُّ قسم", p1.overall < 100);
    chk("٥ · ويُكتب من أقفل ومتى", p1.lastLockedBy === ops.fullName && !!p1.lastLockedAt);

    // ═══ ٦) التعديلُ بسببه، والاحتياط، وسجلُّ الأسابيع
    const withNote = await lockWeekProgress({ entries: [{ departmentId: tech.id, percent: 60, note: "أُنجز الربطُ ولم تُسجَّل مهمّتُه بعد" }], session: E });
    chk("٦ · والرئيسُ التنفيذيُّ يُقفل احتياطاً — والمخالفةُ بسببها تُقبل", withNote.ok, why(withNote));
    const row = await prisma.departmentProgressLock.findUniqueOrThrow({ where: { periodId_departmentId: { periodId: current.id, departmentId: tech.id } } });
    chk("٦ · وإعادةُ القفل في الأسبوع نفسه تُحدّث صفَّه لا تُكرّره", row.percent === 60 && row.suggestedPercent === 50 && !!row.note);
    const byFounder = await lockWeekProgress({ entries: [{ departmentId: tech.id, percent: 60, note: "تأكيد" }], session: F });
    chk("٦ · والمؤسسُ أيضاً", byFounder.ok, why(byFounder));
    // أسبوعٌ مضى بقفلٍ أدنى ⇒ يظهر الفرقُ للجميع
    const past = await ensurePeriod(new Date(periodStartFor().getTime() - 7 * 86400e3));
    await prisma.departmentProgressLock.create({ data: { periodId: past.id, departmentId: tech.id, suggestedPercent: 20, percent: 20, lockedByName: "قبل أسبوع", lockedAt: new Date(Date.now() - 7 * 86400e3) } });
    const p2 = await generalPlanProgress();
    const techRow = p2.departments.find((d) => d.id === tech.id);
    chk("٦ · والفرقُ عن الأسبوع الماضي يُحسب (+٤٠)", techRow?.change === 40, String(techRow?.change));
    let dbGuard = false;
    try {
      await prisma.departmentProgressLock.create({ data: { periodId: past.id, departmentId: others[0]?.id ?? tech.id, percent: 150, lockedByName: "x" } });
    } catch {
      dbGuard = true;
    }
    chk("٦ · والقاعدةُ نفسُها ترفض نسبةً خارج ٠–١٠٠", dbGuard);

    // ═══ ٧) اجتماعُ السبت يختاره مسؤولُ المتابعة
    const s1 = await saveMeetingSettings({ ...settingsBefore, weekday: 6, hour: 20, minute: 30, session: O } as never);
    chk("٧ · مسؤولُ المتابعة يختار موعدَ اجتماع السبت", s1.ok, why(s1));
    const s2 = await saveMeetingSettings({ ...settingsBefore, weekday: 6, hour: 19, minute: 0, session: L } as never);
    chk("٧ · ولا قائدُ القسم", !s2.ok, why(s2));

    // ═══ ٨) الأسبوعُ المنقضي يُغلَق ويُرحَّل ما بقي إلى الجاري — وإن لم يُفتَح يوماً
    const stale = await ensurePeriod(new Date(periodStartFor().getTime() - 14 * 86400e3));
    await prisma.executionPeriod.update({ where: { id: stale.id }, data: { state: "draft" } });
    const stalePlan = await ensureWeekPlan(stale.id, tech.id);
    const old = await prisma.planTask.create({
      data: { planId: stalePlan.id, periodId: stale.id, departmentId: tech.id, title: `${MARK} مهمّةٌ في أسبوعٍ لم يُفتَح`, acceptanceCriteria: "م", ownerMemberId: m1.id, dueAt: new Date(Date.now() - 10 * 86400e3), originalDueAt: new Date(Date.now() - 10 * 86400e3), createdByName: "فحص" } as never,
    });
    made.tasks.push(old.id);
    await sweepCarryover({});
    const afterStale = await prisma.executionPeriod.findUniqueOrThrow({ where: { id: stale.id }, select: { state: true } });
    const moved = await prisma.planTask.findUniqueOrThrow({ where: { id: old.id }, select: { periodId: true, carryoverCount: true } });
    chk("٨ · الأسبوعُ المنقضي يُغلَق وإن لم يُفتَح", afterStale.state === "closed", afterStale.state);
    chk("٨ · ومهمّتُه المفتوحة تُرحَّل إلى الأسبوع الجاري مرّةً واحدة", moved.periodId === current.id && moved.carryoverCount === 1, `${moved.periodId === current.id} / ${moved.carryoverCount}`);
  } finally {
    await prisma.taskCarryover.deleteMany({ where: { taskId: { in: made.tasks } } }).catch(() => {});
    await prisma.planTask.deleteMany({ where: { id: { in: made.tasks } } });
    await prisma.departmentObjective.deleteMany({ where: { id: { in: made.objectives } } });
    await prisma.workChange.deleteMany({ where: { goalId: { in: made.goals } } }).catch(() => {});
    await prisma.strategicGoal.deleteMany({ where: { id: { in: made.goals } } }).catch(() => {});
    await prisma.departmentProgressLock.deleteMany({});
    if (prevLocks.length) await prisma.departmentProgressLock.createMany({ data: prevLocks });
    await prisma.strategicGoal.updateMany({ where: { id: { in: prevGoals.filter((g) => g.status === "approved").map((g) => g.id) } }, data: { status: "approved" } });
    await prisma.strategicGoal.updateMany({ where: { id: { in: prevGoals.filter((g) => g.status === "active").map((g) => g.id) } }, data: { status: "active" } });
    await prisma.member.deleteMany({ where: { id: { in: made.members } } }).catch(() => {});
    await prisma.invite.deleteMany({ where: { id: { in: made.invites } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => {});
    await prisma.user.updateMany({ where: { id: { in: prevSeats.map((u) => u.id) } }, data: { isActive: true } });
    // إعداداتُ الاجتماع كما كانت بصفّها كاملاً (ومنه المنظِّم) — وإلا بقي المنظِّمُ حسابَ الفحص المحذوف
    if (configRow) {
      const { weekday, hour, minute, durationMinutes, timezone, organizerId, organizerName, locationOrUrl, agendaTemplate, updatedByName } = configRow;
      await prisma.meetingConfig
        .update({ where: { id: "main" }, data: { weekday, hour, minute, durationMinutes, timezone, organizerId, organizerName, locationOrUrl, agendaTemplate, updatedByName } })
        .catch(() => {});
    } else {
      await prisma.meetingConfig.delete({ where: { id: "main" } }).catch(() => {});
    }
    await prisma.executionPeriod.update({ where: { id: current.id }, data: { state: periodWas } }).catch(() => {});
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
