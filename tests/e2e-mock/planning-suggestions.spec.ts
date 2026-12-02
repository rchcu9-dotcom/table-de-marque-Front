import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle, type MockBackOptions } from "../mocks/mock-back";
import type {
  ElementPlanning,
  SimulationResult,
  SuggestionCorrection,
  ViolationPlanning,
} from "../../src/api/planning";

// Spec docs/specs/planning-violations-5-suggestions-de-correction.md — critères 1, 3, 5 et 6 :
// violation → Corriger → suggestions → Appliquer → compteur → annuler ; replacement des
// activités d'une équipe ; violation sans correction simple. Contre le mock back (K14).
// Fuseau fixé : les heures affichées sont celles du tournoi.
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
  ["real:1", "Lyon"],
  ["real:2", "Cergy"],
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
const REPAS_LYON = repas(3, "real:1", "09:15", "09:47"); // 11:15–11:47 à Paris
const REPAS_OURS = repas(4, "real:3", "11:00", "11:29");
const REPAS_CERGY = repas(1, "real:2", "07:20", "08:00");
const REPAS_OURS_TOT = repas(2, "real:3", "08:20", "08:50");

const v = (o: Partial<ViolationPlanning> & Pick<ViolationPlanning, "id" | "type" | "gravite" | "message">): ViolationPlanning => ({
  jour: 1,
  equipe: null,
  elements: [],
  exigeMin: null,
  constateMin: null,
  manqueMin: null,
  ...o,
});

const MSG_DELAI_LYON =
  "Lyon — J1 : Repas (11:15–11:47) puis match n°14 contre Cergy (12:00) : 13 min d'écart, 45 min exigées (il manque 32 min)";
const MSG_DELAI_OURS =
  "Les Ours — J1 : Repas (13:00–13:29) puis match n°20 contre Les Lynx (14:00) : 31 min d'écart, 60 min exigées (il manque 29 min)";
const MSG_CHEV_CERGY = "Cergy — J1 : match n°5 contre Les Lynx (09:00–09:27) chevauche Repas (09:20–10:00) de 7 min";
const MSG_CHEV_OURS = "Les Ours — J1 : match n°9 contre Lyon (10:00–10:27) chevauche Repas (10:20–10:50) de 7 min";

const ID_LYON = "DELAI:real:1:a:3:real:1+m:14";
const ID_OURS = "DELAI:real:3:a:4:real:3+m:20";
const V_DELAI_LYON = v({
  id: ID_LYON,
  type: "DELAI",
  gravite: "avertissement",
  equipe: { ref: "real:1", nom: "Lyon" },
  elements: [elRepas(REPAS_LYON), elMatch(M14)],
  exigeMin: 45,
  constateMin: 13,
  manqueMin: 32,
  message: MSG_DELAI_LYON,
});
const AUTRES: ViolationPlanning[] = [
  v({
    id: "CHEVAUCHEMENT:real:2:m:5+a:1:real:2",
    type: "CHEVAUCHEMENT",
    gravite: "bloquante",
    equipe: { ref: "real:2", nom: "Cergy" },
    elements: [elMatch(M5), elRepas(REPAS_CERGY)],
    message: MSG_CHEV_CERGY,
  }),
  v({
    id: "CHEVAUCHEMENT:real:3:m:9+a:2:real:3",
    type: "CHEVAUCHEMENT",
    gravite: "bloquante",
    equipe: { ref: "real:3", nom: "Les Ours" },
    elements: [elMatch(M9), elRepas(REPAS_OURS_TOT)],
    message: MSG_CHEV_OURS,
  }),
  v({
    id: ID_OURS,
    type: "DELAI",
    gravite: "avertissement",
    equipe: { ref: "real:3", nom: "Les Ours" },
    elements: [elRepas(REPAS_OURS), elMatch(M20)],
    message: MSG_DELAI_OURS,
  }),
];

