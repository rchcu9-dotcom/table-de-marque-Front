import { test, expect, type Page, type Browser } from "@playwright/test";
import { startMockTdm, TOKEN_TDM, type MockTdm } from "../mocks/mock-tdm";

// docs/specs/tdm-appel-equipes-et-preparation.md — critères 1, 2 et 3.
// Depuis la feature 2, la préparation vit dans l'écran opérateur : la page s'ouvre
// directement sur le prochain match (N°29 de l'agenda 2027 du faux back).

const MOCK_PORT = 4000;

async function ouvrirPoste(page: Page) {
  await page.addInitScript((token) => localStorage.setItem("auth_token", token), TOKEN_TDM);
  await page.goto("/table-de-marque");
  await expect(page.getByTestId("ecran-operateur")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("preparation-29")).toBeVisible();
}

async function nouveauPoste(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await ouvrirPoste(page);
  return { context, page };
}

/** Encart « Préparation » du match : les boutons d'appel y sont uniques. */
const encart = (page: Page, n = 29) => page.getByTestId(`preparation-${n}`);

/**
 * Case contrôlée par l'état serveur (pas de mise à jour optimiste) : elle ne se
 * coche qu'au retour du PATCH, d'où click() + attente plutôt que check().
 */
async function cocher(page: Page, nom: string) {
  const caseACocher = encart(page).getByRole("checkbox", { name: nom });
  await caseACocher.click();
  await expect(caseACocher).toBeChecked();
}

