export const TARGET_PROVINCES = ["PL02", "PL16"] as const;

export const CPV_CATEGORIES: Record<string, string[]> = {
  "Roboty ziemne i teren": [
    "45111200",
    "45111291",
    "45112000",
    "45112100",
    "45112700",
    "45111300",
  ],
  "Brukarstwo i drogi": [
    "45233222",
    "45233200",
    "45233252",
    "45233253",
    "45233260",
    "45233140",
    "45233120",
    "45233223",
  ],
  "Sieci i przyłącza wod-kan": [
    "45231300",
    "45232400",
    "45232410",
    "45232411",
    "45232150",
    "45332000",
  ],
  "Oczyszczalnie ścieków": [
    "45232421",
    "45232420",
    "45252127",
    "45252130",
  ],
  "Retencja deszczówki i odwodnienie": [
    "45232130",
    "45232451",
    "45232452",
    "45232454",
    "45247270",
  ],
};

export const ALL_TARGET_CPV_SET = new Set(
  Object.values(CPV_CATEGORIES).flat()
);

// Miasta i gminy w promieniu ~50 km od Złotego Stoku (znormalizowane bez polskich znaków)
export const P1_LOCALITIES = [
  // powiat ząbkowicki
  "zloty stok", "zabkowice slaskie", "kamieniec zabkowicki", "bardo",
  "ziebice", "cieplowody", "stoszowice", "powiat zabkowicki",
  // powiat kłodzki
  "klodzko", "bystrzyca klodzka", "nowa ruda", "polanica-zdroj", "polanica zdroj",
  "duszniki-zdroj", "duszniki zdroj", "kudowa-zdroj", "kudowa zdroj",
  "ladek-zdroj", "ladek zdroj", "stronie slaskie", "miedzylesie",
  "radkow", "szczytna", "lewin klodzki", "powiat klodzki",
  // powiat dzierżoniowski
  "dzierzoniow", "bielawa", "pieszyce", "niemcza", "pilawa gorna",
  "lagiewniki", "powiat dzierzoniowski",
  // powiat strzeliński
  "strzelin", "przeworno", "kondratowice", "borow", "wiazow", "powiat strzelinski",
  // powiat nyski (woj. opolskie PL16)
  "nysa", "paczkow", "otmuchow", "glucholazy", "korfantow",
  "lambinowice", "kamiennik", "pakoslawice", "skoroszyce", "powiat nyski",
];

// Słowa kluczowe wyłapujące podwykonawstwo przy większych budowach w Strefie P1
export const SUBCONTRACT_KEYWORDS = [
  "zagospodarowanie terenu",
  "kostka brukowa",
  "nawierzchni z kostki",
  "przylacze wod",
  "przylacze kan",
  "wod-kan",
  "kanalizacji deszczowej",
  "kanalizacji sanitarnej",
  "zbiornik retencyjny",
  "retencj",
  "deszczowk",
  "oczyszczalni",
  "roboty ziemne",
  "odwodnienie",
  "chodnik",
  "parking",
  "stabilizacj",
];

export const COOLDOWN_DAYS = 21;

export function normalizePl(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l");
}

export function normalizeNip(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  return digits.length === 10 ? digits : null;
}
