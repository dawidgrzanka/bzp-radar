import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendSmtpEmail } from "@/lib/mailer";
import {
  answerTelegramCallback,
  editTelegramMessageText,
  escapeHtml,
} from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");
  if (expectedSecret && headerSecret !== expectedSecret) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const cb = body?.callback_query;
  if (!cb?.data) {
    return NextResponse.json({ ok: true });
  }

  const [action, targetId] = String(cb.data).split(":");
  const chatId = cb.message?.chat?.id;
  const messageId = cb.message?.message_id;
  const originalText: string = cb.message?.text || "";
  const supabase = getSupabaseAdmin();

  if (action === "send" && targetId) {
    const { data: draft } = await supabase
      .from("outreach_drafts")
      .select("*, contractors(id, name, email)")
      .eq("id", targetId)
      .single();

    if (!draft) {
      await answerTelegramCallback(cb.id, "Nie znaleziono szkicu.");
      return NextResponse.json({ ok: true });
    }
    if (draft.status === "sent") {
      await answerTelegramCallback(cb.id, "Ten mail został już wysłany.");
      return NextResponse.json({ ok: true });
    }

    const recipient = draft.recipient_email || draft.contractors?.email;
    if (!recipient) {
      await answerTelegramCallback(cb.id, "Brak adresu e-mail — uzupełnij w panelu.");
      return NextResponse.json({ ok: true });
    }

    try {
      const sent = await sendSmtpEmail({
        to: recipient,
        subject: draft.subject,
        text: draft.body_text,
      });

      await supabase
        .from("outreach_drafts")
        .update({
          status: "sent",
          recipient_email: recipient,
          smtp_message_id: sent.messageId,
          sent_at: new Date().toISOString(),
        })
        .eq("id", targetId);

      await supabase
        .from("contractors")
        .update({ last_contacted_at: new Date().toISOString() })
        .eq("id", draft.contractor_id);

      await answerTelegramCallback(cb.id, `Wysłano do ${recipient}`);
      if (chatId && messageId) {
        await editTelegramMessageText(
          chatId,
          messageId,
          `${escapeHtml(originalText)}\n\n✅ <b>WYSŁANO SMTP do ${escapeHtml(recipient)}</b>`
        );
      }
    } catch (err) {
      const msg = (err as Error).message;
      await supabase
        .from("outreach_drafts")
        .update({ status: "failed", error_message: msg })
        .eq("id", targetId);
      await answerTelegramCallback(cb.id, `Błąd SMTP: ${msg.slice(0, 120)}`);
    }
  } else if (action === "reject" && targetId) {
    await supabase
      .from("outreach_drafts")
      .update({ status: "rejected" })
      .eq("id", targetId);
    await answerTelegramCallback(cb.id, "Szkic odrzucony.");
    if (chatId && messageId) {
      await editTelegramMessageText(
        chatId,
        messageId,
        `${escapeHtml(originalText)}\n\n🚫 <b>ODRZUCONO</b>`
      );
    }
  } else if (action === "block" && targetId) {
    await supabase
      .from("contractors")
      .update({ do_not_contact: true })
      .eq("id", targetId);
    await supabase
      .from("outreach_drafts")
      .update({ status: "rejected" })
      .eq("contractor_id", targetId)
      .eq("status", "draft");
    await answerTelegramCallback(cb.id, "Firma dodana do listy wykluczeń.");
    if (chatId && messageId) {
      await editTelegramMessageText(
        chatId,
        messageId,
        `${escapeHtml(originalText)}\n\n⛔ <b>FIRMA WYKLUCZONA Z KONTAKTU</b>`
      );
    }
  }

  return NextResponse.json({ ok: true });
}
