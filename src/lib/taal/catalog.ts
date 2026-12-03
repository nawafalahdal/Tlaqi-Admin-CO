import type { NavViewer } from "@/lib/navigation";
import type { PeopleView } from "@/lib/peopleViews";

/** **دليلُ خدمات «تال» — ما يعرفه المساعدُ عن المنصة، ولا شيء غيره.**
 *
 *  كلُّ بندٍ: صفحةٌ حقيقية (يطابقها فحصٌ آلي بمسارات التطبيق — `scripts/e2e-taal.ts`)، وشرطُ وصولٍ
 *  مأخوذٌ من **المصدر نفسه** الذي تبني منه القائمةُ الجانبية بنودَها (`navFor`) وصفحةُ «الأعضاء»
 *  تبويباتِها (`peopleViewsFor`) — فلا يَدلّ «تال» أحداً على صفحةٍ لا تظهر له، ولا يُخفي عنه ما يظهر.
 *
 *  والنموذجُ لا يكتب روابط: يختار **معرّفاتِ** بنودٍ من القائمة المسموحة لصاحب السؤال، والخادمُ
 *  يحوّلها إلى روابط ويُسقط كلَّ معرّفٍ ليس فيها. وما لا يملكه السائلُ يُذكر اسمُه ومن يتولّاه، بلا رابط. */

export type Bi = { ar: string; en: string };

export type TaalViewer = {
  nav: NavViewer;
  /** معرّفاتُ بنود القائمة الجانبية الظاهرة له — من `navFor` نفسه */
  navIds: ReadonlySet<string>;
  /** تبويباتُ «الأعضاء» الظاهرة له — من `peopleViewsFor` نفسه */
  people: ReadonlySet<PeopleView>;
  home: string;
  newTicket: string;
  canTriage: boolean;
  /** يقترح لجنةً في قسمٍ واحدٍ على الأقل (`departmentsForCreation`) */
  canCreateCommittee: boolean;
};

export type TaalService = {
  id: string;
  href: (v: TaalViewer) => string;
  can: (v: TaalViewer) => boolean;
  title: Bi;
  about: Bi;
  /** كلماتٌ يبحث بها الناس (عربيةً وإنجليزية) — للبحث حين يتعطّل الذكاءُ الاصطناعي */
  keywords: string[];
  /** من يتولّاها — يُقال لمن لا يملكها، بلا رابط */
  owner: Bi;
};

const role = (v: TaalViewer) => v.nav.role;
const isMember = (v: TaalViewer) => role(v) === "member";
const top = (v: TaalViewer) => role(v) === "super_admin" || role(v) === "executive";
const nav = (id: string) => (v: TaalViewer) => v.navIds.has(id);
const people = (view: PeopleView) => (v: TaalViewer) => v.people.has(view);
const always = () => true;
const at = (href: string) => () => href;

const EVERYONE: Bi = { ar: "متاحةٌ لكل الحسابات", en: "Available to every account" };
const TOP: Bi = { ar: "المؤسس والرئيس التنفيذي", en: "The founder and the CEO" };
const LEADERS: Bi = { ar: "حسابات القيادة (المؤسس، الرئيس التنفيذي، مسؤول التشغيل، قادة الأقسام)", en: "Leadership accounts (founder, CEO, operations officer, department leads)" };

