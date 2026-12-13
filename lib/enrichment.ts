const BLOCKED_DOMAINS = [
  "facebook.com", "instagram.com", "linkedin.com", "youtube.com",
  "aleo.com", "panoramafirm.pl", "pkt.pl", "oferteo.pl", "gowork.pl",
  "rejestr.io", "krs-pobierz.pl", "biznesfinder.pl", "owg.pl", "targeo.pl",
  "ezamowienia.gov.pl", "bizraport.pl", "firmy.net", "cylex-polska.pl",
];

export interface EnrichedContractorData {
  vatStatus: string | null;
  address: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  emailSource: "website" | "none";
}

async function fetchMfWhitelist(nip: string): Promise<{
  vatStatus: string | null;
  address: string | null;
}> {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const res = await fetch(
      `https://wl-api.mf.gov.pl/api/search/nip/${nip}?date=${today}`,
      { cache: "no-store" }
    );
    if (!res.ok) return { vatStatus: null, address: null };
    const data = await res.json();
    const subject = data?.result?.subject;
    return {
      vatStatus: subject?.statusVat ?? null,
      address: subject?.workingAddress || subject?.residenceAddress || null,
    };
  } catch {
    return { vatStatus: null, address: null };
  }
}

async function findCompanyWebsite(
  name: string,
  city?: string | null
): Promise<string | null> {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) return null;

  try {
    const query = `"${name}" ${city ?? ""} kontakt`.trim();
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ q: query, gl: "pl", hl: "pl", num: 5 }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const organic: Array<{ link?: string }> = json?.organic ?? [];

    for (const item of organic) {
      if (!item.link) continue;
      try {
        const hostname = new URL(item.link).hostname.replace(/^www\./, "");
        if (!BLOCKED_DOMAINS.some((d) => hostname.includes(d))) {
          return new URL(item.link).origin;
        }
      } catch {
        continue;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractContactsFromHtml(html: string): {
  email: string | null;
  phone: string | null;
} {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = (html.match(emailRegex) ?? []).filter(
    (e) =>
      !e.endsWith(".png") &&
      !e.endsWith(".jpg") &&
      !e.endsWith(".webp") &&
      !e.includes("example.com") &&
      !e.includes("sentry") &&
      !e.includes("wixpress")
  );

  const preferred =
    emails.find((e) =>
      /^(biuro|oferty|sekretariat|kontakt|przetargi|wyceny)@/i.test(e)
    ) ?? emails[0] ?? null;

  const phoneRegex = /(?:\+48[\s-]?)?(?:\d{3}[\s-]?\d{3}[\s-]?\d{3}|\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2})/;
  const phone = html.match(phoneRegex)?.[0] ?? null;

  return { email: preferred?.toLowerCase() ?? null, phone };
}

async function scrapeWebsiteContacts(origin: string): Promise<{
  email: string | null;
  phone: string | null;
}> {
  const candidatePaths = ["/", "/kontakt", "/kontakt.html", "/contact"];
  let foundEmail: string | null = null;
  let foundPhone: string | null = null;

  for (const path of candidatePaths) {
    if (foundEmail && foundPhone) break;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${origin}${path}`, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; BZPRadar/1.0)" },
      });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const html = await res.text();
      const { email, phone } = extractContactsFromHtml(html);
      if (!foundEmail && email) foundEmail = email;
      if (!foundPhone && phone) foundPhone = phone;
    } catch {
      continue;
    }
  }

  return { email: foundEmail, phone: foundPhone };
}

export async function enrichContractor(
  nip: string,
  name: string,
  city?: string | null
): Promise<EnrichedContractorData> {
  const mf = await fetchMfWhitelist(nip);
  const website = await findCompanyWebsite(name, city);

  let email: string | null = null;
  let phone: string | null = null;

  if (website) {
    const scraped = await scrapeWebsiteContacts(website);
    email = scraped.email;
    phone = scraped.phone;
  }

  return {
    vatStatus: mf.vatStatus,
    address: mf.address,
    website,
    email,
    phone,
    emailSource: email ? "website" : "none",
  };
}
