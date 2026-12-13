import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendSmtpEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const adminPin = process.env.ADMIN_PIN;
  if (adminPin && req.headers.get("x-admin-pin") !== adminPin) {
    return NextResponse.json({ error: "Błędny PIN administratora" }, { status: 401 });
  }

  const { draftId, action, recipientEmail, subject, bodyText } = await req.json();
  if (!draftId) {
    return NextResponse.json({ error: "Brak draftId" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  if (action === "reject") {
    await supabase
      .from("outreach_drafts")
      .update({ status: "rejected" })
      .eq("id", draftId);
    return NextResponse.json({ ok: true });
  }

  const { data: draft, error } = await supabase
    .from("outreach_drafts")
    .select("*")
    .eq("id", draftId)
    .single();

  if (error || !draft) {
    return NextResponse.json({ error: "Nie znaleziono szkicu" }, { status: 404 });
  }

  const finalEmail = (recipientEmail || draft.recipient_email || "").trim();
  const finalSubject = (subject || draft.subject || "").trim();
  const finalBody = (bodyText || draft.body_text || "").trim();

  if (!finalEmail) {
    return NextResponse.json(
      { error: "Wpisz adres e-mail odbiorcy przed wysłaniem" },
      { status: 400 }
    );
  }

  try {
    const sent = await sendSmtpEmail({
      to: finalEmail,
      subject: finalSubject,
      text: finalBody,
    });

    await supabase
      .from("outreach_drafts")
      .update({
        recipient_email: finalEmail,
        subject: finalSubject,
        body_text: finalBody,
        status: "sent",
        smtp_message_id: sent.messageId,
        sent_at: new Date().toISOString(),
        error_message: null,
      })
      .eq("id", draftId);

    await supabase
      .from("contractors")
      .update({
        email: finalEmail,
        email_source: "manual",
        contact_status: "enriched",
        last_contacted_at: new Date().toISOString(),
      })
      .eq("id", draft.contractor_id);

    return NextResponse.json({ ok: true, messageId: sent.messageId });
  } catch (err) {
    const msg = (err as Error).message;
    await supabase
      .from("outreach_drafts")
      .update({ status: "failed", error_message: msg })
      .eq("id", draftId);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
