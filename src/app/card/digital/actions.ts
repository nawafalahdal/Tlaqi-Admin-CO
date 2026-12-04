"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isCandidateSession } from "@/lib/candidateGate";
import { getLocale, getDictionary } from "@/i18n/server";
import {
  BIO_MAX,
  cardOwnerFor,
  getOrCreateCard,
  newPublicId,
  normalizeLinkedin,
  normalizeWhatsapp,
  ownerEligible,
} from "@/lib/digitalCard";

type State = { error: string | null; saved?: boolean; reset?: boolean };

/** صاحبُ الجلسة وحده يُعدّل بطاقتَه — لا معرّفَ بطاقةٍ يُقبل من النموذج، فلا تُعدَّل بطاقةُ غيره */
async function ownerOrError() {
  const session = await auth();
  const t = getDictionary(await getLocale()).digitalCard;
  if (!session || isCandidateSession(session)) return { error: t.notEligible } as const;
  const owner = cardOwnerFor(session);
  if (!(await ownerEligible(owner))) return { error: t.notEligible } as const;
  return { owner, t } as const;
}

export async function saveDigitalCardAction(_prev: State, form: FormData): Promise<State> {
  const ctx = await ownerOrError();
  if ("error" in ctx) return { error: ctx.error ?? null };
  const { owner, t } = ctx;

  const text = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  const flag = (k: string) => form.get(k) === "on";

  const bioAr = text("bioAr");
  const bioEn = text("bioEn");
  if (bioAr.length > BIO_MAX || bioEn.length > BIO_MAX) return { error: t.bioTooLong };

  const linkedinRaw = text("linkedin");
  const linkedinUrl = linkedinRaw ? normalizeLinkedin(linkedinRaw) : null;
  if (linkedinRaw && !linkedinUrl) return { error: t.badLinkedin };

  const whatsappRaw = text("whatsapp");
  const whatsapp = whatsappRaw ? normalizeWhatsapp(whatsappRaw) : null;
  if (whatsappRaw && !whatsapp) return { error: t.badWhatsapp };

  const allowMessages = flag("allowMessages");
  if (allowMessages && !whatsapp) return { error: t.needWhatsapp };

  const card = await getOrCreateCard(owner);
  await prisma.digitalCard.update({
    where: { id: card.id },
    data: {
      enabled: flag("enabled"),
      bioAr: bioAr || null,
      bioEn: bioEn || null,
      linkedinUrl,
      whatsapp,
      showPhoto: flag("showPhoto"),
      showTitle: flag("showTitle"),
      showDepartment: flag("showDepartment"),
      showEmail: flag("showEmail"),
      showLinkedin: flag("showLinkedin"),
      showPhone: flag("showPhone"),
      allowMessages,
    },
  });
  revalidatePath("/card/digital");
  return { error: null, saved: true };
}

/** رابطٌ جديد يُبطل القديم وكلَّ وسمٍ أو رمزٍ كُتب به — بتأكيدٍ صريح */
export async function resetDigitalCardLinkAction(_prev: State, form: FormData): Promise<State> {
  const ctx = await ownerOrError();
  if ("error" in ctx) return { error: ctx.error ?? null };
  if (form.get("confirm") !== "on") return { error: ctx.t.resetConfirm };
  const card = await getOrCreateCard(ctx.owner);
  for (let i = 0; i < 3; i++) {
    try {
      await prisma.digitalCard.update({ where: { id: card.id }, data: { publicId: newPublicId() } });
      break;
    } catch (e) {
      if (i === 2) throw e;
    }
  }
  revalidatePath("/card/digital");
  return { error: null, reset: true };
}
