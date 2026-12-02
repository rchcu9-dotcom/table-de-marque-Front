import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle } from "../mocks/mock-back";

/**
 * Spec planning-ordonnancement-patinoire-et-surfacage (O13) : les 3 paramètres
 * d'ordonnancement se saisissent dans « Durées et patinoires » et partent dans
 * le PUT /parametres-sportifs/:editionId ; figés une fois le tournoi lancé.
 */
const MOCK_PORT = 4000;

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

test.describe("Paramètres sportifs — ordonnancement sur la patinoire", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function ouvrir(page: Page, etape: string) {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: etape });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/parametres-sportifs");
    return page.locator("form", { hasText: "Durées et patinoires" });
  }

  test("saisie des valeurs 2027 (N = 4, surfaçage avant finale, délai 43) puis enregistrement", async ({ page }) => {
    const form = await ouvrir(page, "INSCRIPTIONS_OUVERTES");
    const n = form.getByLabel("Surfaçage tous les N matchs");
    await expect(n).toHaveValue("");
    await expect(n).toHaveAttribute("placeholder", "vide = après chaque match");

    await n.fill("4");
    await form.getByLabel(/Délai de clôture des classements/).fill("43");
    await form.getByLabel(/Surfaçage avant la finale/).check();
    await form.getByRole("button", { name: "Enregistrer" }).click();

    await expect.poll(() => mock.puts.length).toBe(1);
    expect(mock.puts[0]).toMatchObject({
      url: "/parametres-sportifs/1",
      status: 200,
      body: expect.objectContaining({
        surfacageTousLesNMatchs: 4,
        surfacageAvantFinale: true,
        delaiClotureClassementMin: 43,
      }),
    });

    // Relecture : les valeurs enregistrées sont affichées après rechargement.
    await page.reload();
    const relu = page.locator("form", { hasText: "Durées et patinoires" });
    await expect(relu.getByLabel("Surfaçage tous les N matchs")).toHaveValue("4");
    await expect(relu.getByLabel(/Délai de clôture des classements/)).toHaveValue("43");
    await expect(relu.getByLabel(/Surfaçage avant la finale/)).toBeChecked();
  });

  test("vider N renvoie null (retour au surfaçage après chaque match)", async ({ page }) => {
    const form = await ouvrir(page, "INSCRIPTIONS_OUVERTES");
    await form.getByLabel("Surfaçage tous les N matchs").fill("");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect.poll(() => mock.puts.length).toBe(1);
    expect(mock.puts[0].body).toMatchObject({
      surfacageTousLesNMatchs: null,
      surfacageAvantFinale: false,
      delaiClotureClassementMin: null,
    });
  });

  test("tournoi lancé : les 3 paramètres sont figés, aucun enregistrement possible", async ({ page }) => {
    const form = await ouvrir(page, "TOURNOI_DEMARRE");
    await expect(form.getByLabel("Surfaçage tous les N matchs")).toBeDisabled();
    await expect(form.getByLabel(/Délai de clôture des classements/)).toBeDisabled();
    await expect(form.getByLabel(/Surfaçage avant la finale/)).toBeDisabled();
    await expect(form.getByRole("button", { name: "Enregistrer" })).toHaveCount(0);
    expect(mock.puts).toHaveLength(0);
  });
});
