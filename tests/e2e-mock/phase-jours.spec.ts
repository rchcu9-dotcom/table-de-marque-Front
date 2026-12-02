import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle, type MockTirage } from "../mocks/mock-back";

// Spec docs/specs/planning-phase-sur-plusieurs-jours.md (P10, P11) — constructeur de
// formule : associer J1 et J2 au Brassage, saisir 4 + 1 tours, avertissement en cas
// d'écart, lecture seule une fois le tournoi lancé.

const MOCK_PORT = 4000;

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

function tirage(): MockTirage {
  const place = (groupeId: number, position: number) => ({
    id: groupeId * 10 + position,
    groupeId,
    position,
    origine: "ALIAS",
    aliasLabel: `Place ${position}`,
    lienEntrantId: null,
    equipeRefId: null,
    equipeLibelle: null,
    equipeNom: null,
  });
  return {
    graphe: {
      editionId: 1,
      phases: [
        { id: 1, editionId: 1, nom: "Brassage", ordre: 1, joursIds: [], jours: [] },
        { id: 2, editionId: 1, nom: "Finales", ordre: 2, joursIds: [], jours: [] },
      ],
      groupes: [
        { id: 10, phaseId: 1, nom: "Poule A", ordre: 1, places: [1, 2, 3, 4, 5, 6].map((p) => place(10, p)), liens: [] },
        { id: 20, phaseId: 1, nom: "Poule B", ordre: 2, places: [1, 2, 3, 4, 5, 6].map((p) => place(20, p)), liens: [] },
        {
          id: 30,
          phaseId: 2,
          nom: "Finale",
          ordre: 1,
          places: [
            { id: 301, groupeId: 30, position: 1, origine: "LIEE", aliasLabel: null, lienEntrantId: 900 },
            { id: 302, groupeId: 30, position: 2, origine: "LIEE", aliasLabel: null, lienEntrantId: 901 },
          ],
          liens: [],
        },
      ],
      liens: [],
      modifieManuellement: false,
      genereDepuisPreset: null,
    },
    candidates: [],
    jours: [
      { id: 11, editionId: 1, numeroJour: 1, date: "2027-05-29", heureDebut: "2027-05-29T09:00:00.000Z", heureFin: "2027-05-29T21:35:00.000Z", typeJournee: "5V5" },
      { id: 12, editionId: 1, numeroJour: 2, date: "2027-05-30", heureDebut: "2027-05-30T08:00:00.000Z", heureFin: "2027-05-30T17:00:00.000Z", typeJournee: "5V5" },
    ],
  };
}

