import * as cheerio from "cheerio";
import {
  ALL_TARGET_CPV_SET,
  CPV_CATEGORIES,
  normalizePl,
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

  const geoHaystack = normalizePl(
    `${raw.organizationCity ?? ""} ${raw.organizationName ?? ""} ${raw.orderObject ?? ""}`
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

  const { cleanText, awardedValue, excerpt } = parseHtmlBody(raw.htmlBody);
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
