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
  "zloty stok", "zlotym stoku", "zabkowice slaskie", "zabkowicach slaskich",
  "kamieniec zabkowicki", "kamiencu zabkowickim", "bardo", "bardzie",
  "ziebice", "ziebicach", "cieplowody", "cieplowodach", "stoszowice", "stoszowicach",
  "powiat zabkowicki", "powiecie zabkowickim",
  // powiat kłodzki
  "klodzko", "klodzku", "bystrzyca klodzka", "bystrzycy klodzkiej",
  "nowa ruda", "nowej rudzie", "polanica-zdroj", "polanica zdroj", "polanicy-zdroju", "polanicy zdroju",
  "duszniki-zdroj", "duszniki zdroj", "dusznikach-zdroju", "dusznikach zdroju",
  "kudowa-zdroj", "kudowa zdroj", "kudowie-zdroju", "kudowie zdroju",
  "ladek-zdroj", "ladek zdroj", "ladku-zdroju", "ladku zdroju",
  "stronie slaskie", "stroniu slaskim", "miedzylesie", "miedzylesiu",
  "radkow", "radkowie", "szczytna", "szczytnej", "lewin klodzki", "lewinie klodzkim",
  "powiat klodzki", "powiecie klodzkim",
  // powiat dzierżoniowski
  "dzierzoniow", "dzierzoniowie", "bielawa", "bielawie", "pieszyce", "pieszycach",
  "niemcza", "niemczy", "pilawa gorna", "pilawie gornej", "lagiewniki", "lagiewnikach",
  "powiat dzierzoniowski", "powiecie dzierzoniowskim",
  // powiat strzeliński
  "strzelin", "strzelinie", "przeworno", "przewornie", "kondratowice", "kondratowicach",
  "borow", "borowie", "wiazow", "wiazowie", "powiat strzelinski", "powiecie strzelinskim",
  // powiat nyski (woj. opolskie PL16)
  "nysa", "nysie", "paczkow", "paczkowie", "otmuchow", "otmuchowie",
  "glucholazy", "glucholazach", "korfantow", "korfantowie",
  "lambinowice", "lambinowicach", "kamiennik", "kamienniku",
  "pakoslawice", "pakoslawicach", "skoroszyce", "skoroszycach",
  "powiat nyski", "powiecie nyskim",
];

// Mapowanie odmian i rdzeni na oficjalną nazwę miasta inwestycji
export const P1_CANONICAL_CITIES: Array<{ stems: string[]; label: string }> = [
  { stems: ["zloty stok", "zlotym stoku", "zlotego stoku"], label: "Złoty Stok" },
  { stems: ["zabkowice slaskie", "zabkowicach slaskich"], label: "Ząbkowice Śląskie" },
  { stems: ["kamieniec zabkowicki", "kamiencu zabkowickim"], label: "Kamieniec Ząbkowicki" },
  { stems: ["bardo", "bardzie"], label: "Bardo" },
  { stems: ["ziebice", "ziebicach"], label: "Ziębice" },
  { stems: ["cieplowody", "cieplowodach"], label: "Ciepłowody" },
  { stems: ["stoszowice", "stoszowicach"], label: "Stoszowice" },
  { stems: ["klodzko", "klodzku"], label: "Kłodzko" },
  { stems: ["bystrzyca klodzka", "bystrzycy klodzkiej"], label: "Bystrzyca Kłodzka" },
  { stems: ["nowa ruda", "nowej rudzie"], label: "Nowa Ruda" },
  { stems: ["polanica-zdroj", "polanica zdroj", "polanicy-zdroju", "polanicy zdroju"], label: "Polanica-Zdrój" },
  { stems: ["duszniki-zdroj", "duszniki zdroj", "dusznikach-zdroju", "dusznikach zdroju"], label: "Duszniki-Zdrój" },
  { stems: ["kudowa-zdroj", "kudowa zdroj", "kudowie-zdroju", "kudowie zdroju"], label: "Kudowa-Zdrój" },
  { stems: ["ladek-zdroj", "ladek zdroj", "ladku-zdroju", "ladku zdroju"], label: "Lądek-Zdrój" },
  { stems: ["stronie slaskie", "stroniu slaskim"], label: "Stronie Śląskie" },
  { stems: ["miedzylesie", "miedzylesiu"], label: "Międzylesie" },
  { stems: ["radkow", "radkowie"], label: "Radków" },
  { stems: ["szczytna", "szczytnej"], label: "Szczytna" },
  { stems: ["lewin klodzki", "lewinie klodzkim"], label: "Lewin Kłodzki" },
  { stems: ["dzierzoniow", "dzierzoniowie"], label: "Dzierżoniów" },
  { stems: ["bielawa", "bielawie"], label: "Bielawa" },
  { stems: ["pieszyce", "pieszycach"], label: "Pieszyce" },
  { stems: ["niemcza", "niemczy"], label: "Niemcza" },
  { stems: ["pilawa gorna", "pilawie gornej"], label: "Piława Górna" },
  { stems: ["lagiewniki", "lagiewnikach"], label: "Łagiewniki" },
  { stems: ["strzelin", "strzelinie"], label: "Strzelin" },
  { stems: ["przeworno", "przewornie"], label: "Przeworno" },
  { stems: ["kondratowice", "kondratowicach"], label: "Kondratowice" },
  { stems: ["borow", "borowie"], label: "Borów" },
  { stems: ["wiazow", "wiazowie"], label: "Wiązów" },
  { stems: ["nysa", "nysie"], label: "Nysa" },
  { stems: ["paczkow", "paczkowie"], label: "Paczków" },
  { stems: ["otmuchow", "otmuchowie"], label: "Otmuchów" },
  { stems: ["glucholazy", "glucholazach"], label: "Głuchołazy" },
  { stems: ["korfantow", "korfantowie"], label: "Korfantów" },
  { stems: ["lambinowice", "lambinowicach"], label: "Łambinowice" },
  { stems: ["kamiennik", "kamienniku"], label: "Kamiennik" },
  { stems: ["pakoslawice", "pakoslawicach"], label: "Pakosławice" },
  { stems: ["skoroszyce", "skoroszycach"], label: "Skoroszyce" },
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