test.describe("Constructeur — jours des phases et tours par jour", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function ouvrir(page: Page, etape: string, t: MockTirage = tirage()) {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: etape, tirage: t });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/format-competition");
    const brassage = page.getByRole("region", { name: "Jours de la phase Brassage" });
    await expect(brassage).toBeVisible();
    return brassage;
  }

  test("associer J1 et J2 au Brassage, saisir 4 et 1 : somme cohérente ; 2 au lieu de 1 : avertissement", async ({ page }) => {
    const brassage = await ouvrir(page, "INSCRIPTIONS_OUVERTES");
    await expect(brassage.getByText("Poule A : 6 équipes → 5 tours ; Poule B : 6 équipes → 5 tours")).toBeVisible();

    // Cases contrôlées par le graphe : l'état suit le rechargement après la mutation.
    await brassage.getByRole("checkbox", { name: "J1 — sam. 29/05" }).click();
    await expect(brassage.getByRole("checkbox", { name: "J1 — sam. 29/05" })).toBeChecked();
    await expect(brassage.getByRole("spinbutton", { name: "Tours le J1" })).toBeVisible();
    await brassage.getByRole("checkbox", { name: "J2 — dim. 30/05" }).click();
    await expect(brassage.getByRole("checkbox", { name: "J2 — dim. 30/05" })).toBeChecked();
    await expect(brassage.getByRole("spinbutton", { name: "Tours le J2" })).toBeVisible();
    await expect(brassage.getByText("5 tours, réparti automatiquement à la simulation.")).toBeVisible();
    expect(mock.postBodies.filter((p) => p.url === "/format-graphe/1/phases/1/jours").map((p) => p.body)).toEqual([
      { editionJourId: 11 },
      { editionJourId: 12 },
    ]);

    const j1 = brassage.getByRole("spinbutton", { name: "Tours le J1" });
    await j1.fill("4");
    await j1.press("Enter");
    await expect(brassage.getByText("Tours saisis : 4 / 5")).toBeVisible();
    await expect(brassage.getByRole("status")).toBeVisible();

    const j2 = brassage.getByRole("spinbutton", { name: "Tours le J2" });
    await j2.fill("1");
    await j2.press("Enter");
    await expect(brassage.getByText("Tours saisis : 5 / 5")).toBeVisible();
    await expect(brassage.getByRole("status")).toHaveCount(0);
    expect(mock.patches.map((p) => [p.url, p.body])).toEqual([
      ["/format-graphe/1/phases/1/jours/11", { nbTours: 4 }],
      ["/format-graphe/1/phases/1/jours/12", { nbTours: 1 }],
    ]);

    await j2.fill("2");
    await j2.press("Enter");
    await expect(brassage.getByText("Tours saisis : 6 / 5")).toBeVisible();
    await expect(brassage.getByRole("status")).toHaveText(
      "Somme des tours saisis (6) différente du nombre de tours de la phase (5) : la simulation sera refusée.",
    );

    // Persisté côté back (mock) : retrouvé au rechargement.
    await page.reload();
    const apres = page.getByRole("region", { name: "Jours de la phase Brassage" });
    await expect(apres.getByRole("spinbutton", { name: "Tours le J1" })).toHaveValue("4");
    await expect(apres.getByRole("spinbutton", { name: "Tours le J2" })).toHaveValue("2");
  });

  test("vider un champ remet le jour en automatique ; décocher un jour le dissocie", async ({ page }) => {
    const t = tirage();
    t.graphe.phases = [
      { id: 1, editionId: 1, nom: "Brassage", ordre: 1, joursIds: [11, 12], jours: [{ editionJourId: 11, nbTours: 4 }, { editionJourId: 12, nbTours: 1 }] },
      { id: 2, editionId: 1, nom: "Finales", ordre: 2, joursIds: [12], jours: [{ editionJourId: 12, nbTours: null }] },
    ];
    const brassage = await ouvrir(page, "INSCRIPTIONS_OUVERTES", t);

    const j2 = brassage.getByRole("spinbutton", { name: "Tours le J2" });
    await expect(j2).toHaveValue("1");
    await j2.fill("");
    await j2.press("Enter");
    await expect(brassage.getByText("Tours saisis : 4 / 5")).toBeVisible();
    expect(mock.patches.at(-1)).toEqual({ url: "/format-graphe/1/phases/1/jours/12", body: { nbTours: null } });

    await brassage.getByRole("checkbox", { name: "J2 — dim. 30/05" }).click();
    await expect(brassage.getByRole("checkbox", { name: "J2 — dim. 30/05" })).not.toBeChecked();
    await expect(brassage.getByRole("spinbutton", { name: "Tours le J2" })).toHaveCount(0);
    // Finales : matchs uniques seulement, pas de champ de tours.
    const finales = page.getByRole("region", { name: "Jours de la phase Finales" });
    await expect(finales.getByRole("checkbox", { name: "J2 — dim. 30/05" })).toBeChecked();
    await expect(finales.getByRole("spinbutton")).toHaveCount(0);
  });

  test("tournoi lancé : cases et champs en lecture seule, aucune écriture", async ({ page }) => {
    const t = tirage();
    t.graphe.phases = [
      { id: 1, editionId: 1, nom: "Brassage", ordre: 1, joursIds: [11, 12], jours: [{ editionJourId: 11, nbTours: 4 }, { editionJourId: 12, nbTours: 1 }] },
      { id: 2, editionId: 1, nom: "Finales", ordre: 2, joursIds: [12], jours: [] },
    ];
    const brassage = await ouvrir(page, "TOURNOI_DEMARRE", t);

    await expect(brassage.getByRole("checkbox", { name: "J1 — sam. 29/05" })).toBeDisabled();
    await expect(brassage.getByRole("checkbox", { name: "J2 — dim. 30/05" })).toBeDisabled();
    await expect(brassage.getByRole("spinbutton", { name: "Tours le J1" })).toBeDisabled();
    await expect(brassage.getByRole("spinbutton", { name: "Tours le J1" })).toHaveValue("4");
    await expect(brassage.getByText("Tours saisis : 5 / 5")).toBeVisible();
    expect(mock.patches).toEqual([]);
    expect(mock.postBodies.filter((p) => p.url.includes("/jours"))).toEqual([]);
  });
});
