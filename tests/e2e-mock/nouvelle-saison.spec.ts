import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle } from "../mocks/mock-back";

// Spec docs/specs/planning-confirmation-garde-fou-changement-saison.md — critères 1, 2 et 3
// (parcours de l'assistant « Préparer la nouvelle saison » contre un back simulé).

const MOCK_PORT = 4000;

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

test.describe("Garde-fou de confirmation et bascule de saison", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function connecter(page: Page, etape = "CLOTUREE") {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: etape, saison: true });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
  }

  test("critère 1 : confirmer avec les TA_* 2026 est refusé, avec un renvoi vers l'assistant", async ({ page }) => {
    await connecter(page);
    await page.goto("/admin/planning/simulation");

    const bandeau = page.getByRole("alert", { name: "Garde-fou de saison" });
    await expect(bandeau).toContainText("78 match(s) d'une autre saison");

    await page.getByRole("button", { name: "Simuler" }).click();
    await page.getByRole("button", { name: /^Confirmer/ }).click();
    await expect(bandeau).toContainText("Préparer la nouvelle saison");
    expect(mock.posts.some((p) => p.url === "/planning/1/confirmer")).toBe(true);
    expect(mock.getStatutBascule()).toBeNull();

    await bandeau.getByRole("link", { name: /Préparer la nouvelle saison/ }).click();
    await expect(page).toHaveURL(/\/admin\/nouvelle-saison$/);
    await expect(page.getByRole("heading", { name: "Préparer la nouvelle saison" })).toBeVisible();
  });

  test("critères 2 et 3 : dump téléchargé, purge après « PURGER », équipes synchronisées, planning confirmé", async ({ page }) => {
    await connecter(page);
    await page.goto("/admin/nouvelle-saison");

    // Étape 1 : dump, téléchargement automatique du fichier stocké.
    const telechargement = page.waitForEvent("download");
    await page.getByRole("button", { name: "Faire le dump" }).click();
    expect((await telechargement).suggestedFilename()).toBe("dump-ta-2026-bascule.json");
    await expect(page.getByLabel("Dump conservé")).toContainText("ab".repeat(32));

    // Reprise après rechargement : l'étape vient du serveur.
    await page.reload();
    await expect(page.getByRole("listitem").filter({ hasText: "Purge de la saison sortante" })).toHaveAttribute(
      "aria-current",
      "step",
    );

    // Étape 2 : purge, bloquée tant que « PURGER » n'est pas saisi.
    const purger = page.getByRole("button", { name: "Purger la saison sortante" });
    await expect(purger).toBeDisabled();
    await expect(page.getByRole("note")).toContainText("n'affichera plus les résultats de la saison sortante");
    // ADR-009 : le journal des événements de match fait partie des tables annoncées.
    await expect(page.getByRole("row", { name: /^Événements de match \d+$/ })).toBeVisible();
    await page.getByLabel(/Saisissez « PURGER »/).fill("PURGER");
    await purger.click();

    // Étape 3 : synchronisation des équipes.
    const synchroniser = page.getByRole("button", { name: "Synchroniser les équipes et les joueurs" });
    await expect(synchroniser).toBeVisible();
    expect(mock.getStatutBascule()).toBe("PURGEE");
    expect(mock.postBodies.find((p) => p.url.endsWith("/purge"))?.body).toEqual({ confirmation: "PURGER" });
    await synchroniser.click();
    await expect(page.getByText("6 créée(s), 6 liée(s), 0 mise(s) à jour, 10 supprimée(s).")).toBeVisible();
    // Spec cloture-1 : les joueurs des dossiers sont synchronisés avec les équipes.
    await expect(page.getByText(/Joueurs : 180 créé\(s\).*total 180\./)).toBeVisible();

    // Étape 4 : simulation (12 équipes réelles, aucune non synchronisée) puis confirmation.
    await expect(page.getByText("confirmation autorisée")).toBeVisible();
    await page.getByRole("button", { name: "Simuler le planning" }).click();
    await expect(page.getByText(/12 équipe\(s\) réelle\(s\), 0 fictive\(s\), 0 non synchronisée\(s\)/)).toBeVisible();
    await page.getByRole("button", { name: "Confirmer le planning" }).click();
    // L'état relu après la confirmation fait passer l'assistant à « Bascule terminée ».
    await expect(page.getByRole("region", { name: "Bascule terminée" })).toBeVisible();
    expect(mock.getStatutBascule()).toBe("TERMINEE");

    // Journal et état final, y compris après rechargement.
    await page.reload();
    await expect(page.getByRole("region", { name: "Bascule terminée" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Journal des bascules" })).toContainText("Terminée");
    await expect(page.getByRole("table", { name: "Journal des bascules" })).toContainText("30 match(s) confirmé(s)");
  });

  test("bascule proposée seulement à l'étape CLOTUREE", async ({ page }) => {
    await connecter(page, "INSCRIPTIONS_OUVERTES");
    await page.goto("/admin/nouvelle-saison");
    await expect(page.getByRole("status")).toContainText("étape actuelle : INSCRIPTIONS_OUVERTES");
    await expect(page.getByRole("button", { name: "Faire le dump" })).toBeDisabled();
  });
});
