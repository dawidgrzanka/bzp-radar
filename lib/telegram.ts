const TG_API = "https://api.telegram.org";

function getBotConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return null;
  return { token, chatId };
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendTelegramMessage(
  htmlText: string,
  replyMarkup?: Record<string, unknown>
): Promise<number | null> {
  const cfg = getBotConfig();
  if (!cfg) return null;

  const res = await fetch(`${TG_API}/bot${cfg.token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: cfg.chatId,
      text: htmlText,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: replyMarkup,
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  return data?.result?.message_id ?? null;
}

export async function answerTelegramCallback(
  callbackQueryId: string,
  text: string
) {
  const cfg = getBotConfig();
  if (!cfg) return;
  await fetch(`${TG_API}/bot${cfg.token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
      show_alert: false,
    }),
  });
}

export async function editTelegramMessageText(
  chatId: number | string,
  messageId: number,
  newHtmlText: string
) {
  const cfg = getBotConfig();
  if (!cfg) return;
  await fetch(`${TG_API}/bot${cfg.token}/editMessageText`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      text: newHtmlText,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });
}

export function buildDraftKeyboard(
  draftId: string,
  contractorId: string,
  hasEmail: boolean
) {
  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const rows: Array<Array<Record<string, string>>> = [];

  if (hasEmail) {
    rows.push([
      { text: "✅ Wyślij mail teraz", callback_data: `send:${draftId}` },
    ]);
  }
  rows.push([
    { text: "✏️ Edytuj w panelu", url: `${appUrl}/?draft=${draftId}` },
    { text: "🚫 Odrzuć", callback_data: `reject:${draftId}` },
  ]);
  rows.push([
    { text: "⛔ Nie pisz do tej firmy", callback_data: `block:${contractorId}` },
  ]);

  return { inline_keyboard: rows };
}
