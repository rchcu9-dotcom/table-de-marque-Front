import { test, expect, type Page } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";
import { joueursChampParDefaut } from "../mocks/mock-challenge-saisie-joueurs";

// docs/specs/challenge-saisie-j1-ateliers-joueurs.md — saisie J1 des ateliers joueurs : passage par
// équipe et par numéro, vitesse, tir, glisse & crosse, annulation 8 s, « Terminer le passage ».
// Faux back : Rennes (10, en cours) avec les joueurs n°4 Zoé (102), n°7 Max (103), n°12 Léo (101)
// et les gardiens n°1 et n°30 ; Brest (11) avec n°9 Lou (201).

const MOCK_PORT = 4000;

async function ouvrir(page: Page) {
  await page.clock.install();
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque?onglet=challenge");
  await expect(page.getByTestId("ecran-challenge")).toBeVisible({ timeout: 15_000 });
  // L'équipe en cours du fil est ouverte d'office.
  await expect(page.getByTestId("joueur-en-piste")).toContainText("#4 Zoé DURAND");
}

const enPiste = (page: Page) => page.getByTestId("joueur-en-piste");
/** Départ, Stop, puis temps corrigé à la main (MANUEL) et Enregistrer. */
async function saisirTemps(page: Page, id: string, valeur: string) {
  await page.getByTestId(`chrono-toggle-${id}`).click();
  await page.clock.fastForward(1_000);
  await page.getByTestId(`chrono-toggle-${id}`).click();
  await page.getByTestId(`chrono-champ-${id}`).fill(valeur);
  await page.getByTestId(`chrono-enregistrer-${id}`).click();
}

