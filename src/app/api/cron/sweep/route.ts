import { NextResponse } from "next/server";
import { sweepExpiredCandidateAccounts, sweepOverdueRequests } from "@/lib/workflow";
import { sweepTicketEscalation } from "@/lib/tickets";
import { purgeExpiredLoginCodes } from "@/lib/loginCodes";
import { sweepThreeMonthAppreciation } from "@/lib/appreciation";
import { sweepEffectiveTerminations } from "@/lib/termination";
import { purgeArchivedTickets, purgeOldEmailLogs } from "@/lib/retention";
import { currentAndNextPeriod } from "@/lib/execution";
import { sweepCarryover } from "@/lib/carryover";
import { ensureMeeting } from "@/lib/reviewMeeting";
import { cronAuthorization } from "@/lib/cronAuth";
import { sweepMarketing } from "@/lib/marketing/sweep";

export const dynamic = "force-dynamic";

/** كنس مجدول يومي (Vercel Cron) — شبكة أمان تُنظّف ما فات حتى لو لم يفتح
 *  أحد اللوحة ذلك اليوم.
 *
 *  الجدولة يومية لا بالساعة لأن خطة Vercel المجانية (Hobby) لا تسمح بأكثر
 *  من تشغيل واحد يومياً. وهذا لا يُضعف الحوكمة: منع الدخول يتم بفحص لحظي
 *  عند كل محاولة تسجيل دخول، ويُكنس أيضاً عند فتح أي لوحة إدارية. مهمة
 *  هذا المسار مطابقة القوائم والسجل للواقع، لا الحماية.
 *
 *  Vercel يرسل CRON_SECRET في ترويسة Authorization؛ بدون المفتاح يُرفض
 *  الطلب حتى لا يستنزف أحد المسار من الخارج. **وإن غاب المفتاح من البيئة
 *  رُفض كلُّ طلب** — فالإعدادُ الناقص يُوقف الكنس لا يفتحه — ويُسجَّل
 *  ذلك بلا قيمةٍ ولا ترويسة. والسائلُ لا يُخبَر أيّهما وقع. */
export async function GET(request: Request) {
  const auth = cronAuthorization(request.headers.get("authorization"));
  if (auth !== "ok") {
    if (auth === "unconfigured") console.error("[cron/sweep] refused: CRON_SECRET is not configured");
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // **ولا تذكيرَ هنا.** كان الكنسُ يُذكّر المرشّحَ قبل سقوط مهلته ويُذكّر كلَّ إداريٍّ لم يفعّل التحقق
  // الثنائي كل أسبوعين — وأوقفت الإدارةُ الرسالتين (`EMAIL_POLICY`، a588b11). فبقي الكنسُ يناديهما كل يوم
  // ويُكتب عن كلّ نداءٍ سطرُ «لم تُرسل» في الإكسل: تذكيرٌ موقوفٌ يعود بلا رسالة. فحُذفت المهمّتان من
  // أصلهما — والتحقق الثنائي نفسه باقٍ كما هو (`/admin/security`) — والفحصُ
  // `check-discontinued-features` يمنع عودتهما. انظر docs/audit/TLAQI_DISCONTINUED_FEATURES.md
  const expiredAccounts = await sweepExpiredCandidateAccounts();
  await sweepOverdueRequests();
  await sweepTicketEscalation();
  // رموز الدخول قصيرة العمر وكثيرة، فلا تُترك تتراكم في الجدول
  const purgedCodes = await purgeExpiredLoginCodes();
  // التكريم لا ينتظر أن يفتح أحدٌ اللوحة يوم الذكرى
  const appreciated = await sweepThreeMonthAppreciation();
  // من وُوفق على إنهائه وحلّ تاريخُه: الخروج يقع هنا لا عند الموافقة
  const terminated = await sweepEffectiveTerminations();
  // شبكةُ أمان القيادة: لجنةٌ عاملةٌ أو معلّقةٌ قائدُها غيرُ نشط ولا قائمَ بالخلافة ⇐ خلافةٌ آلية
  const { reconcileCommitteeLeadership } = await import("@/lib/org/committeeLeadership");
  const committeeSuccessions = await reconcileCommitteeLeadership();
  // الأرشفة: ما زال عن الشاشة ليلة السبت يُمحى من القاعدة هنا — وقد
  // كُتب في الإكسل قبل ذلك، فالمحو تنظيفٌ لا فقد. والاختفاء وقع في
  // موعده بشرط القراءة، وهذا يُفرّغ الجدول بعده على مهل.
  const archivedTickets = await purgeArchivedTickets();
  const purgedEmailLogs = await purgeOldEmailLogs();

  // ── نظامُ التنفيذ: تُنشأ الفترتان وتُرحَّل بقايا الأسبوع المنصرم.
  //
  // لا إذنَ فتحٍ للأسبوع بعد الآن (قرار المؤسس، ديسمبر ٢٠٢٦): خطةُ القسم بيد قائده. فالجاري يُفتَح عند بدايته
  // (`currentAndNextPeriod`)، وكلُّ أسبوعٍ منقضٍ لم يُغلَق يُغلَق ويُرحَّل ما بقي فيه إلى الجاري (`sweepCarryover`).
  // النداءُ يفتح الأسبوعَ الجاري عند بدايته وينشئ القادم
  const { next } = await currentAndNextPeriod();
  const carry = await sweepCarryover({});
  // واجتماعُ السبت القادم يُنشَأ مع فترته ولا يتكرّر — التفرّدُ يَمنعه. ولا يُعاد إنشاءُ اجتماعٍ مضى موعدُه (حُذفت
  // الاجتماعاتُ الماضية بقرار المؤسس، ديسمبر ٢٠٢٦ — فلا يعود منها صفٌّ فارغٌ «متأخّر»)
  await ensureMeeting(next.id);

  // ── وكيلُ التسويق: فتحُ التخطيط في موعده، والردودُ والأرشفةُ المعلّقة — معزولٌ بكامله
  const marketing = await sweepMarketing();

  // ── قيادةُ الإدارة العليا: احتياطاً لأي مسارٍ لم يُطابِقها لحظتَه — يسجّل الانتقالَ إن وقع
  const { reconcileSeniorLeadership } = await import("@/lib/governance/leadership");
  const seniorLeadership = await reconcileSeniorLeadership("الكنس الدوري").catch((err) => {
    console.error("[cron/sweep] seniorLeadership", err instanceof Error ? err.name : typeof err);
    return null;
  });
  // ── تبويباتُ الحوكمة في السجل الحي: لقطةٌ كاملة من القاعدة (لا ترمي — نتيجتُها في سجل المزامنة)
  const { syncGovernanceSheets } = await import("@/lib/governance/sheets");
  const governanceSheets = await syncGovernanceSheets("الكنس الدوري").catch(() => ({ ok: false }));

  return NextResponse.json({
    marketing,
    governanceSheetsOk: governanceSheets.ok,
    seniorLeaderBasis: seniorLeadership?.basis ?? null,
    ok: true,
    committeeSuccessions,
    carried: carry?.carried ?? 0,
    carrySkipped: carry?.skipped ?? 0,
    carryEscalated: carry?.escalated ?? 0,
    expiredAccounts,
    purgedCodes,
    appreciated,
    terminated,
    archivedTickets,
    purgedEmailLogs,
  });
}
