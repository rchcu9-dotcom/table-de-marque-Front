import { test, expect } from "@playwright/test";
import { startMockBack, type MockBackHandle } from "../mocks/mock-back";
import {
  EDITION_COMPLETE,
  buildTournoiInfosGroupes,
} from "../fixtures/tournoiInfos.fixture";
import {
  article,
  structure2027,
  TEXTE_DATES_2027,
  TEXTE_FINALES_DIMANCHE,
} from "../../src/utils/__tests__/infosFormule.fixture";

/**
 * Spec ux-infos-coherence-avec-formule (CA1, CA2, R2 bis, R3) sur le back simulé :
 * bloc « Programme » de /tournoi/infos et de la présentation, alerte de l'admin.
 */

const MOCK_PORT = 4000;
const JOURS_CA1 = "Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00";

/** JWT non signé : le front n'en décode que le payload (cf. AuthContext.tokenToUser). */
function fakeJwt(sub: string): string {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

test.describe("Programme généré depuis la formule (public)", () => {
  let mock: MockBackHandle | null = null;
  test.beforeAll(async () => {
    mock = await startMockBack(MOCK_PORT, {
      editionEtape: "INSCRIPTIONS_OUVERTES",
      edition: EDITION_COMPLETE,
      presentationGroupes: buildTournoiInfosGroupes(),
      tournoi5v5: { structure: structure2027(), matches: [] },
    });
  });
  test.afterAll(async () => {
    if (mock) await mock.close();
  });

  test("CA1 · /tournoi/infos affiche le programme tiré de la structure, en FR puis en EN", async ({
    page,
  }) => {
    await page.goto("/tournoi/infos");
    const bloc = page.getByTestId("programme-tournoi");
    await expect(bloc).toBeVisible();
    await expect(
      bloc.getByRole("heading", { level: 2, name: "Programme" }),
    ).toBeVisible();
    await expect(page.getByTestId("programme-jours")).toHaveText(JOURS_CA1);
    await expect(
      page.getByTestId("programme-ligne-matchs-par-equipe"),
    ).toContainText("6 à 7 matchs garantis");
    await expect(page.getByTestId("programme-ligne-activites")).toContainText(
      "Challenge : samedi",
    );

    // Placé avant le premier chapitre.
    const avantChapitre = await bloc.evaluate((el) => {
      const chapitre = document.querySelector(
        '[data-testid^="tournoi-infos-chapter-"]',
      );
      return (
        !!chapitre &&
        !!(
          el.compareDocumentPosition(chapitre) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
      );
    });
    expect(avantChapitre).toBe(true);

    await page.goto("/tournoi/infos?lang=en");
    await expect(
      page.getByRole("heading", { level: 2, name: "Schedule" }),
    ).toBeVisible();
    await expect(page.getByTestId("programme-jours")).toHaveText(
      "Saturday 29 May 09:00–21:35 · Sunday 30 May 08:00–17:00",
    );
  });

  test("R1 · la présentation plein écran affiche le programme dans le premier chapitre", async ({
    page,
  }) => {
    await page.goto("/");
    const chapitre = page.getByTestId("presentation-chapter-Présentation");
    await expect(chapitre).toBeVisible();
    await expect(chapitre.getByTestId("programme-tournoi")).toBeVisible();
    await expect(chapitre.getByTestId("programme-jours")).toHaveText(JOURS_CA1);
    await expect(page.getByTestId("programme-tournoi")).toHaveCount(1);
  });
});

test.describe("Programme généré depuis la formule — sans structure", () => {
  let mock: MockBackHandle | null = null;
  test.beforeAll(async () => {
    // Sans option tournoi5v5 : GET /tournoi/structure répond 404.
    mock = await startMockBack(MOCK_PORT, {
      editionEtape: "INSCRIPTIONS_OUVERTES",
      edition: EDITION_COMPLETE,
      presentationGroupes: buildTournoiInfosGroupes(),
    });
  });
  test.afterAll(async () => {
    if (mock) await mock.close();
  });

  test("/tournoi/infos reste correcte, sans bloc Programme", async ({
    page,
  }) => {
    await page.goto("/tournoi/infos");
    await expect(
      page.getByTestId("tournoi-infos-chapter-Présentation"),
    ).toBeVisible();
    await expect(page.getByTestId("programme-tournoi")).toHaveCount(0);
  });
});

test.describe("Alerte d'incohérence dans l'admin (organisateur)", () => {
  let mock: MockBackHandle;

  test.beforeEach(async ({ page }) => {
    mock = await startMockBack(MOCK_PORT, {
      organisateur: true,
      editionEtape: "INSCRIPTIONS_OUVERTES",
      edition: EDITION_COMPLETE,
      tournoi5v5: { structure: structure2027(), matches: [] },
    });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
  });

  test.afterEach(async () => {
    await mock.close();
  });

  test("CA2 · « 21:00 ≠ 21:35 » signalé, finales individuelles du dimanche non signalées (R2 bis)", async ({
    page,
  }) => {
    const articles = [
      article({
        id: 1,
        groupe: "Présentation",
        titre: "Informations",
        description: TEXTE_DATES_2027,
      }),
      article({
        id: 2,
        groupe: "Challenge",
        titre: "Dimanche : finales individuelles",
        description: TEXTE_FINALES_DIMANCHE,
        ordre: 2,
      }),
    ];
    await page.route(
      `http://localhost:${MOCK_PORT}/presentation/articles`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(articles),
        }),
    );

    await page.goto("/admin/presentation-tournoi");
    await expect(
      page.getByRole("heading", { level: 1, name: "Présentation du tournoi" }),
    ).toBeVisible();

    const bandeau = page.getByTestId("alerte-coherence");
    await expect(bandeau).toBeVisible();
    await expect(bandeau).toContainText(
      "1 incohérence avec la formule du tournoi",
    );
    const items = page.getByTestId("alerte-coherence-item");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("21:00 ≠ 21:35 (fin du samedi)");
    await expect(items.first()).toContainText("Présentation / Informations");
  });

  test("R3 · texte à jetons : « Texte cohérent » et aide des jetons", async ({
    page,
  }) => {
    const articles = [
      article({
        id: 1,
        description:
          "Du {{jour1.date}} de {{jour1.heureDebut}} à {{jour1.heureFin}}.",
      }),
    ];
    await page.route(
      `http://localhost:${MOCK_PORT}/presentation/articles`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(articles),
        }),
    );

    await page.goto("/admin/presentation-tournoi");
    await expect(page.getByTestId("alerte-coherence-ok")).toBeVisible();
    const aide = page.getByTestId("alerte-coherence-jetons");
    await aide.getByText(/Jetons disponibles/).click();
    await expect(aide).toContainText("{{jour1.heureFin}}");
    await expect(aide).toContainText("21:35");
  });
});
