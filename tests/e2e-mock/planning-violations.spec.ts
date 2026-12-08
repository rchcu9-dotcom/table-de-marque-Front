import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle } from "../mocks/mock-back";
import type { SimulationResult, ViolationPlanning } from "../../src/api/planning";

// Spec docs/specs/planning-violations-3-structurees-et-gantt.md — critères 3, 4 et 5 :
// simulation mockée sur 2 jours, 1 avertissement le J1 et 1 violation bloquante le J2.

const MOCK_PORT = 4000;

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

const MSG_DELAI = "Les Aigles — J1 : Repas (12:00–12:40) puis match n°1 contre Les Loups (13:00) : 20 min d'écart, 45 min exigées (il manque 25 min)";
const MSG_CHEV = "Les Ours — J2 : match n°2 contre Les Lynx (12:00–12:27) chevauche Repas (12:20–13:00) de 7 min";

const match = (numMatch: number, jour: number, e1: [string, string], e2: [string, string], dateHeure: string) => ({
  numMatch,
  jour,
  matchCase: 1,
  equipe1Ref: e1[0],
  equipe1Nom: e1[1],
  equipe2Ref: e2[0],
  equipe2Nom: e2[1],
  dateHeure,
  dureeMin: 27,
  is3v3: false,
  poule: "A",
  phase: "BRASSAGE" as const,
  patinoire: 1,
});

const AIGLES: [string, string] = ["real:1", "Les Aigles"];
const LOUPS: [string, string] = ["real:2", "Les Loups"];
const OURS: [string, string] = ["real:3", "Les Ours"];
const LYNX: [string, string] = ["real:4", "Les Lynx"];

const VIOLATIONS: ViolationPlanning[] = [
  {
    id: "DELAI:real:1:a:1:real:1+m:1",
    type: "DELAI",
    gravite: "avertissement",
    jour: 1,
    equipe: { ref: "real:1", nom: "Les Aigles" },
    elements: [
      { kind: "activite", activiteId: 10, label: "Repas", creneauId: 1, equipeRef: "real:1", debut: "2027-05-29T10:00:00.000Z", fin: "2027-05-29T10:40:00.000Z" },
      { kind: "match", numMatch: 1, debut: "2027-05-29T11:00:00.000Z", fin: "2027-05-29T11:27:00.000Z", patinoire: 1 },
    ],
    exigeMin: 45,
    constateMin: 20,
    manqueMin: 25,
    message: MSG_DELAI,
  },
  {
    id: "CHEVAUCHEMENT:real:3:m:2+a:2:real:3",
    type: "CHEVAUCHEMENT",
    gravite: "bloquante",
    jour: 2,
    equipe: { ref: "real:3", nom: "Les Ours" },
    elements: [
      { kind: "match", numMatch: 2, debut: "2027-05-30T10:00:00.000Z", fin: "2027-05-30T10:27:00.000Z", patinoire: 1 },
      { kind: "activite", activiteId: 10, label: "Repas", creneauId: 2, equipeRef: "real:3", debut: "2027-05-30T10:20:00.000Z", fin: "2027-05-30T11:00:00.000Z" },
    ],
    exigeMin: null,
    constateMin: 7,
    manqueMin: 7,
    message: MSG_CHEV,
  },
];

const SIMULATION: Partial<SimulationResult> = {
  id: "sim-violations",
  equipes: [AIGLES, LOUPS, OURS, LYNX].map(([ref, nom], i) => ({ ref, nom, fictive: false, equipeId: i + 1 })),
  matches: [
    match(1, 1, AIGLES, LOUPS, "2027-05-29T11:00:00.000Z"),
    match(2, 2, OURS, LYNX, "2027-05-30T10:00:00.000Z"),
    // Non concerné par une violation : doit être atténué quand la violation du J2 est sélectionnée.
    match(3, 2, AIGLES, LOUPS, "2027-05-30T13:00:00.000Z"),
  ],
  activites: [
    { creneauId: 1, activiteId: 10, activiteLabel: "Repas", equipeRef: "real:1", equipeNom: "Les Aigles", debut: "2027-05-29T10:00:00.000Z", fin: "2027-05-29T10:40:00.000Z" },
    { creneauId: 2, activiteId: 10, activiteLabel: "Repas", equipeRef: "real:3", equipeNom: "Les Ours", debut: "2027-05-30T10:20:00.000Z", fin: "2027-05-30T11:00:00.000Z" },
  ],
  surfacages: [],
  violations: VIOLATIONS.map((v) => v.message),
  violationsDetail: VIOLATIONS,
};

