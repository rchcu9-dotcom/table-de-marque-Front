import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/challenge-saisie-j1-ateliers-gardiens.md — saisie J1 des ateliers gardiens en parallèle
// (gammes chronométrées et vitesse sur la piste, chronos ⏱ Départ / ■ Stop).
// Faux back : équipe Rennes (taEquipeId 10) avec les gardiens n°1 (id 1) et n°30 (id 30).
// L'horloge de la page est pilotée (page.clock) : les chronos s'appuient sur performance.now().

const MOCK_PORT = 4000;

async function ouvrirChallenge(page: Page) {
  await page.clock.install();
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque?onglet=challenge");
  await expect(page.getByTestId("ecran-challenge")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("challenge-choix-equipe").selectOption("10");
  await expect(page.getByTestId("fiche-gardien-1")).toBeVisible();
  await expect(page.getByTestId("fiche-gardien-30")).toBeVisible();
}

const toggle = (page: Page, id: string) => page.getByTestId(`chrono-toggle-${id}`).click();
const champ = (page: Page, id: string) => page.getByTestId(`chrono-champ-${id}`);
const enregistrer = (page: Page, id: string) => page.getByTestId(`chrono-enregistrer-${id}`).click();
/** Valeur affichée (« 21,34 ») → centièmes. */
const centiemes = (v: string) => Math.round(Number(v.replace(",", ".")) * 100);

test.describe("Challenge — saisie J1 des ateliers gardiens", () => {
  let mock: MockTdm;

  test.afterEach(async () => {
    await mock.close();
  });

  test("critère 1 : deux gardiens chronométrés en même temps sur deux ateliers → 4 temps justes et enregistrés", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
    await ouvrirChallenge(page);
    await expect(page.getByTestId("fiche-gardien-statut-1")).toHaveText("à passer");

    // Départs décalés, puis arrêts dans un autre ordre.
    await toggle(page, "1-gardien_gammes"); // t = 0
    await page.clock.fastForward(400);
    await toggle(page, "30-gardien_vitesse"); // t = 0,4
    await page.clock.fastForward(850);
    await toggle(page, "1-gardien_vitesse"); // t = 1,25
    await page.clock.fastForward(750);
    await toggle(page, "30-gardien_gammes"); // t = 2
    await page.clock.fastForward(5_000);
    // Pendant la course, le temps défile dans les champs.
    await expect(champ(page, "1-gardien_gammes")).not.toHaveValue("");
    await expect(page.getByTestId("chrono-toggle-1-gardien_gammes")).toHaveText("■ Stop");
    await page.clock.fastForward(6_670);
    await toggle(page, "30-gardien_vitesse"); // ≈ 13,27
    await page.clock.fastForward(560);
    await toggle(page, "1-gardien_vitesse"); // ≈ 12,98
    await page.clock.fastForward(7_110);
    await toggle(page, "1-gardien_gammes"); // ≈ 21,34
    await page.clock.fastForward(4_710);
    await toggle(page, "30-gardien_gammes"); // ≈ 24,05

    const attendus: Record<string, number> = {
      "1-gardien_gammes": 21_340,
      "1-gardien_vitesse": 12_980,
      "30-gardien_gammes": 24_050,
      "30-gardien_vitesse": 13_270,
    };
    // Au Stop, chaque temps reste affiché pour vérification, même si l'horloge avance.
    const affiches: Record<string, string> = {};
    for (const id of Object.keys(attendus)) affiches[id] = await champ(page, id).inputValue();
    await page.clock.fastForward(3_000);
    for (const id of Object.keys(attendus)) await expect(champ(page, id)).toHaveValue(affiches[id]);

    for (const id of Object.keys(attendus)) await enregistrer(page, id);

    await expect(page.getByTestId("fiche-gardien-statut-1")).toHaveText("2 ateliers saisis");
    await expect(page.getByTestId("fiche-gardien-statut-30")).toHaveText("2 ateliers saisis");
    expect(mock.challenge.ecritures.filter((e) => e.url.includes("/ateliers/"))).toHaveLength(4);
    for (const [id, attendu] of Object.entries(attendus)) {
      const [joueur, atelier] = id.split("-") as [string, "gardien_gammes" | "gardien_vitesse"];
      const t = mock.challenge.temps(Number(joueur), atelier)!;
      // Le temps enregistré est exactement celui affiché au Stop (au centième près)…
      expect(Math.floor(t / 10), id).toBe(centiemes(affiches[id]));
      // … et juste : seule la durée réelle des clics s'ajoute aux écarts pilotés.
      expect(t, id).toBeGreaterThanOrEqual(attendu);
      expect(t, id).toBeLessThan(attendu + 1_500);
    }
    const corps = mock.challenge.ecritures.map((e) => e.corps.source);
    expect(corps).toEqual(["CHRONO", "CHRONO", "CHRONO", "CHRONO"]);
    await expect(page.getByTestId("gardiens-passage-complet")).toHaveAttribute("data-complet", "true");
  });

  test("critère 2 : passage complet seulement si chaque gardien a ses 2 temps ou est absent", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
    await ouvrirChallenge(page);
    const indicateur = page.getByTestId("gardiens-passage-complet");
    await expect(indicateur).toHaveAttribute("data-complet", "false");

    await page.getByTestId("fiche-gardien-absent-30").click();
    await expect(page.getByTestId("fiche-gardien-statut-30")).toHaveText("absent");
    await expect(indicateur).toHaveAttribute("data-complet", "false");

    await toggle(page, "1-gardien_gammes");
    await page.clock.fastForward(20_000);
    await toggle(page, "1-gardien_gammes");
    await enregistrer(page, "1-gardien_gammes");
    await expect(page.getByTestId("fiche-gardien-statut-1")).toHaveText("1 atelier sur 2");
    await expect(indicateur).toHaveAttribute("data-complet", "false");

    await toggle(page, "1-gardien_vitesse");
    await page.clock.fastForward(13_000);
    await toggle(page, "1-gardien_vitesse");
    await enregistrer(page, "1-gardien_vitesse");
    await expect(page.getByTestId("fiche-gardien-statut-1")).toHaveText("2 ateliers saisis");
    await expect(indicateur).toHaveAttribute("data-complet", "true");

    // « Le faire passer » remet le gardien absent dans la file : plus complet.
    await page.getByTestId("fiche-gardien-faire-passer-30").click();
    await expect(page.getByTestId("fiche-gardien-statut-30")).toHaveText("à passer");
    await expect(indicateur).toHaveAttribute("data-complet", "false");
  });

  test("repassage : le dernier temps remplace le précédent, correction manuelle possible", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
    await ouvrirChallenge(page);

    await toggle(page, "1-gardien_vitesse");
    await page.clock.fastForward(15_000);
    await toggle(page, "1-gardien_vitesse");
    await enregistrer(page, "1-gardien_vitesse");
    await expect(page.getByTestId("chrono-toggle-1-gardien_vitesse")).toHaveText("⏱ Repasser");

    await toggle(page, "1-gardien_vitesse");
    await page.clock.fastForward(14_000);
    await toggle(page, "1-gardien_vitesse");
    await champ(page, "1-gardien_vitesse").fill("13,66");
    await enregistrer(page, "1-gardien_vitesse");

    await expect(champ(page, "1-gardien_vitesse")).toHaveValue("13,66");
    expect(mock.challenge.temps(1, "gardien_vitesse")).toBe(13_660);
    expect(mock.challenge.ecritures.at(-1)!.corps).toEqual({ tempsMs: 13_660, source: "MANUEL" });
  });

  test("un chrono continue de tourner pendant que l'opérateur passe sur l'onglet Matchs", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
    await ouvrirChallenge(page);

    await toggle(page, "30-gardien_gammes");
    await page.clock.fastForward(5_000);
    await page.getByTestId("onglet-tdm-matchs").click();
    await expect(page.getByTestId("ecran-operateur")).toBeVisible({ timeout: 15_000 });
    await page.clock.fastForward(10_000);
    await page.getByTestId("onglet-tdm-challenge").click();
    await page.getByTestId("challenge-choix-equipe").selectOption("10");

    await expect(page.getByTestId("chrono-toggle-30-gardien_gammes")).toHaveText("■ Stop");
    await toggle(page, "30-gardien_gammes");
    const v = centiemes(await champ(page, "30-gardien_gammes").inputValue());
    expect(v).toBeGreaterThanOrEqual(1_500);
    expect(v).toBeLessThan(1_700);
  });

  test("temps hors des valeurs plausibles : refusé avec « Vérifie la saisie », rien n'est envoyé", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE" });
    await ouvrirChallenge(page);

    await toggle(page, "1-gardien_gammes");
    await page.clock.fastForward(3_000);
    await toggle(page, "1-gardien_gammes");
    await enregistrer(page, "1-gardien_gammes");
    await expect(page.getByTestId("chrono-1-gardien_gammes").getByRole("alert")).toHaveText(
      "Vérifie la saisie (entre 8 et 90 s).",
    );
    expect(mock.challenge.ecritures).toHaveLength(0);
  });

  test("tournoi non démarré : saisie fermée, chronos désactivés", async ({ page }) => {
    mock = await startMockTdm(MOCK_PORT, { role: "ORGANISATEUR", etape: "INSCRIPTIONS_CLOTUREES" });
    await ouvrirChallenge(page);
    await expect(page.getByTestId("challenge-saisie-fermee")).toBeVisible();
    await expect(page.getByTestId("chrono-toggle-1-gardien_gammes")).toBeDisabled();
    await expect(page.getByTestId("fiche-gardien-absent-1")).toBeDisabled();
  });
});