/** Les 4 violations de l'exemple. */
const AVANT_DETAIL = [AUTRES[0], AUTRES[1], V_DELAI_LYON, AUTRES[2]];
const SIMULATION: Partial<SimulationResult> = {
  id: "sim-suggestions",
  equipes: EQUIPES.map(([ref, n], i) => ({ ref, nom: n, fictive: false, equipeId: i + 1 })),
  matches: [M5, M9, M14, M20],
  activites: [REPAS_CERGY, REPAS_OURS_TOT, REPAS_LYON, REPAS_OURS],
  surfacages: [],
  violations: AVANT_DETAIL.map((x) => x.message),
  violationsDetail: AVANT_DETAIL,
};

const LIBELLE_REPAS = "Avancer le Repas de Lyon de 35 min (11:15 → 10:40)";
const LIBELLE_MATCH = "Retarder le match n°14 (Lyon – Cergy) de 35 min (12:00 → 12:35)";
const SUGGESTIONS: SuggestionCorrection[] = [
  {
    id: "a:3:real:1:-35",
    libelle: LIBELLE_REPAS,
    cible: { kind: "activite", creneauId: 3, equipeRef: "real:1" },
    nouvelleHeure: z("08:40"),
    decalageMin: -35,
    delta: { avant: 4, apres: 3, bloquantesAvant: 2, bloquantesApres: 2 },
  },
  {
    id: "m:14:35",
    libelle: LIBELLE_MATCH,
    cible: { kind: "match", numMatch: 14 },
    nouvelleHeure: z("10:35"),
    decalageMin: 35,
    delta: { avant: 4, apres: 3, bloquantesAvant: 2, bloquantesApres: 2 },
  },
];

/** Après correction de Lyon (repas avancé à 10:40 ou replacé) : 3 violations. */
const APRES_SUGGESTION: Partial<SimulationResult> = {
  activites: [REPAS_CERGY, REPAS_OURS_TOT, repas(3, "real:1", "08:40", "09:12"), REPAS_OURS],
  violations: AUTRES.map((x) => x.message),
  violationsDetail: AUTRES,
};
const MESSAGE_REPLACEMENT = "Activités de Lyon replacées (J1) : Repas 11:15 → 10:00";
const APRES_REPLACEMENT: Partial<SimulationResult> = {
  ...APRES_SUGGESTION,
  activites: [REPAS_CERGY, REPAS_OURS_TOT, repas(30, "real:1", "08:00", "08:32"), REPAS_OURS],
};

