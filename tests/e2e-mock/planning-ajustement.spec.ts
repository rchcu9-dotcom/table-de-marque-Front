import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle } from "../mocks/mock-back";
import type { ElementPlanning, SimulationResult, ViolationPlanning } from "../../src/api/planning";

// Spec docs/specs/planning-violations-4-ajustement-depuis-l-ecran.md — critères 1, 3 et 5 :
// violation → Corriger → décaler → compteur → annuler, contre le mock back (J15).
// Fuseau fixé : le panneau raisonne en heure locale du navigateur (heure du tournoi).
test.use({ timezoneId: "Europe/Paris" });

const MOCK_PORT = 4000;

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

// Heures UTC (mai : Paris = UTC+2). 09:15Z = 11:15 à Paris.
const J = "2027-05-29";
const z = (hhmm: string) => `${J}T${hhmm}:00.000Z`;

const EQUIPES: [string, string][] = [
  ["real:1", "Les Aigles"],
  ["real:2", "Les Loups"],
  ["real:3", "Les Ours"],
  ["real:4", "Les Lynx"],
];
const nom = (ref: string) => EQUIPES.find(([r]) => r === ref)![1];

const match = (numMatch: number, e1: string, e2: string, debut: string) => ({
  numMatch,
  jour: 1,
  matchCase: 1,
  equipe1Ref: e1,
  equipe1Nom: nom(e1),
  equipe2Ref: e2,
  equipe2Nom: nom(e2),
  dateHeure: z(debut),
  dureeMin: 27,
  is3v3: false,
  poule: "A",
  phase: "BRASSAGE" as const,
  patinoire: 1,
});
const repas = (creneauId: number, ref: string, debut: string, fin: string) => ({
  creneauId,
  activiteId: 10,
  activiteLabel: "Repas",
  equipeRef: ref,
  equipeNom: nom(ref),
  debut: z(debut),
  fin: z(fin),
});
const elMatch = (m: ReturnType<typeof match>): ElementPlanning => ({
  kind: "match",
  numMatch: m.numMatch,
  debut: m.dateHeure,
  fin: new Date(Date.parse(m.dateHeure) + 27 * 60_000).toISOString(),
  patinoire: 1,
});
const elRepas = (a: ReturnType<typeof repas>): ElementPlanning => ({
  kind: "activite",
  activiteId: 10,
  label: "Repas",
  creneauId: a.creneauId,
  equipeRef: a.equipeRef,
  debut: a.debut,
  fin: a.fin,
});

const M14 = match(14, "real:1", "real:2", "10:00"); // 12:00 à Paris
const M20 = match(20, "real:3", "real:4", "12:00");
const M5 = match(5, "real:2", "real:4", "07:00");
const M9 = match(9, "real:3", "real:1", "08:00");
const REPAS_AIGLES = repas(3, "real:1", "09:15", "09:47"); // 11:15–11:47 à Paris
const REPAS_OURS = repas(4, "real:3", "11:00", "11:29");
const REPAS_LOUPS = repas(1, "real:2", "07:20", "08:00");
const REPAS_AIGLES_TOT = repas(2, "real:3", "08:20", "08:50");

const v = (o: Partial<ViolationPlanning> & Pick<ViolationPlanning, "id" | "type" | "gravite" | "message">): ViolationPlanning => ({
  jour: 1,
  equipe: null,
  elements: [],
  exigeMin: null,
  constateMin: null,
  manqueMin: null,
  ...o,
});

const MSG_DELAI_AIGLES =
  "Les Aigles — J1 : Repas (11:15–11:47) puis match n°14 contre Les Loups (12:00) : 13 min d'écart, 45 min exigées (il manque 32 min)";
const MSG_DELAI_OURS =
  "Les Ours — J1 : Repas (13:00–13:29) puis match n°20 contre Les Lynx (14:00) : 31 min d'écart, 60 min exigées (il manque 29 min)";
