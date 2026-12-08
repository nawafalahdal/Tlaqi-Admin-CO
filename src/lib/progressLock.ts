import { prisma } from "@/lib/prisma";
import type { Session } from "next-auth";
import { canRunWeeklyMeeting, currentAndNextPeriod } from "@/lib/execution";
import { breakdownOf } from "@/lib/progress";
import { OPEN_DEPARTMENT_WHERE } from "@/lib/committees";

/** **تقدُّمُ خطة تلاقي العامة — يُقفَل كلَّ سبت** (قرار المؤسس، ديسمبر ٢٠٢٦).
 *
 *  الرئيسُ التنفيذيُّ يعتمد الخطةَ العامة وتوجّهَها، وكلُّ قائدٍ يبني عليها خطةَ قسمه ويُقفل مهامَّها. وفي اجتماع السبت
 *  مع الإدارة والأقسام يفتح **مسؤولُ المتابعة والتشغيل** خططَ الأقسام ويُسجّل أين وصل كلُّ قسم، ثم يُقفل الأسبوع:
 *
 *  - **المقترَح** يحسبه النظامُ لكل قسم مما أقفله قائدُه من مهامّ الخطة العامة (بأوزانها — `breakdownOf`).
 *  - **المُقفَل** هو الرسميُّ الذي يراه الجميع: المقترَحُ كما هو، أو مُعدَّلاً بسببٍ مكتوب.
 *  - **النسبةُ العامة** متوسّطُ الأقسام العاملة بالتساوي — فلا تبلغ ١٠٠٪ حتى يبلغها كلُّ قسم، وقسمٌ لم يُقفَل له تقدّمٌ
 *    بعد يُحسب صفراً ويُكتب ذلك صراحةً.
 *  ومعه المؤسسُ والرئيسُ التنفيذيُّ احتياطاً إن غاب أو شغر مقعدُه (`canRunWeeklyMeeting`). */

/** الأقسامُ العاملة في الخطة العامة: الأصيلةُ المفتوحة — لا اللجانُ (تتبع أقسامها) ولا الإدارةُ العليا (لا خطةَ قسمٍ لها) */
export async function workingDepartments() {
  return prisma.department.findMany({
    where: { ...OPEN_DEPARTMENT_WHERE, parentId: null, leadershipOnly: false },
    select: { id: true, name: true, colorHex: true, slug: true },
    orderBy: { name: "asc" },
  });
}

/** أهدافُ الخطة العامة السارية — ما اعتمده الرئيسُ التنفيذي */
async function activeGoalIds(): Promise<string[]> {
  const goals = await prisma.strategicGoal.findMany({ where: { status: { in: ["approved", "active"] } }, select: { id: true } });
  return goals.map((g) => g.id);
}

export type DepartmentSuggestion = {
  departmentId: string;
  /** `null`: لا مهامَّ للقسم مربوطةً بالخطة العامة بعد — فيُسجَّل التقدّمُ يدوياً */
  percent: number | null;
  verifiedTasks: number;
  eligibleTasks: number;
};

/** **المقترَح لكل قسم:** ما أقفله قائدُه من مهامّ قسمه المربوطة بالخطة العامة (مباشرةً، أو بهدف القسم، أو بمحطّة) — تراكمياً
 *  منذ بدأت الخطة، بأوزان المهامّ، والمُسقَطُ خارج الحساب */
export async function suggestedProgress(departmentIds?: string[]): Promise<Map<string, DepartmentSuggestion>> {
  const depts = departmentIds ?? (await workingDepartments()).map((d) => d.id);
  const goals = await activeGoalIds();
  const out = new Map<string, DepartmentSuggestion>();
  if (goals.length === 0) {
    for (const id of depts) out.set(id, { departmentId: id, percent: null, verifiedTasks: 0, eligibleTasks: 0 });
    return out;
  }
  const tasks = await prisma.planTask.findMany({
    where: {
      departmentId: { in: depts },
      OR: [{ goalId: { in: goals } }, { objective: { goalId: { in: goals } } }, { milestone: { goalId: { in: goals } } }],
    },
    select: { departmentId: true, weight: true, execState: true, dueAt: true, carryoverCount: true },
  });
  for (const id of depts) {
    const b = breakdownOf(tasks.filter((t) => t.departmentId === id));
    out.set(id, { departmentId: id, percent: b.verifiedPercent, verifiedTasks: b.verifiedTasks, eligibleTasks: b.eligibleTasks });
  }
  return out;
}

export type LockEntry = { departmentId: string; percent: number; note?: string | null };
export type LockResult = { ok: true; message: string; locked: number } | { ok: false; reason: string; departmentId?: string };

/** **قفلُ تقدّم الأسبوع** في اجتماع السبت — صفٌّ لكل قسمٍ في الأسبوع الجاري (الأسبوعُ الذي يُراجَع ويُختَم بالاجتماع).
 *  يُعاد القفلُ في الأسبوع نفسه فيُحدَّث صفُّه (تصحيحٌ قبل أن يبدأ الأسبوعُ التالي)، ولا يُمسّ ما أُقفل في أسابيع مضت. */