export const TAAL_SERVICES: TaalService[] = [
  {
    id: "home",
    href: (v) => v.home,
    can: always,
    title: { ar: "نظرة عامة", en: "Overview" },
    about: {
      ar: "صفحتك الرئيسية: ما ينتظر إجراءك، ومهامك، واجتماعاتك القادمة، والإعلانات.",
      en: "Your home page: what needs your action, your tasks, upcoming meetings and announcements.",
    },
    keywords: ["الرئيسية", "نظرة", "لوحتي", "home", "dashboard", "overview"],
    owner: EVERYONE,
  },
  {
    id: "my-tasks",
    href: (v) => v.home,
    can: isMember,
    title: { ar: "مهامي", en: "My tasks" },
    about: {
      ar: "مهامك الأسبوعية بمعاييرها وأدلّتها تجدها في صفحتك الرئيسية تحت «مهامي».",
      en: "Your weekly tasks, with their criteria and evidence, are on your home page under “My tasks”.",
    },
    keywords: ["مهامي", "مهام", "مهمة", "انجاز", "تسليم", "tasks", "task", "submit"],
    owner: { ar: "كل عضوٍ لمهامه", en: "Each member for their own tasks" },
  },
  {
    id: "raise-ticket",
    href: (v) => v.newTicket,
    can: always,
    title: { ar: "رفع تذكرة", en: "Raise a ticket" },
    about: {
      ar: "طلبٌ لقسمٍ أو لشخص: اختر الجهة واكتب الموضوع والتفاصيل. للتذكرة مهلة، وتُصعَّد تلقائياً إن تأخّر الرد.",
      en: "A request to a department or a person: choose the recipient, write the subject and details. Tickets have a deadline and escalate automatically if late.",
    },
    keywords: ["تذكرة", "طلب", "رفع", "شكوى", "ticket", "request", "raise"],
    owner: EVERYONE,
  },
  {
    id: "tickets",
    href: at("/admin/tickets"),
    can: nav("tickets"),
    title: { ar: "التذاكر", en: "Tickets" },
    about: {
      ar: "التذاكر الواردة إليك أو إلى قسمك: متابعتها والرد عليها وإغلاقها.",
      en: "Tickets addressed to you or your department: follow up, respond and resolve.",
    },
    keywords: ["التذاكر", "تذاكر", "الطلبات", "tickets", "inbox"],
    owner: LEADERS,
  },
  {
    id: "approvals",
    href: at("/admin/tickets?view=approvals"),
    can: nav("tickets"),
    title: { ar: "بانتظار اعتمادي", en: "Awaiting my approval" },
    about: {
      ar: "في «التذاكر» تبويب «بانتظار اعتمادي»: الطلبات التي تنتظر قرارك بالاعتماد أو الإعادة.",
      en: "In “Tickets”, the “Awaiting my approval” tab lists requests waiting for your decision.",
    },
    keywords: ["اعتماد", "اعتمادي", "موافقة", "الاعتمادات", "approve", "approval", "approvals"],
    owner: LEADERS,
  },
  {
    id: "members-register",
    href: at("/admin/people?view=register"),
    can: people("register"),
    title: { ar: "سجل الأعضاء", en: "Members register" },
    about: {
      ar: "«الأعضاء» ← «السجل»: كل الأعضاء والقادة وحالاتهم وأرقامهم الوظيفية، ومنه تفتح صفحة أي عضو.",
      en: "“Members” → “Register”: every member and leader with status and employee ID; open anyone’s page from here.",
    },
    keywords: ["الأعضاء", "سجل", "عضو", "موظف", "members", "register", "people"],
    owner: TOP,
  },
  {
    id: "member-page",
    href: at("/admin/people"),
    can: nav("members"),
    title: { ar: "صفحة العضو وإجراءاته", en: "Member page and actions" },
    about: {
      ar: "من «الأعضاء» افتح اسم العضو: تظهر بياناته و«إجراءات العضو» التي تملكها وحدها (اعتماد المرشّح أو رفضه، التنبيه، إصدار الشهادة).",
      en: "From “Members”, open a member’s name: their details and only the “Member actions” you hold (approve or reject a candidate, warn, issue a certificate).",
    },
    keywords: ["عضو", "بيانات عضو", "تنبيه", "انذار", "شهادة", "رفض", "member", "warning", "certificate"],
    owner: LEADERS,
  },
  {
    id: "invites",
    href: at("/admin/people?view=invites"),
    can: people("invites"),
    title: { ar: "الدعوات", en: "Invitations" },
    about: {
      ar: "«الأعضاء» ← «الدعوات»: أنشئ دعوةً لشخصٍ جديد بالاسم والبريد والقسم، وتابع حالتها وأعد إرسالها.",
      en: "“Members” → “Invitations”: invite a new person by name, email and department; track and resend.",
    },
    keywords: ["دعوة", "الدعوات", "اضافة عضو", "عضو جديد", "invite", "invitation", "add member"],
    owner: TOP,
  },
  {
    id: "joins",
    href: at("/admin/people?view=joins"),
    can: people("joins"),
    title: { ar: "الانضمام والاعتماد", en: "Joining and approval" },
    about: {
      ar: "«الأعضاء» ← «الانضمام والاعتماد»: المرشّحون ونتائج اختباراتهم، وقرار الاعتماد أو الرفض لمن يملكه.",
      en: "“Members” → “Joining and approval”: candidates and their test results, and the approve/reject decision for whoever holds it.",
    },
    keywords: ["انضمام", "مرشح", "اعتماد عضو", "قبول", "اختبار", "candidate", "join", "approve member"],
    owner: { ar: "قائد القسم لمرشّحي قسمه، أو المعتمِد المكلَّف", en: "The department lead for their candidates, or the designated approver" },
  },
  {
    id: "membership-decide",
    href: at("/senior/approvals"),
    can: nav("membershipDecide"),
    title: { ar: "اعتماد العضوية", en: "Membership decisions" },
    about: {
      ar: "قرارات العضوية المكلَّف بها في الإدارة العليا (للأقسام التي بلا قائد).",
      en: "Membership decisions delegated to you in senior administration (for departments without a lead).",
    },
    keywords: ["اعتماد العضوية", "قرار", "عضوية", "membership", "decide"],
    owner: { ar: "من كُلِّف بصلاحية اعتماد العضوية", en: "Whoever holds the membership-decision delegation" },
  },
  {
    id: "assessments",
    href: at("/admin/people?view=assessments"),
    can: people("assessments"),
    title: { ar: "اختبارات الأعضاء", en: "Member assessments" },
    about: {
      ar: "«الأعضاء» ← «اختبارات الأعضاء»: تكليف عضوٍ قائم باختبار تقييم ومتابعة نتيجته.",
      en: "“Members” → “Member assessments”: assign an existing member an assessment and follow the result.",
    },
    keywords: ["اختبار", "تقييم", "اختبارات", "assessment", "evaluate"],
    owner: TOP,
  },
  {
    id: "terminations",
    href: at("/admin/people?view=terminations"),
    can: people("terminations"),
    title: { ar: "طلبات الإنهاء", en: "Termination requests" },
    about: {
      ar: "«الأعضاء» ← «طلبات الإنهاء»: مراجعة طلبات إنهاء العضوية والبتّ فيها.",
      en: "“Members” → “Termination requests”: review and decide membership-termination requests.",
    },
    keywords: ["انهاء", "استقالة", "انسحاب", "termination", "resign"],
    owner: { ar: "قائد القسم، والمؤسس والرئيس التنفيذي", en: "The department lead, the founder and the CEO" },
  },
  {
    id: "request-termination",
    href: () => "/member/profile#membership",
    can: isMember,
    title: { ar: "طلب إنهاء عضويتي", en: "Request to end my membership" },
    about: {
      ar: "في «بياناتي» قسم «عضويتي»: بطاقة طلب إنهاء العضوية — اكتب السبب، ويصل الطلب إلى قيادتك لتبتّ فيه.",
      en: "In “My profile”, the “My membership” section: the end-membership request — write the reason; it goes to your leadership for a decision.",
    },
    keywords: ["انهاء عضويتي", "استقالة", "انسحاب", "ترك", "leave", "resign", "quit"],
    owner: { ar: "كل عضوٍ لعضويته", en: "Each member for their own membership" },
  },
  {
    id: "welcome",
    href: at("/admin/people?view=welcome"),
    can: people("welcome"),
    title: { ar: "الترحيب والتكريم", en: "Welcome and recognition" },
    about: {
      ar: "«الأعضاء» ← «الترحيب والتكريم»: إعادة إرسال بريد الترحيب، وإصدار الشهادات.",
      en: "“Members” → “Welcome and recognition”: resend welcome emails and issue certificates.",
    },
    keywords: ["ترحيب", "شهادة", "تكريم", "welcome", "certificate", "award"],
    owner: { ar: "المكلَّفون بالترحيب والتكريم", en: "Those assigned to welcome and recognition" },
  },
  {
    id: "onboarding-survey",
    href: at("/admin/people?view=onboarding"),
    can: people("onboarding"),
    title: { ar: "استبيان الانضمام", en: "Onboarding survey" },
    about: {
      ar: "«الأعضاء» ← «استبيان الانضمام»: الردود وتصديرها إلى Excel.",
      en: "“Members” → “Onboarding survey”: responses and Excel export.",
    },
    keywords: ["استبيان", "excel", "اكسل", "survey", "export"],
    owner: TOP,
  },
  {
    id: "departments",
    href: at("/admin/departments"),
    can: nav("departments"),
    title: { ar: "الأقسام", en: "Departments" },
    about: {
      ar: "الأقسام وألوانها وقادتها، ولجان كل قسم.",
      en: "Departments, their colours and leads, and each department’s committees.",
    },
    keywords: ["الأقسام", "قسم", "اقسام", "departments", "department"],
    owner: { ar: "المؤسس والرئيس التنفيذي ومسؤول التشغيل", en: "The founder, the CEO and the operations officer" },
  },
  {
    id: "approve-committees",
    href: at("/admin/departments"),
    can: (v) => nav("departments")(v) && top(v),
    title: { ar: "اعتماد اللجان", en: "Approving committees" },
    about: {
      ar: "افتح «الأقسام» تجد «اقتراحات اللجان» المرسلة من قادة الأقسام: اعتمدها أو ردّها بسببٍ مكتوب. ولا يعتمد أحدٌ اقتراحه هو.",
      en: "Open “Departments” to find “Committee proposals” sent by department leads: approve them or return them with a written reason. Nobody approves their own proposal.",
    },
    keywords: ["اعتماد اللجان", "اعتماد لجنة", "لجنة", "اقتراحات اللجان", "approve committee", "committee approval"],
    owner: TOP,
  },
  {
    id: "my-department",
    href: (v) => `/admin/departments/${v.nav.departmentSlug}`,
    can: (v) => role(v) === "department_admin" && !!v.nav.departmentSlug,
    title: { ar: "لوحة قسمي", en: "My department" },
    about: {
      ar: "لوحة قسمك في تبويبات: «نظرة عامة» لما ينتظرك وملخص التذاكر، ثم «الأعضاء والمرشحون» و«الخطة والأهداف» و«التذاكر والطلبات» و«الإعلانات».",
      en: "Your department board, in tabs: “Overview” for what awaits you and a ticket summary, then “Members & candidates”, “Plan & objectives”, “Tickets & requests” and “Announcements”.",
    },
    keywords: ["قسمي", "لوحة القسم", "my department", "department board"],
    owner: { ar: "قائد القسم", en: "The department lead" },
  },
  {
    id: "dept-members",
    href: (v) => `/admin/departments/${v.nav.departmentSlug}?tab=members`,
    can: (v) => role(v) === "department_admin" && !!v.nav.departmentSlug,
    title: { ar: "أعضاء قسمي ومرشحوه", en: "My department’s members and candidates" },
    about: {
      ar: "لوحة قسمك ← «الأعضاء والمرشحون»: دعوة عضو جديد، والدعوات المفتوحة، واعتماد من اجتاز الاختبار، والأعضاء النشطون، ومن بدأ خروجه.",
      en: "Your department board → “Members & candidates”: invite a new member, open invitations, approve those who passed, active members, and those leaving.",
    },
    keywords: ["اعضاء قسمي", "دعوة عضو", "مرشح", "اعتماد مرشح", "خروج عضو", "my members", "invite member", "candidates"],
    owner: { ar: "قائد القسم", en: "The department lead" },
  },
  {
    id: "dept-plan",
    href: (v) => `/admin/departments/${v.nav.departmentSlug}?tab=plan`,
    can: (v) => role(v) === "department_admin" && !!v.nav.departmentSlug,
    title: { ar: "خطة قسمي وأهدافه", en: "My department’s plan and objectives" },
    about: {
      ar: "لوحة قسمك ← «الخطة والأهداف»: أهداف القسم، وخطة هذا الأسبوع والقادم ومهامها ومن يُكلَّف بها.",
      en: "Your department board → “Plan & objectives”: department objectives, and this and next week’s plan, its tasks and owners.",
    },
    keywords: ["خطة القسم", "خطة الاسبوع", "اهداف القسم", "مهام القسم", "department plan", "week plan", "objectives", "department tasks"],
    owner: { ar: "قائد القسم", en: "The department lead" },
  },
  {
    id: "committees",
    href: at("/committees"),
    can: always,
    title: { ar: "اللجان", en: "Committees" },
    about: {
      ar: "اللجان: لجانك ولجان الأقسام، وأعضاؤها ومهامها واجتماعاتها.",
      en: "Committees: yours and each department’s, with members, tasks and meetings.",
    },
    keywords: ["اللجان", "لجنة", "لجنتي", "فريق", "فرق", "committees", "committee", "team"],
    owner: EVERYONE,
  },
  {
    id: "create-committee",
    href: at("/committees/new"),
    can: (v) => v.canCreateCommittee,
    title: { ar: "اقتراح لجنة جديدة", en: "Propose a new committee" },
    about: {
      ar: "أنشئ لجنةً في قسمك (اسمها ولونها والغرض منها ومسمّى قائدها)، ثم أرسلها للاعتماد. لا يوجد في المنصة «فريق» مستقل: الفرق تُدار لجاناً.",
      en: "Create a committee in your department (name, colour, purpose and lead title), then send it for approval. There is no separate “team” object: teams are run as committees.",
    },
    keywords: ["انشاء لجنة", "لجنة جديدة", "اقتراح لجنة", "فريق جديد", "انشاء فريق", "create committee", "new committee", "create team"],
    owner: { ar: "قائد القسم أو نائبه المفوَّض (ولجان الإدارة العليا لقائدها)", en: "The department lead or an authorised deputy (senior-admin committees: its leader)" },
  },
  {
    id: "execution",
    href: at("/admin/execution"),
    can: nav("execution"),
    title: { ar: "التنفيذ والأهداف", en: "Execution and goals" },
    about: {
      ar: "خطط الأسابيع ومهام الأقسام ومتابعة إنجازها، والأهداف ومراجعتها.",
      en: "Weekly plans, department tasks and their progress, plus goals and their review.",
    },
    keywords: ["التنفيذ", "الاهداف", "هدف", "مهام القسم", "خطة اسبوعية", "execution", "goals", "weekly plan"],
    owner: LEADERS,
  },
  {
    id: "goals",
    href: at("/admin/execution/goals"),
    can: nav("execution"),
    title: { ar: "الأهداف", en: "Goals" },
    about: {
      ar: "الأهداف الاستراتيجية وأهداف الأقسام: اقتراحها ومتابعتها.",
      en: "Strategic and department goals: propose and track them.",
    },
    keywords: ["الاهداف", "هدف", "استراتيجي", "goals", "objective"],
    owner: LEADERS,
  },
  {
    id: "calendar",
    href: at("/calendar"),
    can: always,
    title: { ar: "التقويم والاجتماعات", en: "Calendar and meetings" },
    about: {
      ar: "الاجتماعات القادمة ومواعيد المنصة في تقويمٍ واحد.",
      en: "Upcoming meetings and platform dates in one calendar.",
    },
    keywords: ["التقويم", "اجتماع", "اجتماعات", "موعد", "calendar", "meeting", "meetings"],
    owner: EVERYONE,
  },
  {
    id: "reports",
    href: at("/admin/reports"),
    can: nav("reports"),
    title: { ar: "التقارير والملفات", en: "Reports and files" },
    about: {
      ar: "ملخّص الأقسام وقادتها (أو أعضاء قسمك)، والتذاكر التي أُغلقت في موعدها.",
      en: "A summary of departments and their leads (or your department’s members), and tickets closed on time.",
    },
    keywords: ["تقرير", "تقارير", "ملفات", "تصدير", "reports", "export"],
    owner: LEADERS,
  },
  {
    id: "plans",
    href: at("/plans"),
    can: always,
    title: { ar: "الخطط والوثائق", en: "Plans and documents" },
    about: {
      ar: "خطط المنظمة ووثائقها المعتمدة.",
      en: "The organisation’s approved plans and documents.",
    },
    keywords: ["الخطط", "خطة", "وثائق", "وثيقة", "plans", "documents"],
    owner: EVERYONE,
  },
  {
    id: "structure",
    href: at("/structure"),
    can: always,
    title: { ar: "الهيكل التنظيمي", en: "Organisation structure" },
    about: {
      ar: "الأقسام وقادتها ولجانها في شجرةٍ واحدة.",
      en: "Departments, their leads and committees in one tree.",
    },
    keywords: ["الهيكل", "هيكل", "تنظيمي", "structure", "org chart"],
    owner: EVERYONE,
  },
  {
    id: "structure-pdf",
    href: at("/structure"),
    can: (v) => role(v) === "super_admin",
    title: { ar: "تنزيل الهيكل PDF", en: "Download the structure as PDF" },
    about: {
      ar: "من صفحة «الهيكل التنظيمي» زر تنزيل الهيكل ملفَّ PDF.",
      en: "On the “Organisation structure” page, the download button saves it as a PDF.",
    },
    keywords: ["pdf", "تنزيل الهيكل", "طباعة الهيكل", "download structure"],
    owner: { ar: "المؤسس", en: "The founder" },
  },
  {
    id: "senior",
    href: at("/senior"),
    can: nav("senior"),
    title: { ar: "الإدارة العليا", en: "Senior administration" },
    about: {
      ar: "لوحة الإدارة العليا: مناصبها وتكليفاتها ودعواتها.",
      en: "The senior-administration board: positions, delegations and invitations.",
    },
    keywords: ["الادارة العليا", "منصب", "مناصب", "senior", "board"],
    owner: TOP,
  },
  {
    id: "governance-log",
    href: at("/senior/log"),
    can: nav("governanceLog"),
    title: { ar: "سجل الحوكمة", en: "Governance log" },
    about: {
      ar: "سجلٌّ لا يُعدَّل بكل قرارٍ حساس: من فعل ماذا ومتى، ومصفوفة الصلاحيات.",
      en: "A tamper-proof log of every sensitive decision (who, what, when), plus the permission matrix.",
    },
    keywords: ["سجل الحوكمة", "سجل", "تدقيق", "صلاحيات", "governance", "audit", "log"],
    owner: { ar: "من كُلِّف بالاطلاع على سجل الحوكمة", en: "Whoever is delegated to view the governance log" },
  },
  {
    id: "agreements",
    href: (v) => (v.nav.canAgreementsAdmin ? "/agreements/manage" : "/agreements"),
    can: always,
    title: { ar: "الاتفاقيات", en: "Agreements" },
    about: {
      ar: "اتفاقيات السرّية المطلوبة منك: قراءتها وتوقيعها إلكترونياً، ونسختك الموقّعة.",
      en: "The confidentiality agreements required of you: read, e-sign, and get your signed copy.",
    },
    keywords: ["اتفاقية", "اتفاقيات", "سرية", "توقيع", "nda", "agreement", "sign"],
    owner: EVERYONE,
  },
  {
    id: "notices",
    href: at("/notifications"),
    can: always,
    title: { ar: "سجل التنبيهات", en: "Notices log" },
    about: {
      ar: "الرسائل الرسمية التي أُرسلت إلى بريدك من المنصة وحالتها.",
      en: "Official messages the platform sent to your email, with their status.",
    },
    keywords: ["تنبيهات", "اشعارات", "رسائل", "بريد", "notifications", "notices", "email"],
    owner: EVERYONE,
  },
  {
    id: "signature",
    href: at("/admin/signature"),
    can: nav("signature"),
    title: { ar: "التوقيعات", en: "Signatures" },
    about: {
      ar: "توقيعك المعتمد الذي يظهر على الشهادات والوثائق.",
      en: "Your approved signature, shown on certificates and documents.",
    },
    keywords: ["توقيع", "التوقيعات", "signature"],
    owner: { ar: "القادة أصحاب التوقيع", en: "Leaders who sign" },
  },
  {
    id: "marketing",
    href: at("/marketing"),
    can: nav("marketing"),
    title: { ar: "وكيل التسويق", en: "Marketing agent" },
    about: {
      ar: "الحملات والمنشورات ومراحل اعتمادها ونشرها، و«تال للتسويق» داخل صفحاتها.",
      en: "Campaigns, posts, their approval and publishing stages, with “Taal for Marketing” inside its pages.",
    },
    keywords: ["تسويق", "حملة", "منشور", "marketing", "campaign", "post"],
    owner: { ar: "فريق التسويق", en: "The marketing team" },
  },
  {
    id: "digital-card",
    href: at("/card/digital"),
    can: () => true,
    title: { ar: "بطاقتي الرقمية (NFC)", en: "My digital card (NFC)" },
    about: {
      ar: "«بياناتي» ← «إعداد بطاقتي الرقمية»: فعّل صفحتك العامة واختر ما يظهر فيها (الصورة، المسمّى، القسم، البريد، LinkedIn)، ثم انسخ الرابط أو نزّل رمز QR أو اكتبه على وسم NFC. ويمكنك قبول رسائل الزوّار عبر واتساب دون أن يظهر رقمك.",
      en: "“My profile” → “Set up my digital card”: enable your public page and choose what it shows (photo, title, department, email, LinkedIn), then copy the link, download the QR code or write it to an NFC tag. You can accept visitors’ messages on WhatsApp without showing your number.",
    },
    keywords: ["بطاقة رقمية", "بطاقة ذكية", "nfc", "qr", "باركود", "بطاقة اعمال", "واتساب", "digital card", "business card", "nfc card"],
    owner: { ar: "كل عضو معتمد وكل قائد لبطاقته", en: "Every approved member and leader, for their own card" },
  },
  {
    id: "profile",
    href: (v) => (isMember(v) ? "/member/profile" : "/admin/profile"),
    can: always,
    title: { ar: "بياناتي", en: "My profile" },
    about: {
      ar: "«بياناتي» من قائمة حسابك أسفل القائمة الجانبية: بياناتك وتعديلها، وصورتك، وبطاقة العضوية (حفظها وطباعتها بالوجهين)، وأمان الحساب.",
      en: "“My profile” from your account menu at the bottom of the sidebar: your details and editing them, your photo, the membership card (save or print both sides) and account security.",
    },
    keywords: ["بياناتي", "معلوماتي", "ملفي", "صورتي", "بطاقتي", "بطاقة", "profile", "my info", "card", "photo"],
    owner: EVERYONE,
  },
  {
    id: "security",
    href: at("/admin/security"),
    can: (v) => !isMember(v),
    title: { ar: "الأمان", en: "Security" },
    about: {
      ar: "إعدادات أمان حسابك.",
      en: "Your account’s security settings.",
    },
    keywords: ["امان", "حماية", "security"],
    owner: LEADERS,
  },
  {
    id: "change-password",
    href: at("/change-password"),
    can: always,
    title: { ar: "تغيير كلمة المرور", en: "Change password" },
    about: {
      ar: "غيّر كلمة مرورك بإدخال الحالية ثم الجديدة.",
      en: "Change your password by entering the current one and then the new one.",
    },
    keywords: ["كلمة المرور", "كلمة السر", "باسورد", "password"],
    owner: EVERYONE,
  },
  {
    id: "improvements-inbox",
    href: at("/admin/improvements"),
    can: (v) => v.canTriage,
    title: { ar: "مركز التحسين", en: "Improvement centre" },
    about: {
      ar: "بلاغات «تال» ومقترحاته: فرزها وتحديث حالتها حتى يؤكّد صاحبها الإصلاح.",
      en: "Taal’s reports and suggestions: triage them and update their status until the reporter confirms the fix.",
    },
    keywords: ["تحسين", "بلاغات", "مقترحات", "improvements", "reports", "suggestions"],
    owner: TOP,
  },
  {
    id: "live-sheet",
    href: at("/admin/sheet"),
    can: (v) => role(v) === "super_admin",
    title: { ar: "السجل الحي", en: "Live register" },
    about: {
      ar: "الربط الحي بجدول البيانات (Google Sheets).",
      en: "The live link with the spreadsheet (Google Sheets).",
    },
    keywords: ["السجل الحي", "شيت", "جدول", "sheet", "google sheets"],
    owner: { ar: "المؤسس", en: "The founder" },
  },
];

export const SERVICE_BY_ID = new Map(TAAL_SERVICES.map((s) => [s.id, s]));

/** ما يملكه السائل وما لا يملكه — القسمةُ التي تُبنى عليها الإجابةُ كلُّها */
export function partitionServices(v: TaalViewer) {
  const allowed: TaalService[] = [];
  const restricted: TaalService[] = [];
  for (const s of TAAL_SERVICES) (s.can(v) ? allowed : restricted).push(s);
  return { allowed, restricted };
}