const MSG_CHEV_LOUPS = "Les Loups — J1 : match n°5 contre Les Lynx (09:00–09:27) chevauche Repas (09:20–10:00) de 7 min";
const MSG_CHEV_OURS = "Les Ours — J1 : match n°9 contre Les Aigles (10:00–10:27) chevauche Repas (10:20–10:50) de 7 min";

const V_DELAI_AIGLES = v({
  id: "DELAI:real:1:a:3:real:1+m:14",
  type: "DELAI",
  gravite: "avertissement",
  equipe: { ref: "real:1", nom: "Les Aigles" },
  elements: [elRepas(REPAS_AIGLES), elMatch(M14)],
  exigeMin: 45,
  constateMin: 13,
  manqueMin: 32,
  message: MSG_DELAI_AIGLES,
});
const AUTRES: ViolationPlanning[] = [
  v({
    id: "CHEVAUCHEMENT:real:2:m:5+a:1:real:2",
    type: "CHEVAUCHEMENT",
    gravite: "bloquante",
    equipe: { ref: "real:2", nom: "Les Loups" },
    elements: [elMatch(M5), elRepas(REPAS_LOUPS)],
    message: MSG_CHEV_LOUPS,
  }),
  v({
    id: "CHEVAUCHEMENT:real:3:m:9+a:2:real:3",
    type: "CHEVAUCHEMENT",
    gravite: "bloquante",
    equipe: { ref: "real:3", nom: "Les Ours" },
    elements: [elMatch(M9), elRepas(REPAS_AIGLES_TOT)],
    message: MSG_CHEV_OURS,
  }),
  v({
    id: "DELAI:real:3:a:4:real:3+m:20",
    type: "DELAI",
    gravite: "avertissement",
    equipe: { ref: "real:3", nom: "Les Ours" },
    elements: [elRepas(REPAS_OURS), elMatch(M20)],
    message: MSG_DELAI_OURS,
  }),
];

/** Les 4 violations de l'exemple « délai insuffisant ». */
const AVANT_DETAIL = [AUTRES[0], AUTRES[1], V_DELAI_AIGLES, AUTRES[2]];
const SIMULATION: Partial<SimulationResult> = {
  id: "sim-ajustement",
  equipes: EQUIPES.map(([ref, n], i) => ({ ref, nom: n, fictive: false, equipeId: i + 1 })),
  matches: [M5, M9, M14, M20],
  activites: [REPAS_LOUPS, REPAS_AIGLES_TOT, REPAS_AIGLES, REPAS_OURS],
  surfacages: [],
  violations: AVANT_DETAIL.map((x) => x.message),
  violationsDetail: AVANT_DETAIL,
};
/** Après le déplacement du repas des Aigles de 35 min plus tôt : 10:40–11:12 à Paris. */
const APRES: Partial<SimulationResult> = {
  activites: [REPAS_LOUPS, REPAS_AIGLES_TOT, repas(3, "real:1", "08:40", "09:12"), REPAS_OURS],
  violations: AUTRES.map((x) => x.message),
  violationsDetail: AUTRES,
};

