import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import {
  BzpNoticeType,
  evaluateNotice,
  fetchBzpNotices,
} from "@/lib/bzp";
import { COOLDOWN_DAYS, normalizeNip, TARGET_PROVINCES } from "@/lib/config";
import { enrichContractor } from "@/lib/enrichment";
import { generateOutreachDraft, sendSmtpEmail } from "@/lib/mailer";
import {
  buildDraftKeyboard,
  escapeHtml,
  sendTelegramMessage,
} from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function isAuthorized(req: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const adminPin = process.env.ADMIN_PIN;
  const authHeader = req.headers.get("authorization");
  const pinHeader = req.headers.get("x-admin-pin");

  if (cronSecret && authHeader === `Bearer ${cronSecret}`) return true;
  if (adminPin && pinHeader === adminPin) return true;
  return false;
}

async function runSync(hoursBack = 48) {
  const supabase = getSupabaseAdmin();
  const { data: runRow } = await supabase
    .from("sync_runs")
    .insert({})
    .select("id")
    .single();

  const errors: string[] = [];
  let fetchedCount = 0;
  let matchedCount = 0;
  let newDraftsCount = 0;

  const now = new Date();
  const from = new Date(now.getTime() - hoursBack * 60 * 60 * 1000);
  const fromIso = from.toISOString().slice(0, 19);
  const toIso = now.toISOString().slice(0, 19);

  const noticeTypes: BzpNoticeType[] = [
    "ContractNotice",
    "TenderResultNotice",
  ];

  const autoSend = process.env.AUTO_SEND_ENABLED === "true";

  for (const noticeType of noticeTypes) {
    for (const province of TARGET_PROVINCES) {
      try {
        const rawList = await fetchBzpNotices(
          noticeType,
          province,
          fromIso,
          toIso
        );
        fetchedCount += rawList.length;

        for (const raw of rawList) {
          const evaluated = evaluateNotice(raw);
          if (!evaluated) continue;

          const { data: existing } = await supabase
            .from("tenders")
            .select("id")
            .eq("bzp_object_id", raw.objectId)
            .maybeSingle();

          if (existing) continue;

          const { data: insertedTender, error: tenderErr } = await supabase
            .from("tenders")
            .insert({
              bzp_object_id: raw.objectId,
              bzp_number: raw.bzpNumber || raw.noticeNumber || raw.objectId,
              tender_id: raw.tenderId ?? null,
              notice_type: raw.noticeType,
              title: raw.orderObject || "Brak tytułu",
              cpv_codes: evaluated.cpvCodes,
              matched_categories: evaluated.matchedCategories,
              match_reason: evaluated.matchReason,
              buyer_name: raw.organizationName ?? null,
              buyer_city: raw.organizationCity ?? null,
              investment_city: evaluated.investmentCity ?? null,
              province_code: raw.organizationProvince ?? null,
              zone: evaluated.zone,
              score: evaluated.score,
              deadline_at: raw.submittingOffersDate ?? null,
              awarded_value: evaluated.awardedValue,
              source_url: evaluated.sourceUrl,
              tender_url: evaluated.tenderUrl,
              html_excerpt: evaluated.htmlExcerpt,
              published_at: raw.publicationDate,
            })
            .select("id")
            .single();

          if (tenderErr || !insertedTender) {
            errors.push(`Tender insert ${raw.objectId}: ${tenderErr?.message}`);
            continue;
          }

          matchedCount++;

          const invCityLabel = evaluated.investmentCity || raw.organizationCity || "-";

          if (raw.noticeType === "ContractNotice") {
            const badge =
              evaluated.zone === "P1"
                ? "🔥 P1 (<=50km)"
                : "📍 P2 (Dolny Śląsk)";
            const deadline = raw.submittingOffersDate
              ? new Date(raw.submittingOffersDate).toLocaleString("pl-PL")
              : "brak w nagłówku";

            const msg = [
              `<b>${badge} | NOWY PRZETARG</b>`,
              `<b>${escapeHtml(raw.orderObject || "")}</b>`,
              `Miasto inwestycji: <b>${escapeHtml(invCityLabel)}</b>`,
              `Zamawiający: ${escapeHtml(raw.organizationName || "-")} (${escapeHtml(raw.organizationCity || "-")})`,
              `Dopasowanie: ${escapeHtml(evaluated.matchReason)} | Score: ${evaluated.score}/100`,
              `Termin ofert: ${escapeHtml(deadline)}`,
              `<a href="${evaluated.sourceUrl}">Ogłoszenie BZP</a>${
                evaluated.tenderUrl
                  ? ` | <a href="${evaluated.tenderUrl}">Dokumenty SWZ</a>`
                  : ""
              }`,
            ].join("\n");

            await sendTelegramMessage(msg);
            continue;
          }

          for (const c of raw.contractors ?? []) {
            const nip = normalizeNip(c.contractorNationalId);
            if (!nip) continue;

            let { data: contractor } = await supabase
              .from("contractors")
              .select("*")
              .eq("nip", nip)
              .maybeSingle();

            if (!contractor) {
              const enriched = await enrichContractor(
                nip,
                c.contractorName || "",
                c.contractorCity
              );

              const { data: createdContractor, error: cErr } = await supabase
                .from("contractors")
                .insert({
                  nip,
                  name: c.contractorName || `Firma NIP ${nip}`,
                  city: c.contractorCity ?? null,
                  address: enriched.address,
                  vat_status: enriched.vatStatus,
                  website: enriched.website,
                  email: enriched.email,
                  phone: enriched.phone,
                  email_source: enriched.emailSource,
                  contact_status: enriched.email ? "enriched" : "manual",
                })
                .select("*")
                .single();

              if (cErr || !createdContractor) {
                errors.push(`Contractor insert ${nip}: ${cErr?.message}`);
                continue;
              }
              contractor = createdContractor;
            }

            await supabase.from("tender_awards").upsert(
              {
                tender_id: insertedTender.id,
                contractor_id: contractor.id,
                awarded_price: evaluated.awardedValue,
              },
              { onConflict: "tender_id,contractor_id" }
            );

            if (contractor.do_not_contact) continue;
            const cooldownOk =
              !contractor.last_contacted_at ||
              Date.now() - new Date(contractor.last_contacted_at).getTime() >
                COOLDOWN_DAYS * 86400 * 1000;

            if (!cooldownOk) continue;

            if (evaluated.zone === "P1" || evaluated.score >= 50) {
              const draft = generateOutreachDraft({
                contractorName: contractor.name,
                tenderTitle: raw.orderObject || "",
                investmentCity: evaluated.investmentCity,
                buyerCity: raw.organizationCity ?? null,
                matchedCategories: evaluated.matchedCategories,
              });

              const { data: savedDraft, error: dErr } = await supabase
                .from("outreach_drafts")
                .insert({
                  tender_id: insertedTender.id,
                  contractor_id: contractor.id,
                  recipient_email: contractor.email,
                  subject: draft.subject,
                  body_text: draft.bodyText,
                  status: "draft",
                })
                .select("id")
                .single();

              if (dErr || !savedDraft) continue;
              newDraftsCount++;

              const priceStr = evaluated.awardedValue
                ? `${evaluated.awardedValue.toLocaleString("pl-PL")} PLN`
                : "brak kwoty w HTML";

              if (autoSend && evaluated.zone === "P1" && contractor.email) {
                try {
                  const sent = await sendSmtpEmail({
                    to: contractor.email,
                    subject: draft.subject,
                    text: draft.bodyText,
                  });
                  await supabase
                    .from("outreach_drafts")
                    .update({
                      status: "sent",
                      smtp_message_id: sent.messageId,
                      sent_at: new Date().toISOString(),
                    })
                    .eq("id", savedDraft.id);
                  await supabase
                    .from("contractors")
                    .update({ last_contacted_at: new Date().toISOString() })
                    .eq("id", contractor.id);

                  await sendTelegramMessage(
                    `🚀 <b>AUTO-WYSŁANO OFERTĘ (${evaluated.zone})</b>\n` +
                      `Miasto inwestycji: <b>${escapeHtml(invCityLabel)}</b>\n` +
                      `Firma: ${escapeHtml(contractor.name)} (NIP ${nip})\n` +
                      `E-mail: ${escapeHtml(contractor.email)}\n` +
                      `Przetarg: ${escapeHtml(raw.orderObject || "")}\n` +
                      `Kwota: ${escapeHtml(priceStr)}`
                  );
                  continue;
                } catch (mailErr) {
                  errors.push(
                    `Auto-send ${contractor.email}: ${(mailErr as Error).message}`
                  );
                }
              }

              const badge =
                evaluated.zone === "P1"
                  ? "🏆 P1 WYGRANY PRZETARG"
                  : "🏅 P2 WYGRANY PRZETARG";
              const msg = [
                `<b>${badge}</b>`,
                `<b>${escapeHtml(raw.orderObject || "")}</b>`,
                `Miasto inwestycji: <b>${escapeHtml(invCityLabel)}</b>`,
                `Zwycięzca: <b>${escapeHtml(contractor.name)}</b> (${escapeHtml(contractor.city || "-")})`,
                `NIP: <code>${nip}</code> | VAT: ${escapeHtml(contractor.vat_status || "-")}`,
                `Kwota: ${escapeHtml(priceStr)}`,
                `Kontakt: ${escapeHtml(contractor.email || "BRAK E-MAIL (uzupełnij w panelu)")}${
                  contractor.phone ? ` | tel. ${escapeHtml(contractor.phone)}` : ""
                }`,
                contractor.website ? `WWW: ${escapeHtml(contractor.website)}` : "",
                `<a href="${evaluated.sourceUrl}">Podgląd ogłoszenia BZP</a>`,
              ]
                .filter(Boolean)
                .join("\n");

              const tgMsgId = await sendTelegramMessage(
                msg,
                buildDraftKeyboard(
                  savedDraft.id,
                  contractor.id,
                  Boolean(contractor.email)
                )
              );

              if (tgMsgId) {
                await supabase
                  .from("outreach_drafts")
                  .update({ telegram_message_id: tgMsgId })
                  .eq("id", savedDraft.id);
              }
            }
          }
        }
      } catch (err) {
        errors.push(`${noticeType}/${province}: ${(err as Error).message}`);
      }
    }
  }

  if (runRow?.id) {
    await supabase
      .from("sync_runs")
      .update({
        finished_at: new Date().toISOString(),
        fetched_count: fetchedCount,
        matched_count: matchedCount,
        new_drafts_count: newDraftsCount,
        errors,
      })
      .eq("id", runRow.id);
  }

  return { fetchedCount, matchedCount, newDraftsCount, errors };
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const hours = Number(req.nextUrl.searchParams.get("hours") || 48);
  const summary = await runSync(Math.min(Math.max(hours, 1), 168));
  return NextResponse.json({ ok: true, ...summary });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
