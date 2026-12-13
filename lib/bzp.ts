import * as cheerio from "cheerio";
import {
  ALL_TARGET_CPV_SET,
  CPV_CATEGORIES,
  normalizePl,
  P1_CANONICAL_CITIES,
  P1_LOCALITIES,
  SUBCONTRACT_KEYWORDS,
} from "./config";

export type BzpNoticeType = "ContractNotice" | "TenderResultNotice";

export interface BzpContractorRaw {
  contractorName?: string;
  contractorCity?: string;
  contractorProvince?: string;
  contractorCountry?: string;
  contractorNationalId?: string;
}

export interface BzpNoticeRaw {
  objectId: string;
  noticeType: BzpNoticeType;
  noticeNumber?: string;
  bzpNumber?: string;
  publicationDate: string;
  orderObject?: string;
  cpvCode?: string;
  submittingOffersDate?: string | null;
  procedureResult?: string | null;
  organizationName?: string;
  organizationCity?: string;
  organizationProvince?: string;
  tenderId?: string;
  contractors?: BzpContractorRaw[] | null;
  htmlBody?: string | null;
}

export interface EvaluatedNotice {
  raw: BzpNoticeRaw;
  zone: "P1" | "P2";
  investmentCity: string | null;
  cpvCodes: string[];
  matchedCategories: string[];
  matchReason: string;
  score: number;
  awardedValue: number | null;
  htmlExcerpt: string;
  sourceUrl: string;
  tenderUrl: string | null;
}

const BZP_ENDPOINT = "https://ezamowienia.gov.pl/mo-board/api/v1/notice";

export async function fetchBzpNotices(
  noticeType: BzpNoticeType,
  province: "PL02" | "PL16",
  fromIso: string,
  toIso: string
): Promise<BzpNoticeRaw[]> {
  const results: BzpNoticeRaw[] = [];
  let searchAfter: string | undefined = undefined;
  const pageSize = 500;

  for (let page = 0; page < 6; page++) {
    const url = new URL(BZP_ENDPOINT);
    url.searchParams.set("NoticeType", noticeType);
    url.searchParams.set("OrganizationProvince", province);
    url.searchParams.set("PublicationDateFrom", fromIso);
    url.searchParams.set("PublicationDateTo", toIso);
    url.searchParams.set("PageSize", String(pageSize));
    if (searchAfter) {
      url.searchParams.set("SearchAfter", searchAfter);
    }

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`BZP API ${res.status} (${noticeType}/${province})`);
    }

    const batch: BzpNoticeRaw[] = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;

    results.push(...batch);
    if (batch.length < pageSize) break;
    searchAfter = batch[batch.length - 1]?.objectId;
    if (!searchAfter) break;
  }

  return results;
}

function parsePolishMoney(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, "").replace(",", ".");
  const val = Number(cleaned);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function extractInvestmentCity(
  orderObject: string,
  cleanHtmlText: string,
  buyerCity?: string
): string | null {
  // 1. Szukamy sekcji miejsca realizacji w HTML (po Sekcji IV, aby pominąć 1.5.2 Miejscowość zamawiającego)
  const sectionIvIdx = cleanHtmlText.search(/SEKCJA IV|4\.1\.?\)/i);
  const subjectPart =
    sectionIvIdx >= 0 ? cleanHtmlText.slice(sectionIvIdx) : cleanHtmlText;

  const explicitPlacePatterns = [
    /Miejsce realizacji(?: zamówienia)?[:\s]+([^.;\n]{2,70})/i,
    /Miejscowość[:\s]+([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż-]+(?:[\s-][A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż-]+)?)/,
  ];

  for (const pattern of explicitPlacePatterns) {
    const m = subjectPart.match(pattern);
    if (m?.[1]) {
      const candidate = m[1].trim();
      // Jeśli tekst zawiera jedną ze znanych miejscowości P1, zwróć czystą formę mianownika
      const normCandidate = normalizePl(candidate);
      const canonical = P1_CANONICAL_CITIES.find((c) =>
        c.stems.some((s) => normCandidate.includes(s))
      );
      if (canonical) return canonical.label;
      if (candidate.length >= 2 && candidate.length <= 50) {
        return candidate;
      }
    }
  }

  // 2. Szukamy w tytule przetargu wzorców typu "w m. X", "w miejscowości X" lub znanych miast P1
  const titleMatch = orderObject.match(
    /(?:w m\.|w miejscowości|na terenie miasta|w gminie)\s+([A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż-]+(?:[\s-][A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż-]+)?)/
  );
  if (titleMatch?.[1]) {
    const normTitleCity = normalizePl(titleMatch[1]);
    const canonical = P1_CANONICAL_CITIES.find((c) =>
      c.stems.some((s) => normTitleCity.includes(s))
    );
    return canonical ? canonical.label : titleMatch[1].trim();
  }

  // 3. Dopasowanie po słowniku miast Strefy P1 w tytule lub krótkim opisie
  const normCombined = normalizePl(`${orderObject} ${subjectPart.slice(0, 800)}`);
  for (const city of P1_CANONICAL_CITIES) {
    if (city.stems.some((stem) => normCombined.includes(stem))) {
      return city.label;
    }
  }

  // 4. Fallback do miejscowości zamawiającego (gdy przetarg ogłasza konkretna gmina/miasto)
  return buyerCity?.trim() || null;
}