test.describe("Ajuster le planning depuis l'écran de simulation", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function simuler(page: Page) {
    mock = await startMockBack(MOCK_PORT, {
      organisateur: true,
      editionEtape: "INSCRIPTIONS_OUVERTES",
      simulation: SIMULATION,
      ajustement: { apres: APRES },
    });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/planning/simulation");
    await page.getByRole("button", { name: "Simuler" }).click();
    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
  }

  const panneau = (page: Page) => page.getByRole("dialog", { name: /^Ajuster / });
  const annuler = (page: Page) => page.getByRole("button", { name: "Annuler le dernier ajustement" });

  test("critères 1 et 3 : Corriger → −35 min → « 4 → 3 » ; Annuler rétablit, second essai 409", async ({ page }) => {
    await simuler(page);
    await expect(annuler(page)).toHaveCount(0);

    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_AIGLES}` }).click();
    await expect(panneau(page)).toHaveAccessibleName("Ajuster Repas — Les Aigles");
    const heure = panneau(page).getByLabel("Heure de début");
    await expect(heure).toHaveValue("11:15");

    await panneau(page).getByRole("button", { name: "Avancer de 15 min" }).click();
    await panneau(page).getByRole("button", { name: "Avancer de 15 min" }).click();
    await panneau(page).getByRole("button", { name: "Avancer de 5 min" }).click();
    await expect(heure).toHaveValue("10:40");
    await panneau(page).getByRole("button", { name: "Appliquer" }).click();

    const statut = page.getByTestId("evolution-violations");
    await expect(statut).toHaveText("Violations : 4 → 3 (−1) — Délais insuffisants : 2 → 1");
    await expect(statut).toHaveAttribute("role", "status");
    expect(mock.patches.at(-1)).toEqual({
      url: "/planning/1/simulation/sim-ajustement/activites/3/real%3A1",
      body: { debut: `${J}T08:40:00.000Z` },
    });
    await expect(page.getByRole("button", { name: MSG_DELAI_AIGLES, exact: true })).toHaveCount(0);
    await expect(page.getByText("3 violation(s) : 2 bloquantes, 1 avertissement")).toBeVisible();
    // Le Gantt affiche le repas à sa nouvelle heure ; le panneau reste ouvert, réinitialisé.
    await expect(heure).toHaveValue("10:40");

    await annuler(page).click();

    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
    await expect(page.getByRole("button", { name: MSG_DELAI_AIGLES, exact: true })).toBeVisible();
    await expect(statut).toHaveText("Ajustement annulé. Violations : 3 → 4 (+1) — Délais insuffisants : 1 → 2");
    await expect(annuler(page)).toHaveCount(0);
    expect(mock.posts.filter((p) => p.url.endsWith("/annuler-ajustement"))).toHaveLength(1);

    // Second essai côté serveur : 409 (rien à annuler), comme le back.
    const second = await page.request.post(`http://localhost:${MOCK_PORT}/planning/1/simulation/sim-ajustement/annuler-ajustement`);
    expect(second.status()).toBe(409);
  });

  test("clic sur une barre de match du Gantt : panneau du match, PATCH sur la route des matchs", async ({ page }) => {
    await simuler(page);

    await page.getByRole("button", { name: "Ajuster Match n°14 — Les Aigles / Les Loups" }).first().click();
    await expect(panneau(page)).toHaveAccessibleName("Ajuster Match n°14 — Les Aigles / Les Loups");
    await expect(panneau(page).getByLabel("Heure de début")).toHaveValue("12:00");
    await panneau(page).getByRole("button", { name: "Avancer de 15 min" }).click();
    await panneau(page).getByRole("button", { name: "Appliquer" }).click();

    await expect(page.getByTestId("evolution-violations")).toContainText("Violations : 4 → 3 (−1)");
    expect(mock.patches.at(-1)).toEqual({
      url: "/planning/1/simulation/sim-ajustement/matchs/14",
      body: { dateHeure: `${J}T09:45:00.000Z` },
    });
  });

  test("Échap ferme le panneau sans annuler la sélection de la violation", async ({ page }) => {
    await simuler(page);
    const ligne = page.getByRole("button", { name: MSG_DELAI_AIGLES, exact: true });

    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_AIGLES}` }).click();
    await expect(ligne).toHaveAttribute("aria-pressed", "true");
    await panneau(page).getByLabel("Heure de début").press("Escape");

    await expect(panneau(page)).toHaveCount(0);
    await expect(ligne).toHaveAttribute("aria-pressed", "true");
  });

  test("simulation remplacée : nouvelle simulation → le bouton d'annulation et le compteur disparaissent", async ({ page }) => {
    await simuler(page);
    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_AIGLES}` }).click();
    await panneau(page).getByRole("button", { name: "Avancer de 5 min" }).click();
    await panneau(page).getByRole("button", { name: "Appliquer" }).click();
    await expect(annuler(page)).toBeVisible();

    await page.getByRole("button", { name: "Simuler" }).click();

    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
    await expect(annuler(page)).toHaveCount(0);
    await expect(page.getByTestId("evolution-violations")).toHaveCount(0);
  });
});
