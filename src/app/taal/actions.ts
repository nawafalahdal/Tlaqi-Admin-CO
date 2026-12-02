"use server";

import { revalidatePath } from "next/cache";
import type { ImprovementKind } from "@prisma/client";
import { auth } from "@/auth";
import { assertNotCandidate } from "@/lib/candidateGate";
import { getLocale } from "@/i18n/server";
import { submitImprovement, myImprovements, ATTACHMENT_MAX_BYTES, type ImprovementDetails } from "@/lib/improvements";
import { askTaal, draftWithTaal, TAAL_LIMITS, type TaalAnswer, type TaalDraft, type TaalTurn } from "@/lib/taal/assistant";

/** إجراءاتُ «تال». **والجلسةُ تُقرأ هنا لا تُمرَّر:** صاحبُ السؤال والبلاغ هو صاحبُ الجلسة، وصلاحياتُه
 *  تُحسب في الخادم — فلا يُغيّر حقلٌ في الطلب ما يراه أو ما يُنسب إليه. والمرشّحُ قبل اعتماده لا يبلغها. */

const KINDS = ["bug", "confusing", "idea"] as const;
type Kind = (typeof KINDS)[number];
const isKind = (k: unknown): k is Kind => typeof k === "string" && (KINDS as readonly string[]).includes(k);
const cleanPath = (p: unknown) => (typeof p === "string" && /^\/[\w\-/]{0,200}$/.test(p) ? p : null);

export async function askTaalAction(input: { question: string; history?: TaalTurn[]; path?: string | null }): Promise<TaalAnswer | { error: string }> {
  const session = await auth();
  assertNotCandidate(session);
  const locale = await getLocale();
  if (!session) return { error: locale === "en" ? "Please sign in first." : "سجّل الدخول أولاً." };
  const question = typeof input?.question === "string" ? input.question.trim() : "";
  if (question.length < 2) return { error: locale === "en" ? "Write your question first." : "اكتب سؤالك أولاً." };
  const history = Array.isArray(input.history) ? input.history.slice(-TAAL_LIMITS.historyTurns) : [];
  return askTaal({ session, question, history, locale, path: cleanPath(input.path) });
}

export async function draftTaalAction(input: { kind: string; text: string; path?: string | null }): Promise<{ draft: TaalDraft | null }> {
  const session = await auth();
  assertNotCandidate(session);
  if (!session || !isKind(input?.kind) || typeof input.text !== "string") return { draft: null };
  const locale = await getLocale();
  return { draft: await draftWithTaal({ session, kind: input.kind, text: input.text, locale, path: cleanPath(input.path) }) };
}

export type TaalSubmitState = { error: string | null; ticketNumber?: number };

export async function submitTaalAction(_prev: TaalSubmitState, formData: FormData): Promise<TaalSubmitState> {
  const session = await auth();
  assertNotCandidate(session);
  const en = (await getLocale()) === "en";
  if (!session) return { error: en ? "Please sign in first." : "سجّل الدخول أولاً." };

  const kind = formData.get("kind");
  if (!isKind(kind)) return { error: en ? "Choose the type first." : "اختر نوع الملاحظة أولاً." };

  // السياقُ يأتي من المتصفّح نصّاً ويُنظَّف في المكتبة؛ وما تعذّر تحليلُه لا يُسقط البلاغ
  let context: unknown = null;
  const raw = formData.get("context");
  if (typeof raw === "string" && raw) {
    try {
      context = JSON.parse(raw);
    } catch {
      context = null;
    }
  }

  const text = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : "";
  };
  const details: ImprovementDetails = {
    location: text("location"),
    expected: text("expected"),
    actual: text("actual"),
    problem: text("problem"),
    solution: text("solution"),
    impact: text("impact"),
  };

  let attachment: { fileName: string; bytes: Uint8Array } | null = null;
  const file = formData.get("attachment");
  if (file && typeof file === "object" && "arrayBuffer" in file && file.size > 0) {
    if (file.size > ATTACHMENT_MAX_BYTES) return { error: en ? "The image is larger than 2 MB." : "الصورةُ أكبر من ٢ ميغابايت — صغّرها أو التقط جزءاً من الشاشة" };
    attachment = { fileName: file.name || "screenshot", bytes: new Uint8Array(await file.arrayBuffer()) };
  }

  const result = await submitImprovement({
    kind: kind as ImprovementKind,
    title: text("title"),
    note: text("note"),
    context,
    details,
    attachment,
    session,
  });
  if (!result.ok) return { error: result.reason };
  revalidatePath("/admin/improvements");
  return { error: null, ticketNumber: result.ticketNumber };
}

export type TaalReport = {
  id: string;
  number: number;
  subject: string;
  kind: string;
  state: string;
  createdAt: string;
  resolutionNote: string | null;
};

/** بلاغاتي — يراها صاحبُها في «تال» ويَشهد فيها بالإصلاح (العضوُ لا يبلغ صفحاتِ الإدارة) */
export async function myTaalReportsAction(): Promise<TaalReport[]> {
  const session = await auth();
  assertNotCandidate(session);
  if (!session) return [];
  const rows = await myImprovements(session);
  return rows.slice(0, 30).map((r) => ({
    id: r.id,
    number: r.ticketNumber,
    subject: r.subject,
    kind: r.improvementKind ?? "bug",
    state: r.improvementState ?? "new",
    createdAt: r.createdAt.toISOString(),
    resolutionNote: r.resolutionNote,
  }));
}