test.describe("Challenge — saisie J1 des ateliers joueurs", () => {
  let mock: MockTdm;

  test.beforeEach(async () => {
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE", challenge: { joueurs: joueursChampParDefaut() } });
  });
  test.afterEach(async () => {
    await mock.close();
  });

  test("critère 1 : ordre par numéro, temps au chrono, et le joueur suivant passe en piste sans le choisir", async ({ page }) => {
    await ouvrir(page);
    await expect(page.getByTestId("fil-equipes")).toBeVisible();
    await expect(page.getByTestId("carte-fil-10")).toHaveAttribute("data-statut", "EN_COURS");
    await expect(page.getByTestId("etape-vitesse")).toHaveAttribute("aria-current", "step");
    await expect(page.getByTestId("joueur-suivant")).toHaveText("Suivant : #7 Max PETIT");

    await page.getByTestId("chrono-toggle-102-vitesse").click();
    await page.clock.fastForward(14_660);
    await page.getByTestId("chrono-toggle-102-vitesse").click();
    const affiche = await page.getByTestId("chrono-champ-102-vitesse").inputValue();
    await page.getByTestId("chrono-enregistrer-102-vitesse").click();

    await expect(page.getByTestId("bandeau-annulation")).toContainText(`Enregistré : #4 Zoé DURAND · Vitesse : ${affiche} s`);
    await expect(enPiste(page)).toContainText("#7 Max PETIT");
    await expect(page.getByTestId("joueur-suivant")).toHaveText("Suivant : #12 Léo MARTIN");
    const t = mock.challenge.joueurs!.resultat(102, "vitesse")!.tempsMs!;
    // Affichage aux centièmes tronqués (formatSecondes) : le temps envoyé est exactement celui du Stop.
    expect(Math.floor(t / 10)).toBe(Math.round(Number(affiche.replace(",", ".")) * 100));
    expect(t).toBeGreaterThanOrEqual(14_660);
    expect(t).toBeLessThan(15_500);
    await expect(page.getByTestId("ligne-passage-102")).toContainText(`${affiche} s`);

    // Un absent est sauté ; « Le faire passer » le remet à sa place.
    await page.getByTestId("joueur-absent").click();
    await expect(enPiste(page)).toContainText("#12 Léo MARTIN");
    await expect(page.getByTestId("ligne-passage-103")).toContainText("absent");
    await page.getByTestId("faire-passer-103").click();
    await expect(enPiste(page)).toContainText("#7 Max PETIT");
    await expect(page.getByTestId("etape-vitesse")).toHaveText("1. Vitesse (2)");
  });

  test("tir et glisse ; critère 2 : passer la pénalité porte de 5 à 3 s recalcule le résultat retenu", async ({ page }) => {
    await ouvrir(page);
    await page.getByTestId("etape-tir").click();
    await page.getByTestId("tir-1-0").click();
    await page.getByTestId("tir-2-3").click();
    await page.getByTestId("tir-3-2").click();
    await expect(page.getByTestId("tir-total")).toHaveText("Total : 5 pts");
    await page.getByTestId("tir-enregistrer").click();
    await expect(page.getByTestId("bandeau-annulation")).toContainText("#4 Zoé DURAND · Tir : 0 + 3 + 2 = 5 pts");
    expect(mock.challenge.joueurs!.resultat(102, "tir")).toEqual({ tirs: [0, 3, 2] });
    await expect(page.getByTestId("classement-provisoire-tir")).toContainText("Zoé DURAND · Rennes");

    await page.getByTestId("etape-glisse").click();
    await page.getByTestId("portes-plus").click();
    await page.getByTestId("portes-plus").click();
    await saisirTemps(page, "102-glisse", "18,20");
    await expect(page.getByTestId("bandeau-annulation")).toContainText("Glisse & crosse : 18,20 + 2 × 5 s = 28,20");
    expect(mock.challenge.joueurs!.resultat(102, "glisse")).toEqual({ tempsMs: 18_200, portes: 2 });
    await expect(page.getByTestId("ligne-passage-102")).toContainText("28,20 s");

    await page.getByTestId("challenge-parametres").click();
    await expect(page.getByTestId("penalite-porte")).toHaveValue("5");
    await page.getByTestId("penalite-porte").fill("3");
    await page.getByTestId("parametres-enregistrer").click();
    await expect(page.getByTestId("parametres-challenge")).toBeHidden();
    expect(mock.challenge.joueurs!.penalitePorteS()).toBe(3);
    await expect(page.getByTestId("ligne-passage-102")).toContainText("24,20 s");
    await expect(page.getByTestId("classement-provisoire-glisse")).toContainText("24,20 s");
  });

  test("critère 3 : repasser en vitesse remplace le temps ; « Annuler » (8 s) restaure le précédent", async ({ page }) => {
    await ouvrir(page);
    await saisirTemps(page, "102-vitesse", "14,00");
    await expect(enPiste(page)).toContainText("#7 Max PETIT");

    await page.getByTestId("ligne-passage-102").click();
    await expect(enPiste(page)).toContainText("Repasser / corriger");
    await expect(enPiste(page)).toContainText("#4 Zoé DURAND");
    await expect(page.getByTestId("chrono-toggle-102-vitesse")).toHaveText("⏱ Repasser");
    await saisirTemps(page, "102-vitesse", "16,50");
    expect(mock.challenge.joueurs!.resultat(102, "vitesse")).toEqual({ tempsMs: 16_500 });
    // Fin du mode correction : retour au joueur en piste.
    await expect(enPiste(page)).toContainText("#7 Max PETIT");
    await expect(page.getByTestId("ligne-passage-102")).toContainText("16,50 s");

    await page.getByTestId("bandeau-annuler").click();
    await expect(page.getByTestId("bandeau-annulation")).toBeHidden();
    await expect(page.getByTestId("ligne-passage-102")).toContainText("14,00 s");
    expect(mock.challenge.joueurs!.resultat(102, "vitesse")).toEqual({ tempsMs: 14_000 });
  });

  test("le bandeau « Annuler » disparaît après 8 s", async ({ page }) => {
    await ouvrir(page);
    await saisirTemps(page, "102-vitesse", "14,00");
    await expect(page.getByTestId("bandeau-annuler")).toContainText("Annuler (8 s)");
    await page.clock.fastForward(8_500);
    await expect(page.getByTestId("bandeau-annulation")).toBeHidden();
  });

  test("critère 4 : « Terminer le passage » impossible tant qu'un joueur n'est pas passé ; ensuite l'équipe suivante est en cours", async ({ page }) => {
    await ouvrir(page);
    await expect(page.getByTestId("terminer-10")).toBeDisabled();
    await expect(page.getByTestId("fil-manquants")).toHaveText("Joueurs à passer : n° 4, 7, 12 · Gardiens à passer : n° 1, 30");

    // 3 joueurs × 3 ateliers marqués absents : l'atelier suivant est proposé de lui-même.
    for (const atelier of ["Vitesse", "Tir", "Glisse"]) {
      for (let i = 0; i < 3; i++) {
        await expect(page.getByTestId("joueur-absent")).toBeVisible();
        await page.getByTestId("joueur-absent").click();
      }
      if (atelier !== "Glisse") await expect(page.getByTestId("etape-vitesse")).toContainText("✓");
    }
    await expect(page.getByTestId("joueur-en-piste-vide")).toBeVisible();
    await expect(page.getByTestId("fil-manquants")).toHaveText("Gardiens à passer : n° 1, 30");
    await page.getByTestId("fiche-gardien-absent-1").click();
    await page.getByTestId("fiche-gardien-absent-30").click();

    await expect(page.getByTestId("terminer-10")).toBeEnabled();
    await page.getByTestId("terminer-10").click();
    await expect(page.getByTestId("carte-fil-10")).toHaveAttribute("data-statut", "TERMINEE");
    await expect(page.getByTestId("carte-fil-11")).toHaveAttribute("data-statut", "EN_COURS");
    await expect(enPiste(page)).toContainText("#9 Lou BERNARD");
    expect(mock.challenge.joueurs!.terminees()).toEqual([10]);
  });

  test("« Appeler au challenge » sur l'équipe suivante", async ({ page }) => {
    await ouvrir(page);
    await page.getByTestId("appeler-11").click();
    await expect(page.getByTestId("carte-fil-11")).toHaveAttribute("data-statut", "APPELEE");
    await expect(page.getByTestId("appeler-11")).toBeHidden();
  });

  test("critère 5 : saisie hors bornes ou incomplète refusée, rien n'est envoyé", async ({ page }) => {
    await ouvrir(page);
    await saisirTemps(page, "102-vitesse", "3,00");
    await expect(page.getByRole("alert")).toHaveText("Vérifie la saisie (entre 8 et 60 s).");
    await page.getByTestId("chrono-champ-102-vitesse").fill("abc");
    await page.getByTestId("chrono-enregistrer-102-vitesse").click();
    await expect(page.getByRole("alert")).toHaveText("Temps attendu en secondes, par exemple 14,66.");

    await page.getByTestId("etape-tir").click();
    await page.getByTestId("tir-1-1").click();
    await page.getByTestId("tir-enregistrer").click();
    await expect(page.getByRole("alert")).toHaveText("Les 3 tirs doivent être notés (0, 1, 2 ou 3).");
    expect(mock.challenge.joueurs!.ecritures).toEqual([]);
  });

  test("tournoi non démarré : saisie fermée", async ({ page }) => {
    await mock.close();
    mock = await startMockTdm(MOCK_PORT, { role: "TABLE_DE_MARQUE", etape: "INSCRIPTIONS_CLOTUREES", challenge: { joueurs: joueursChampParDefaut() } });
    await ouvrir(page);
    await expect(page.getByTestId("challenge-saisie-fermee")).toBeVisible();
    await expect(page.getByTestId("chrono-toggle-102-vitesse")).toBeDisabled();
    await expect(page.getByTestId("joueur-absent")).toBeDisabled();
  });
});
