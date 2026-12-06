import { test, expect, type Browser, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle, type MockCandidature } from "../mocks/mock-back";
import { structureGraphe } from "../../src/utils/__tests__/tournoi5v5.fixture";

const MOCK_PORT = 4000;

/** JWT non signé : le front n'en décode que le payload (cf. AuthContext.tokenToUser). */
function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

const CANDIDATURES: MockCandidature[] = [
  { id: 1, equipeNom: "Rennes", statut: "DOSSIER_COMPLET", utilisateurEmail: "a@x.fr", createdAt: "2026-03-01T10:00:00.000Z" },
  { id: 2, equipeNom: "Cormeilles", statut: "DOSSIER_EN_COURS", utilisateurEmail: "b@x.fr", createdAt: "2026-03-02T10:00:00.000Z" },
  { id: 3, equipeNom: "Nantes", statut: "PAIEMENT_ATTENDU", utilisateurEmail: "c@x.fr", createdAt: "2026-03-03T10:00:00.000Z" },
];

const STRUCTURE_2027_5V5 = structureGraphe();

test.describe("Pilotage du tournoi depuis l'accueil admin (organisateur)", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function ouvrirAccueilAdmin(
    page: Page,
    etape: string,
    autres: Partial<Parameters<typeof startMockBack>[1]> = {},
  ) {
    mock = await startMockBack(MOCK_PORT, {
      organisateur: true,
      editionEtape: etape,
      candidatures: CANDIDATURES,
      // Les onglets « Tournoi 5v5 / 3v3 » exigent aussi une compétition dans la structure publique
      // (spec planning §2.5, Arch D10) : structure 2027 avec du 5v5. Seule la publication décide ici.
      tournoi5v5: { structure: STRUCTURE_2027_5V5, matches: [] },
      ...autres,
    });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Pilotage du tournoi" })).toBeVisible();
  }

  const etapeCourante = (page: Page) => page.locator('li[aria-current="step"]');

  test("cycle complet : ouvrir → clôturer → rouvrir → clôturer → lancer", async ({ page }) => {
    await ouvrirAccueilAdmin(page, "CREEE");

    // 1. Préparation : état des lieux, ouverture sans confirmation.
    await expect(etapeCourante(page)).toContainText("Préparation");
    await expect(page.getByText("Paramètres sportifs remplis")).toBeVisible();
    await page.getByRole("button", { name: "Ouvrir les inscriptions" }).click();
    await expect(etapeCourante(page)).toContainText("Inscriptions ouvertes");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(mock.getEtape()).toBe("INSCRIPTIONS_OUVERTES");

    // 2. Inscriptions ouvertes : compteurs, clôture avec confirmation simple.
    await expect(page.getByText("Équipes retenues : 2/16")).toBeVisible();
    await expect(page.getByText("Paiements attendus : 1")).toBeVisible();
    await page.getByRole("button", { name: "Clôturer les inscriptions" }).click();
    const cloture = page.getByRole("dialog", { name: "Clôturer les inscriptions ?" });
    await expect(cloture).toBeVisible();
    expect(mock.getEtape()).toBe("INSCRIPTIONS_OUVERTES");
    await cloture.getByRole("button", { name: "Confirmer" }).click();
    await expect(etapeCourante(page)).toContainText("Inscriptions clôturées");
    expect(mock.getEtape()).toBe("CLOTUREE");

    // 3. Rouvrir (action secondaire, confirmation simple) puis re-clôturer.
    await page.getByRole("button", { name: "Rouvrir les inscriptions" }).click();
    await page
      .getByRole("dialog", { name: "Rouvrir les inscriptions ?" })
      .getByRole("button", { name: "Confirmer" })
      .click();
    await expect(etapeCourante(page)).toContainText("Inscriptions ouvertes");
    await page.getByRole("button", { name: "Clôturer les inscriptions" }).click();
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect(etapeCourante(page)).toContainText("Inscriptions clôturées");

    // 4. Check-list (spec cloture-2) : « Lancer » attend la publication du planning.
    const checklist = page.getByRole("list", { name: "Check-list de clôture" });
    await expect(checklist).toContainText("dossiers complets 1/2");
    await expect(page.getByRole("link", { name: /Simulation de planning.*Utile maintenant/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Lancer le tournoi" })).toBeDisabled();
    await page.getByRole("button", { name: "Publier le planning" }).click();
    await page
      .getByRole("dialog", { name: "Publier le planning ?" })
      .getByRole("button", { name: "Confirmer" })
      .click();
    await expect(checklist.getByText("Publié", { exact: true })).toBeVisible();

    // 5. Lancer le tournoi : confirmation forte avec les dossiers incomplets.
    await page.getByRole("button", { name: "Lancer le tournoi" }).click();
    const lancement = page.getByRole("dialog", { name: "Lancer le tournoi ?" });
    await expect(lancement.getByRole("list", { name: "Dossiers incomplets" })).toContainText("Cormeilles");
    const confirmer = lancement.getByRole("button", { name: "Confirmer" });
    await expect(confirmer).toBeDisabled();
    await lancement.getByRole("checkbox").check();
    await confirmer.click();
    await expect(etapeCourante(page)).toContainText("Tournoi en cours");
    await expect(page.getByRole("button", { name: "Préparer la saison suivante" })).toBeVisible();
    expect(mock.getEtape()).toBe("TOURNOI_DEMARRE");

    expect(mock.posts.map((p) => p.url)).toEqual([
      "/inscription/editions/1/ouvrir-inscriptions",
      "/inscription/editions/1/cloturer-inscriptions",
      "/inscription/editions/1/ouvrir-inscriptions",
      "/inscription/editions/1/cloturer-inscriptions",
      "/inscription/editions/1/publier-planning",
      "/inscription/editions/1/demarrer-tournoi",
    ]);
    for (const post of mock.posts) {
      expect(post.authorization).toMatch(/^Bearer /);
    }
    // Aucun code technique affiché.
    await expect(page.getByText(/CLOTUREE|TOURNOI_DEMARRE|INSCRIPTIONS_OUVERTES/)).toHaveCount(0);
  });

  test("annuler le lancement n'appelle pas le backend", async ({ page }) => {
    await ouvrirAccueilAdmin(page, "CLOTUREE", { planningPublie: true });

    await page.getByRole("button", { name: "Lancer le tournoi" }).click();
    await page.getByRole("button", { name: "Annuler" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(mock.posts).toHaveLength(0);
  });

  /** Onglets publics vus par un visiteur non connecté (CA1, CA4). */
  async function ongletsVisiteur(browser: Browser): Promise<string[]> {
    const contexte = await browser.newContext();
    const visiteur = await contexte.newPage();
    await visiteur.goto("/tournoi/infos");
    await expect(visiteur.getByRole("navigation").first()).toBeVisible();
    await expect(visiteur.getByText("Accueil").first()).toBeVisible();
    const textes = await visiteur.getByRole("navigation").first().getByRole("button").allTextContents();
    await contexte.close();
    return textes.map((t) => t.trim());
  }

  test("clôture → publication → lancement (spec cloture-2, CA1 à CA6)", async ({ page, browser }) => {
    await ouvrirAccueilAdmin(page, "CLOTUREE", {
      cloture: { SAISON_ARCHIVEE: true, EQUIPES_JOUEURS_SITE: true, PLANNING_CONFIRME: false },
    });
    const checklist = page.getByRole("list", { name: "Check-list de clôture" });

    // CA2 : 6 lignes ordonnées ; la ligne 5 manque → « Publier » grisé avec sa raison (CA3).
    await expect(checklist.getByRole("listitem")).toHaveCount(6);
    await expect(checklist.getByRole("listitem").nth(0)).toContainText("1. Équipes inscrites");
    await expect(checklist.getByRole("listitem").nth(5)).toContainText("6. Publier le planning");
    await expect(checklist.getByRole("link", { name: "Ouvrir le simulateur →" })).toHaveAttribute(
      "href",
      "/admin/planning/simulation",
    );
    const publier = page.getByRole("button", { name: "Publier le planning" });
    await expect(publier).toBeDisabled();
    await expect(page.getByText("À faire d'abord : Planning confirmé.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Préparer la nouvelle saison →" })).toHaveCount(0);

    // CA3 : l'appel direct est refusé avec les lignes manquantes.
    const refus = await fetch(`http://localhost:${MOCK_PORT}/inscription/editions/1/publier-planning`, { method: "POST" });
    expect(refus.status).toBe(409);
    expect(await refus.json()).toMatchObject({ code: "PUBLICATION_IMPOSSIBLE", details: { manquantes: ["PLANNING_CONFIRME"] } });

    // CA6 : lancer sans publication est grisé, et refusé par le serveur.
    await expect(page.getByRole("button", { name: "Lancer le tournoi" })).toBeDisabled();
    await expect(page.getByText("Publiez d'abord le planning.")).toBeVisible();
    const lancementDirect = await fetch(`http://localhost:${MOCK_PORT}/inscription/editions/1/demarrer-tournoi`, {
      method: "POST",
    });
    expect(lancementDirect.status).toBe(409);
    expect(mock.getEtape()).toBe("CLOTUREE");

    // CA1 : un visiteur ne voit aucun onglet du tournoi.
    const avant = await ongletsVisiteur(browser);
    for (const onglet of ["Planning", "Tournoi 5v5", "Live", "Challenge", "Tournoi 3v3"]) {
      expect(avant).not.toContain(onglet);
    }
    expect(avant).toContain("Accueil");
  });

  test("publication puis lancement : onglets publics visibles, Rouvrir grisé, dépublier rétablit (CA4, CA5, CA6)", async ({ page, browser }) => {
    await ouvrirAccueilAdmin(page, "CLOTUREE");
    const checklist = page.getByRole("list", { name: "Check-list de clôture" });
    await expect(checklist.getByRole("listitem")).toHaveCount(6);

    // Publier : fenêtre de confirmation avec les trois phrases de la spec.
    await page.getByRole("button", { name: "Publier le planning" }).click();
    const dialog = page.getByRole("dialog", { name: "Publier le planning ?" });
    await expect(dialog).toContainText("Le site public affichera le planning (30 matchs du 15/05/2027 au 17/05/2027)");
    await expect(dialog).toContainText("La formule sportive et le planning ne seront plus modifiables");
    await expect(dialog).toContainText("automatique au lancement");
    await dialog.getByRole("button", { name: "Confirmer" }).click();
    await expect(checklist.getByText("Publié", { exact: true })).toBeVisible();
    expect(mock.getPlanningPublie()).toBe(true);

    // CA4 : un visiteur voit les onglets du tournoi.
    const apres = await ongletsVisiteur(browser);
    expect(apres).toEqual(expect.arrayContaining(["Planning", "Tournoi 5v5"]));

    // CA5 : rouvrir est grisé avec son motif ; dépublier le rétablit.
    const rouvrir = page.getByRole("button", { name: "Rouvrir les inscriptions" });
    await expect(rouvrir).toBeDisabled();
    await expect(page.getByText("Dépubliez d'abord le planning.")).toBeVisible();
    await checklist.getByRole("button", { name: "Dépublier" }).click();
    await expect(page.getByRole("button", { name: "Publier le planning" })).toBeEnabled();
    await expect(rouvrir).toBeEnabled();
    await expect(page.getByRole("button", { name: "Lancer le tournoi" })).toBeDisabled();
    expect(mock.getPlanningPublie()).toBe(false);

    // Republier puis lancer (CA6).
    await page.getByRole("button", { name: "Publier le planning" }).click();
    await page.getByRole("dialog", { name: "Publier le planning ?" }).getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByRole("button", { name: "Lancer le tournoi" })).toBeEnabled();
    await page.getByRole("button", { name: "Lancer le tournoi" }).click();
    const lancement = page.getByRole("dialog", { name: "Lancer le tournoi ?" });
    await lancement.getByRole("checkbox").check();
    await lancement.getByRole("button", { name: "Confirmer" }).click();
    await expect(etapeCourante(page)).toContainText("Tournoi en cours");
    expect(mock.getEtape()).toBe("TOURNOI_DEMARRE");
    expect(mock.posts.map((p) => p.url)).toEqual([
      "/inscription/editions/1/publier-planning",
      "/inscription/editions/1/depublier-planning",
      "/inscription/editions/1/publier-planning",
      "/inscription/editions/1/demarrer-tournoi",
    ]);
  });

  test("Paramètres d'inscription : plus de switch, badge d'étape et lien vers l'accueil admin", async ({ page }) => {
    await ouvrirAccueilAdmin(page, "INSCRIPTIONS_OUVERTES");
    await page.goto("/admin/parametres-inscription");

    await expect(page.getByText("Dates du tournoi")).toBeVisible();
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.getByText("Inscriptions ouvertes", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Fin des inscriptions")).toHaveCount(0);
    await page.getByRole("link", { name: "Changer d'étape depuis l'accueil admin" }).click();
    await expect(page.getByRole("heading", { name: "Pilotage du tournoi" })).toBeVisible();
  });
});