test.describe("Table de marque — appel des équipes et préparation", () => {
  let mock: MockTdm;

  test.beforeEach(async () => {
    mock = await startMockTdm(MOCK_PORT);
  });

  test.afterEach(async () => {
    await mock.close();
  });

  test("parcours complet : appeler A, appeler B, feuilles, arbitres, puis ouvrir le match (critère 3)", async ({ page }) => {
    await ouvrirPoste(page);
    await expect(page.getByTestId("preparation-compteur")).toHaveText("0/4");
    await expect(page.getByTestId("preparation-incomplete")).toHaveText("Préparation incomplète");
    await expect(page.getByRole("button", { name: "Lancer l'annonce" })).toHaveCount(0);

    await encart(page).getByRole("button", { name: "Appeler l'équipe Rennes au vestiaire" }).click();
    const appelA = encart(page).getByTestId("appel-equipe-29-1");
    await expect(appelA).toHaveAttribute("data-etat", "appelee");
    await expect(appelA).toContainText(/Appelée \d{2}:\d{2}/);

    await encart(page).getByRole("button", { name: "Appeler l'équipe Nantes au vestiaire" }).click();
    await expect(encart(page).getByTestId("appel-equipe-29-2")).toHaveAttribute("data-etat", "appelee");

    await cocher(page, "Feuilles de match vérifiées");
    await cocher(page, "Arbitres présents");
    await expect(page.getByTestId("preparation-compteur")).toHaveText("4/4");
    await expect(page.getByTestId("preparation-incomplete")).toHaveCount(0);

    // Les autres emplacements de l'appel (grande carte, fil) suivent le même état.
    await expect(page.getByTestId("prochain-match-29").getByTestId("appel-equipe-29-1")).toHaveAttribute("data-etat", "appelee");

    await page.getByRole("button", { name: "Ouvrir le match" }).click();

    // Mode « En direct » : chrono à 0, bouton Démarrer, plus d'encart Préparation.
    await expect(page.getByTestId("ecran-operateur")).toHaveAttribute("data-mode", "en-direct");
    await expect(page.getByRole("button", { name: "Démarrer" })).toBeVisible();
    await expect(page.getByTestId("chrono")).toHaveText("00:00");
    await expect(encart(page)).toHaveCount(0);
    expect(mock.etat(29)).toBe("ANNONCE");

    expect(mock.appels.map((a) => [a.methode, a.corps])).toEqual([
      ["PATCH", { equipe1Appelee: true }],
      ["PATCH", { equipe2Appelee: true }],
      ["PATCH", { feuillesVerifiees: true }],
      ["PATCH", { arbitresPresents: true }],
      ["POST", undefined],
    ]);
    for (const a of mock.appels) expect(a.authorization).toMatch(/^Bearer /);
  });

  test("préparation incomplète : l'ouverture reste possible (non bloquant)", async ({ page }) => {
    await ouvrirPoste(page);
    await encart(page).getByRole("button", { name: "Appeler l'équipe Rennes au vestiaire" }).click();
    await expect(page.getByTestId("preparation-compteur")).toHaveText("1/4");
    await expect(page.getByTestId("preparation-incomplete")).toBeVisible();

    await page.getByRole("button", { name: "Ouvrir le match" }).click();

    await expect(page.getByRole("button", { name: "Démarrer" })).toBeVisible();
    expect(mock.etat(29)).toBe("ANNONCE");
  });

  test("annuler un appel", async ({ page }) => {
    await ouvrirPoste(page);
    await encart(page).getByRole("button", { name: "Appeler l'équipe Rennes au vestiaire" }).click();
    await expect(encart(page).getByTestId("appel-equipe-29-1")).toHaveAttribute("data-etat", "appelee");

    await encart(page).getByRole("button", { name: "Annuler l'appel de l'équipe Rennes" }).click();

    await expect(encart(page).getByTestId("appel-equipe-29-1")).toHaveAttribute("data-etat", "a-appeler");
    await expect(page.getByTestId("preparation-compteur")).toHaveText("0/4");
  });

  test("équipe non résolue (libellé de place) : bouton « Appeler » absent (critère 2)", async ({ page }) => {
    await ouvrirPoste(page);
    await page.getByRole("combobox", { name: "Changer de match" }).selectOption("31");

    await expect(encart(page, 31)).toBeVisible();
    await expect(encart(page, 31).getByTestId("appel-equipe-31-1")).toBeVisible();
    await expect(encart(page, 31).getByTestId("appel-equipe-31-2")).toHaveCount(0);
    await expect(encart(page, 31).getByText("1er Poule A (équipe non connue)")).toBeVisible();
    await expect(encart(page, 31).getByRole("button", { name: /Appeler/ })).toHaveCount(1);
    // Ni sur la grande carte, ni dans le fil.
    await expect(page.getByTestId("prochain-match-31").getByRole("button", { name: /Appeler/ })).toHaveCount(1);
    await expect(page.getByTestId("fil-carte-31").getByRole("button", { name: /Appeler/ })).toHaveCount(1);
  });

  test("un appel fait sur un poste apparaît sur un second poste sans recharger (critère 1)", async ({ browser }) => {
    const poste1 = await nouveauPoste(browser);
    const poste2 = await nouveauPoste(browser);
    try {
      await expect(encart(poste2.page).getByTestId("appel-equipe-29-1")).toHaveAttribute("data-etat", "a-appeler");
      const rechargements: string[] = [];
      poste2.page.on("framenavigated", (f) => {
        if (f === poste2.page.mainFrame()) rechargements.push(f.url());
      });

      await encart(poste1.page).getByRole("button", { name: "Appeler l'équipe Rennes au vestiaire" }).click();
      await cocher(poste1.page, "Arbitres présents");

      const appel2 = encart(poste2.page).getByTestId("appel-equipe-29-1");
      await expect(appel2).toHaveAttribute("data-etat", "appelee", { timeout: 5_000 });
      await expect(appel2).toContainText(/Appelée \d{2}:\d{2}/);
      await expect(encart(poste2.page).getByRole("checkbox", { name: "Arbitres présents" })).toBeChecked();
      await expect(poste2.page.getByTestId("preparation-compteur")).toHaveText("2/4");
      expect(rechargements).toEqual([]);
      // Seul le poste 1 a écrit : le poste 2 a été mis à jour par le flux SSE.
      expect(mock.appels.filter((a) => a.methode === "PATCH")).toHaveLength(2);

      // Et l'ouverture du match depuis le poste 2 bascule aussi le poste 1.
      await poste2.page.getByRole("button", { name: "Ouvrir le match" }).click();
      await expect(poste2.page.getByRole("button", { name: "Démarrer" })).toBeVisible();
      await expect(poste1.page.getByRole("button", { name: "Démarrer" })).toBeVisible({ timeout: 5_000 });
    } finally {
      await poste1.context.close();
      await poste2.context.close();
    }
  });
});
