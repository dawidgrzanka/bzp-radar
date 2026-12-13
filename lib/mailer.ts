import nodemailer from "nodemailer";

export interface DraftInput {
  contractorName: string;
  tenderTitle: string;
  investmentCity: string | null;
  buyerCity: string | null;
  matchedCategories: string[];
}

export function generateOutreachDraft(input: DraftInput): {
  subject: string;
  bodyText: string;
} {
  const companyName = process.env.COMPANY_NAME || "PolBel";
  const contactName = process.env.COMPANY_CONTACT_NAME || "Dawid Grzanka";
  const phone = process.env.COMPANY_PHONE || "";
  const website = process.env.COMPANY_WEBSITE || "";
  const baseCity = process.env.COMPANY_BASE_CITY || "Złoty Stok";

  const scopeList =
    input.matchedCategories.length > 0
      ? input.matchedCategories.join(", ").toLowerCase()
      : "roboty ziemne, brukarstwo, sieci wod-kan i odwodnienie";

  const targetCity = input.investmentCity || input.buyerCity;
  const locationHint = targetCity ? ` (${targetCity})` : "";
  const shortTitle =
    input.tenderTitle.length > 90
      ? `${input.tenderTitle.slice(0, 87)}...`
      : input.tenderTitle;

  const subject = `Podwykonawstwo${locationHint} – ${shortTitle}`;

  const bodyText = [
    "Dzień dobry,",
    "",
    `gratulujemy wyboru oferty w postępowaniu: „${input.tenderTitle}”${
      targetCity ? ` (lokalizacja inwestycji: ${targetCity})` : ""
    }.`,
    "",
    `Działamy lokalnie z bazą w miejscowości ${baseCity} (własny sprzęt: minikoparki, zagęszczarki, zgrzewarka elektrooporowa PE, niwelacja laserowa) i chętnie wesprzemy Państwa jako podwykonawca w zakresie: ${scopeList}.`,
    "",
    "Jeśli na etapie realizacji lub kosztorysowania będą Państwo szukać lokalnej ekipy do prac zewnętrznych, ziemnych, brukarskich, instalacji wod-kan lub retencji – prosimy o przesłanie przedmiaru lub krótkiej specyfikacji do przygotowania oferty.",
    "",
    "Pozdrawiam,",
    `${contactName} | ${companyName}`,
    phone ? `Tel.: ${phone}` : "",
    website ? `WWW: ${website}` : "",
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n")
    .trim();

  return { subject, bodyText };
}

export async function sendSmtpEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ messageId: string }> {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== "false";
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass || !from) {
    throw new Error("Brak konfiguracji SMTP (SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM)");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from,
    to: params.to,
    subject: params.subject,
    text: params.text,
  });

  return { messageId: info.messageId };
}