test.describe("Violations du planning — groupes, sélection et Gantt", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function simuler(page: Page) {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: "INSCRIPTIONS_OUVERTES", simulation: SIMULATION });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/planning/simulation");
    await page.getByRole("button", { name: "Simuler" }).click();
    await expect(page.getByText("2 violation(s) : 1 bloquante, 1 avertissement")).toBeVisible();
  }

  const gantt = (page: Page) => page.getByRole("img", { name: "Gantt du planning simulé" });
  const jour = (page: Page, n: number) =>
    page.getByRole("group", { name: "Jour affiché" }).getByRole("button", { name: new RegExp(`^J${n}`) });

  test("bandeau : groupes par type avec compteur, bloquants d'abord", async ({ page }) => {
    await simuler(page);
    const groupes = page.locator("section[data-type]");
    await expect(groupes).toHaveCount(2);
    await expect(groupes.nth(0)).toHaveAttribute("data-type", "CHEVAUCHEMENT");
    await expect(groupes.nth(1)).toHaveAttribute("data-type", "DELAI");
    await expect(page.getByRole("button", { name: /Chevauchements \(1\)/ })).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: /Délais insuffisants \(1\)/ })).toBeVisible();
    await expect(page.getByRole("button", { name: MSG_CHEV, exact: true })).toHaveAttribute("data-gravite", "bloquante");
    await expect(page.getByRole("button", { name: MSG_DELAI, exact: true })).toHaveAttribute("data-gravite", "avertissement");
  });

  test("clic sur la violation du J2 : Gantt sur J2, barres concernées surlignées ; Échap annule", async ({ page }) => {
    await simuler(page);
    await expect(jour(page, 1)).toHaveAttribute("aria-pressed", "true");

    const ligne = page.getByRole("button", { name: MSG_CHEV, exact: true });
    await ligne.click();
    await expect(ligne).toHaveAttribute("aria-pressed", "true");
    await expect(jour(page, 2)).toHaveAttribute("aria-pressed", "true");

    const surlignees = gantt(page).locator("rect[data-surbrillance='true']");
    // Match 2 : glace + 2 équipes ; repas des Ours.
    await expect(surlignees).toHaveCount(4);
    const cles = await surlignees.evaluateAll((els) => els.map((e) => e.getAttribute("data-cle")).sort());
    expect(cles).toEqual(["a:2:real:3", "m:2", "m:2", "m:2"]);
    // Le reste est atténué : les 3 barres du match 3 (glace + 2 équipes).
    const attenuees = gantt(page).locator("rect[opacity='0.3']");
    await expect(attenuees).toHaveCount(3);
    expect(await attenuees.evaluateAll((els) => els.map((e) => e.getAttribute("data-cle")))).toEqual(["m:3", "m:3", "m:3"]);

    await page.keyboard.press("Escape");
    await expect(ligne).toHaveAttribute("aria-pressed", "false");
    await expect(gantt(page).locator("rect[data-surbrillance]")).toHaveCount(0);
    await expect(gantt(page).locator("rect[opacity='0.3']")).toHaveCount(0);
  });

  test("second clic désélectionne ; la violation du J1 ramène le Gantt sur J1", async ({ page }) => {
    await simuler(page);
    await page.getByRole("button", { name: MSG_CHEV, exact: true }).click();
    await expect(jour(page, 2)).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: MSG_DELAI, exact: true }).click();
    await expect(jour(page, 1)).toHaveAttribute("aria-pressed", "true");
    const cles = await gantt(page)
      .locator("rect[data-surbrillance='true']")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-cle")).sort());
    expect(cles).toEqual(["a:1:real:1", "m:1", "m:1", "m:1"]);

    await page.getByRole("button", { name: MSG_DELAI, exact: true }).click();
    await expect(gantt(page).locator("rect[data-surbrillance]")).toHaveCount(0);
  });

  test("marqueurs : ambre sur les barres du J1, rouge sur celles du J2, infobulle avec le message", async ({ page }) => {
    await simuler(page);
    const marqueesJ1 = gantt(page).locator("rect[data-violation='avertissement']");
    await expect(marqueesJ1).toHaveCount(4);
    await expect(gantt(page).locator("circle[data-marqueur='avertissement']")).toHaveCount(4);
    await expect(gantt(page).locator("rect[data-cle='a:1:real:1'] title")).toHaveText(
      // Heure de début locale (fuseau du navigateur, non fixé) entre libellé et violations.
      new RegExp(`^Repas\\nDébut : \\d{2}:\\d{2}\\n⚠ ${MSG_DELAI.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
    );

    await jour(page, 2).click();
    await expect(gantt(page).locator("rect[data-violation='bloquante']")).toHaveCount(4);
    await expect(gantt(page).locator("circle[data-marqueur='bloquante']")).toHaveCount(4);
    await expect(gantt(page).locator("rect[data-violation='avertissement']")).toHaveCount(0);
  });
});

// Passe UX 2026-12-06, lot B (spec planning-repas-j2-conflits-phases-finales R1) : le repas d'une
// équipe de poule A peut tomber pendant un match de classement encore à placeholder.
test.describe("Violations du planning — conflit possible selon classement", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  const MSG_CONFLIT =
    "Les Ours — J2 : Repas (12:40–13:20) peut tomber pendant un match selon le classement : match n°113 (12:28), match n°114 (13:01)";
  const PLACE = (rang: number): [string, string] => [`placeholder:groupe-1-rang-${rang}`, `${rang}e Poule A`];
  const CONFLIT: ViolationPlanning = {
    id: "CONFLIT_POSSIBLE:real:3:a:3:real:3",
    type: "CONFLIT_POSSIBLE",
    gravite: "avertissement",
    jour: 2,
    equipe: { ref: "real:3", nom: "Les Ours" },
    elements: [
      { kind: "activite", activiteId: 10, label: "Repas", creneauId: 3, equipeRef: "real:3", debut: "2027-05-30T10:40:00.000Z", fin: "2027-05-30T11:20:00.000Z" },
      { kind: "match", numMatch: 113, debut: "2027-05-30T10:28:00.000Z", fin: "2027-05-30T11:01:00.000Z", patinoire: 1 },
      { kind: "match", numMatch: 114, debut: "2027-05-30T11:01:00.000Z", fin: "2027-05-30T11:34:00.000Z", patinoire: 1 },
    ],
    exigeMin: null,
    constateMin: 21,
    manqueMin: null,
    message: MSG_CONFLIT,
  };
  const SIMULATION_CONFLIT: Partial<SimulationResult> = {
    ...SIMULATION,
    id: "sim-conflit",
    matches: [
      match(1, 1, AIGLES, LOUPS, "2027-05-29T11:00:00.000Z"),
      match(113, 2, PLACE(3), PLACE(4), "2027-05-30T10:28:00.000Z"),
      match(114, 2, PLACE(5), PLACE(6), "2027-05-30T11:01:00.000Z"),
    ],
    activites: [
      SIMULATION.activites![0],
      { creneauId: 3, activiteId: 10, activiteLabel: "Repas", equipeRef: "real:3", equipeNom: "Les Ours", debut: "2027-05-30T10:40:00.000Z", fin: "2027-05-30T11:20:00.000Z" },
    ],
    violations: [MSG_DELAI, MSG_CONFLIT],
    violationsDetail: [VIOLATIONS[0], CONFLIT],
  };

  test("groupe « Conflits possibles selon classement » en avertissement, après les délais ; clic → Gantt sur J2", async ({ page }) => {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: "INSCRIPTIONS_OUVERTES", simulation: SIMULATION_CONFLIT });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/planning/simulation");
    await page.getByRole("button", { name: "Simuler" }).click();

    const groupes = page.locator("section[data-type]");
    await expect(groupes).toHaveCount(2);
    await expect(groupes.nth(0)).toHaveAttribute("data-type", "DELAI");
    await expect(groupes.nth(1)).toHaveAttribute("data-type", "CONFLIT_POSSIBLE");
    const entete = page.getByRole("button", { name: /Conflits possibles selon classement \(1\)/ });
    await expect(entete).toBeVisible();
    if ((await entete.getAttribute("aria-expanded")) === "false") await entete.click();

    const ligne = page.getByRole("button", { name: MSG_CONFLIT, exact: true });
    await expect(ligne).toHaveAttribute("data-gravite", "avertissement");
    await expect(page.locator("[data-gravite='bloquante']")).toHaveCount(0);

    await ligne.click();
    await expect(jour(page, 2)).toHaveAttribute("aria-pressed", "true");
    const cles = await gantt(page)
      .locator("rect[data-surbrillance='true']")
      .evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("data-cle")))].sort());
    expect(cles).toEqual(["a:3:real:3", "m:113", "m:114"]);
  });

  const gantt = (page: Page) => page.getByRole("img", { name: "Gantt du planning simulé" });
  const jour = (page: Page, n: number) =>
    page.getByRole("group", { name: "Jour affiché" }).getByRole("button", { name: new RegExp(`^J${n}`) });
});