test.describe("Suggestions de correction et replacement des activités", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function simuler(page: Page, options: Partial<MockBackOptions>) {
    mock = await startMockBack(MOCK_PORT, {
      organisateur: true,
      editionEtape: "INSCRIPTIONS_OUVERTES",
      simulation: SIMULATION,
      ...options,
    });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/planning/simulation");
    await page.getByRole("button", { name: "Simuler" }).click();
    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
  }

  const panneau = (page: Page) => page.getByRole("dialog", { name: /^Ajuster / });
  const suggestions = (page: Page) => page.getByRole("region", { name: "Suggestions de correction" });
  const annuler = (page: Page) => page.getByRole("button", { name: "Annuler le dernier ajustement" });
  const statut = (page: Page) => page.getByTestId("evolution-violations");

  test("critères 1, 5 et 6 : Corriger → « Avancer le Repas de Lyon de 35 min » → Appliquer → 4 → 3 → Annuler", async ({ page }) => {
    await simuler(page, {
      suggestions: { [ID_LYON]: SUGGESTIONS },
      ajustement: { apres: APRES_SUGGESTION },
    });

    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_LYON}` }).click();

    await expect(panneau(page)).toHaveAccessibleName("Ajuster Repas — Lyon");
    const items = suggestions(page).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText(LIBELLE_REPAS);
    await expect(items.first()).toContainText("Violations : 4 → 3 (−1)");
    await expect(items.nth(1)).toContainText(LIBELLE_MATCH);
    // Id de violation décodé côté mock : l'écran l'a bien encodé.
    expect(mock.gets.at(-1)!.url).toBe(
      `/planning/1/simulation/sim-suggestions/violations/${encodeURIComponent(ID_LYON)}/suggestions`,
    );

    await page.getByRole("button", { name: `Appliquer : ${LIBELLE_REPAS}` }).click();

    await expect(statut(page)).toHaveText("Violations : 4 → 3 (−1) — Délais insuffisants : 2 → 1");
    expect(mock.patches.at(-1)).toEqual({
      url: "/planning/1/simulation/sim-suggestions/activites/3/real%3A1",
      body: { debut: `${J}T08:40:00.000Z` },
    });
    await expect(page.getByText("3 violation(s) : 2 bloquantes, 1 avertissement")).toBeVisible();
    await expect(page.getByRole("button", { name: MSG_DELAI_LYON, exact: true })).toHaveCount(0);
    // La violation corrigée disparaît avec ses suggestions ; le panneau reste ouvert sur sa cible.
    await expect(suggestions(page)).toHaveCount(0);
    await expect(panneau(page).getByLabel("Heure de début")).toHaveValue("10:40");

    await annuler(page).click();

    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
    await expect(page.getByRole("button", { name: MSG_DELAI_LYON, exact: true })).toBeVisible();
    await expect(statut(page)).toHaveText("Ajustement annulé. Violations : 3 → 4 (+1) — Délais insuffisants : 1 → 2");
    await expect(annuler(page)).toHaveCount(0);
  });

  test("appliquer la suggestion sur le match passe par la route des matchs", async ({ page }) => {
    await simuler(page, {
      suggestions: { [ID_LYON]: SUGGESTIONS },
      ajustement: { apres: APRES_SUGGESTION },
    });
    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_LYON}` }).click();

    await page.getByRole("button", { name: `Appliquer : ${LIBELLE_MATCH}` }).click();

    await expect(statut(page)).toContainText("Violations : 4 → 3 (−1)");
    expect(mock.patches.at(-1)).toEqual({
      url: "/planning/1/simulation/sim-suggestions/matchs/14",
      body: { dateHeure: `${J}T10:35:00.000Z` },
    });
  });

  test("critère 3 : violation sans correction simple → « Pas de correction simple : ajuster à la main »", async ({ page }) => {
    await simuler(page, { suggestions: { [ID_LYON]: SUGGESTIONS } });

    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_OURS}` }).click();

    await expect(suggestions(page)).toContainText("Pas de correction simple : ajuster à la main");
    await expect(suggestions(page).getByRole("button", { name: /^Appliquer/ })).toHaveCount(0);
    // Le réglage manuel reste disponible.
    await expect(panneau(page).getByLabel("Heure de début")).toHaveValue("13:00");
  });

  test("critères 4 et 5 : « Replacer les activités de Lyon » → appliqué, compteur → Annuler", async ({ page }) => {
    await simuler(page, {
      suggestions: {},
      replacement: { applique: true, apres: APRES_REPLACEMENT, message: MESSAGE_REPLACEMENT },
    });
    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_LYON}` }).click();

    await panneau(page).getByRole("button", { name: "Replacer les activités de Lyon" }).click();

    await expect(statut(page)).toHaveText(
      `${MESSAGE_REPLACEMENT}. Violations : 4 → 3 (−1) — Délais insuffisants : 2 → 1`,
    );
    expect(mock.posts.at(-1)!.url).toBe(
      "/planning/1/simulation/sim-suggestions/equipes/real%3A1/replacer-activites?jour=1",
    );
    await expect(page.getByText("3 violation(s) : 2 bloquantes, 1 avertissement")).toBeVisible();

    await annuler(page).click();

    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
    await expect(page.getByRole("button", { name: MSG_DELAI_LYON, exact: true })).toBeVisible();
    await expect(annuler(page)).toHaveCount(0);
  });

  test("replacement sans amélioration : message seul, simulation inchangée, rien à annuler", async ({ page }) => {
    const message = "Aucune place n'améliore la situation de Lyon le J1 : simulation inchangée.";
    await simuler(page, { suggestions: {}, replacement: { applique: false, message } });
    await page.getByRole("button", { name: `Corriger : ${MSG_DELAI_LYON}` }).click();

    await panneau(page).getByRole("button", { name: "Replacer les activités de Lyon" }).click();

    await expect(statut(page)).toHaveText(message);
    await expect(page.getByText("4 violation(s) : 2 bloquantes, 2 avertissements")).toBeVisible();
    await expect(annuler(page)).toHaveCount(0);
  });
});