export function parseHtmlBody(html?: string | null): {
  cleanText: string;
  awardedValue: number | null;
  excerpt: string;
} {
  if (!html) return { cleanText: "", awardedValue: null, excerpt: "" };
  const $ = cheerio.load(html);
  $("script, style").remove();
  const cleanText = $.text().replace(/\s+/g, " ").trim();

  const pricePatterns = [
    /Cena lub koszt oferty wykonawcy[^0-9]{0,120}([\d\s]+[,.]\d{2})/i,
    /Wartość umowy[^0-9]{0,100}([\d\s]+[,.]\d{2})/i,
    /Cena wybranej oferty[^0-9]{0,100}([\d\s]+[,.]\d{2})/i,
    /Całkowita wartość zamówienia[^0-9]{0,100}([\d\s]+[,.]\d{2})/i,
  ];

  let awardedValue: number | null = null;
  for (const pattern of pricePatterns) {
    const match = cleanText.match(pattern);
    if (match?.[1]) {
      awardedValue = parsePolishMoney(match[1]);
      if (awardedValue) break;
    }
  }

  const descMatch = cleanText.match(
    /Krótki opis przedmiotu zamówienia[:\s]+(.{40,500})/i
  );
  const excerpt = (descMatch?.[1] || cleanText.slice(0, 400)).trim();

  return { cleanText, awardedValue, excerpt };
}

export function evaluateNotice(raw: BzpNoticeRaw): EvaluatedNotice | null {
  if (
    raw.noticeType === "TenderResultNotice" &&
    (!raw.contractors || raw.contractors.length === 0)
  ) {
    return null;
  }

  const cpvMatches = raw.cpvCode?.match(/\b\d{8}\b/g) ?? [];
  const cpvCodes = Array.from(new Set(cpvMatches));

  const { cleanText, awardedValue, excerpt } = parseHtmlBody(raw.htmlBody);
  const investmentCity = extractInvestmentCity(
    raw.orderObject || "",
    cleanText,
    raw.organizationCity
  );

  // Sprawdzamy strefę P1 zarówno po siedzibie zamawiającego, jak i po mieście inwestycji
  const geoHaystack = normalizePl(
    `${investmentCity ?? ""} ${raw.organizationCity ?? ""} ${raw.organizationName ?? ""} ${raw.orderObject ?? ""}`
  );
  const isP1 = P1_LOCALITIES.some((loc) => geoHaystack.includes(loc));

  if (raw.organizationProvince === "PL16" && !isP1) {
    return null;
  }

  const zone: "P1" | "P2" = isP1 ? "P1" : "P2";

  const matchedCategories: string[] = [];
  for (const [category, codes] of Object.entries(CPV_CATEGORIES)) {
    if (codes.some((c) => cpvCodes.includes(c))) {
      matchedCategories.push(category);
    }
  }
  const hasDirectCpv = cpvCodes.some((c) => ALL_TARGET_CPV_SET.has(c));

  const textHaystack = normalizePl(`${raw.orderObject ?? ""} ${cleanText}`);

  const isConstruction = cpvCodes.some((c) => c.startsWith("45"));
  const matchedKeywords = SUBCONTRACT_KEYWORDS.filter((kw) =>
    textHaystack.includes(kw)
  );

  let matchReason = "";
  if (hasDirectCpv) {
    matchReason = `CPV (${matchedCategories.join(", ")})`;
  } else if (zone === "P1" && isConstruction && matchedKeywords.length >= 2) {
    matchReason = `Podwykonawstwo P1 (${matchedKeywords.slice(0, 3).join(", ")})`;
    matchedCategories.push("Podwykonawstwo przy inwestycji budowlanej");
  } else {
    return null;
  }

  let score = zone === "P1" ? 55 : 25;
  if (hasDirectCpv) score += 25;
  score += Math.min(20, matchedKeywords.length * 5);
  score = Math.min(100, score);

  return {
    raw,
    zone,
    investmentCity,
    cpvCodes,
    matchedCategories,
    matchReason,
    score,
    awardedValue,
    htmlExcerpt: excerpt,
    sourceUrl: `https://ezamowienia.gov.pl/mo-client-board/bzp/notice-details/id/${raw.objectId}`,
    tenderUrl: raw.tenderId
      ? `https://ezamowienia.gov.pl/mp-client/search/list/${raw.tenderId}`
      : null,
  };
}