export async function lockWeekProgress(opts: { entries: LockEntry[]; session: Session }): Promise<LockResult> {
  if (!canRunWeeklyMeeting(opts.session.user.role)) {
    return { ok: false, reason: "قفلُ التقدّم لمسؤول المتابعة والتشغيل في اجتماع السبت — ومعه المؤسس والرئيس التنفيذي" };
  }
  if (opts.entries.length === 0) return { ok: false, reason: "لا أقسامَ في القفل" };
  const depts = await workingDepartments();
  const known = new Map(depts.map((d) => [d.id, d]));
  const suggestions = await suggestedProgress(depts.map((d) => d.id));

  const rows: { departmentId: string; percent: number; suggested: number | null; note: string | null }[] = [];
  for (const e of opts.entries) {
    const dept = known.get(e.departmentId);
    if (!dept) return { ok: false, reason: "قسمٌ غير معروف أو ليس في الخطة العامة", departmentId: e.departmentId };
    if (!Number.isInteger(e.percent) || e.percent < 0 || e.percent > 100) {
      return { ok: false, reason: `نسبةُ «${dept.name}» عددٌ صحيحٌ من ٠ إلى ١٠٠`, departmentId: dept.id };
    }
    const suggested = suggestions.get(dept.id)?.percent ?? null;
    const note = e.note?.trim() || null;
    // المقترَحُ من المهامّ المُقفلة؛ ومخالفتُه قرارٌ يُكتب سببُه — فيعرف الجميعُ لماذا اختلف الرقمُ عن العمل المسجَّل
    if (suggested !== null && e.percent !== suggested && !note) {
      return { ok: false, reason: `«${dept.name}»: المقترَحُ ${suggested}٪ — واكتب سببَ اعتماد ${e.percent}٪`, departmentId: dept.id };
    }
    rows.push({ departmentId: dept.id, percent: e.percent, suggested, note });
  }

  const { current } = await currentAndNextPeriod();
  const by = { id: opts.session.user.id, name: opts.session.user.name ?? "—" };
  const at = new Date();
  await prisma.$transaction(
    rows.map((r) =>
      prisma.departmentProgressLock.upsert({
        where: { periodId_departmentId: { periodId: current.id, departmentId: r.departmentId } },
        create: { periodId: current.id, departmentId: r.departmentId, suggestedPercent: r.suggested, percent: r.percent, note: r.note, lockedById: by.id, lockedByName: by.name, lockedAt: at },
        update: { suggestedPercent: r.suggested, percent: r.percent, note: r.note, lockedById: by.id, lockedByName: by.name, lockedAt: at },
      })
    )
  );
  return { ok: true, locked: rows.length, message: `أُقفل تقدّمُ ${rows.length} ${rows.length === 1 ? "قسم" : "أقسام"} لهذا الأسبوع — ويراه الجميع الآن` };
}

export type DepartmentProgressRow = {
  id: string;
  name: string;
  colorHex: string;
  /** آخرُ نسبةٍ مُقفلة — `null`: لم يُقفَل للقسم تقدّمٌ بعد (يُحسب صفراً في العامة) */
  percent: number | null;
  /** الفرقُ عن القفل الذي قبله — `null` إن لم يكن قبله قفل */
  change: number | null;
  note: string | null;
  lockedAt: Date | null;
};

export type GeneralPlanProgress = {
  /** متوسّطُ الأقسام العاملة بالتساوي (٠–١٠٠) */
  overall: number;
  departments: DepartmentProgressRow[];
  /** آخرُ قفلٍ في أي قسم — ومن أقفله */
  lastLockedAt: Date | null;
  lastLockedBy: string | null;
};

/** **ما يراه الجميع:** آخرُ ما أُقفل لكل قسم، والنسبةُ العامة متوسّطُها */
export async function generalPlanProgress(): Promise<GeneralPlanProgress> {
  const depts = await workingDepartments();
  const locks = depts.length
    ? await prisma.departmentProgressLock.findMany({
        where: { departmentId: { in: depts.map((d) => d.id) } },
        orderBy: { lockedAt: "desc" },
        select: { departmentId: true, percent: true, note: true, lockedAt: true, lockedByName: true },
        take: depts.length * 12,
      })
    : [];
  const rows: DepartmentProgressRow[] = depts.map((d) => {
    const mine = locks.filter((l) => l.departmentId === d.id);
    const [last, before] = mine;
    return {
      id: d.id,
      name: d.name,
      colorHex: d.colorHex,
      percent: last?.percent ?? null,
      change: last && before ? last.percent - before.percent : null,
      note: last?.note ?? null,
      lockedAt: last?.lockedAt ?? null,
    };
  });
  const overall = rows.length ? Math.round(rows.reduce((s, r) => s + (r.percent ?? 0), 0) / rows.length) : 0;
  const latest = locks[0] ?? null;
  return { overall, departments: rows, lastLockedAt: latest?.lockedAt ?? null, lastLockedBy: latest?.lockedByName ?? null };
}
