import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle, type MockTirage } from "../mocks/mock-back";

// Spec docs/specs/planning-affectation-equipes-aux-poules.md — critères 1, 2, 5 et 6
// (E2E du glisser-déposer), écran « Tirage des poules » et sélecteur du constructeur.

const MOCK_PORT = 4000;
const MESSAGE_FORMULE_FIGEE = "La formule sportive n'est plus modifiable une fois le planning publié ou le tournoi lancé.";

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

const EQUIPES = [
  { id: 1, nom: "Meudon", groupeRegional: "Île-de-France", statut: "VALIDEE" },
  { id: 2, nom: "Champigny", groupeRegional: "Île-de-France", statut: "DOSSIER_COMPLET" },
  { id: 3, nom: "Les Volants", groupeRegional: "Île-de-France", statut: "PAIEMENT_ATTENDU" },
  { id: 4, nom: "Rennes", groupeRegional: "Bretagne", statut: null },
  { id: 5, nom: "Tours", groupeRegional: null, statut: "VALIDEE" },
  { id: 6, nom: "Caen", groupeRegional: null, statut: "RESERVEE" },
  { id: 7, nom: "Neuilly", groupeRegional: "Île-de-France", statut: "VALIDEE" },
  { id: 8, nom: "Dammarie", groupeRegional: "Île-de-France", statut: "CANDIDATE" },
  { id: 9, nom: "La Roche", groupeRegional: null, statut: "DOSSIER_EN_COURS" },
  { id: 10, nom: "Brest", groupeRegional: "Bretagne", statut: "VALIDEE" },
  { id: 11, nom: "Le Mans", groupeRegional: null, statut: "VALIDEE" },
  { id: 12, nom: "Meyrin", groupeRegional: null, statut: "VALIDEE" },
];
// Critère 1 : poule A = 1..6 (places 101-106), poule B = 7..12 (places 201-206).
const CRITERE_1 = EQUIPES.map((e) => ({
  placeId: e.id <= 6 ? 100 + e.id : 200 + (e.id - 6),
  equipeRefId: e.id,
}));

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
        { id: 1, editionId: 1, nom: "Poules", ordre: 1, joursIds: [] },
        { id: 2, editionId: 1, nom: "Finales", ordre: 2, joursIds: [] },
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
    candidates: EQUIPES.map((e) => ({
      equipeRefId: e.id,
      nom: e.nom,
      nomComplet: null,
      logoUrl: null,
      groupeRegional: e.groupeRegional,
      statutInscription: e.statut,
      retenue: e.statut != null,
      taEquipeId: null,
      placeId: null,
    })),
    proposition: {
      graine: 1,
      affectations: CRITERE_1.map((a) => ({
        ...a,
        groupeId: a.placeId < 200 ? 10 : 20,
        equipeLibelle: null,
        nom: EQUIPES.find((e) => e.id === a.equipeRefId)!.nom,
      })),
      repartitionRegionale: { "Île-de-France": { 10: 3, 20: 2 } },
      tetesDeSerie: [],
      nonPlacees: [],
      avertissements: [],
    },
  };
}

test.describe("Tirage des poules de la phase 1", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function connecter(page: Page, etape = "INSCRIPTIONS_OUVERTES") {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: etape, tirage: tirage() });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
  }

  const chip = (page: Page, equipeRefId: number) => page.getByTestId(`equipe-chip-ref-${equipeRefId}`);
  const place = (page: Page, placeId: number) => page.getByTestId(`place-${placeId}`);

  test("glisser-déposer : placer Meudon et Rennes (non inscrite), enregistrer, retrouver le tirage au rechargement", async ({ page }) => {
    await connecter(page);
    await page.goto("/admin/format-competition/tirage");
    await expect(page.getByRole("heading", { name: "Tirage des poules" })).toBeVisible();
    await expect(page.getByTestId("tirage-compteur")).toContainText("0/12 places pourvues");

    // Équipe retenue → poule A, place 1.
    await chip(page, 1).dragTo(place(page, 101));
    await expect(place(page, 101)).toContainText("Meudon");
    await expect(page.getByTestId("equipes-disponibles")).not.toContainText("Meudon");

    // Critère 2 : Rennes, non inscrite, depuis « Tout le référentiel ».
    await expect(chip(page, 4)).toHaveCount(0);
    await page.getByRole("radio", { name: "Tout le référentiel" }).click();
    await expect(chip(page, 4)).toContainText("Non inscrite");
    await chip(page, 4).dragTo(place(page, 104));
    await expect(place(page, 104)).toContainText("Rennes");

    // Déplacer Meudon sur une place occupée de la poule B… puis revenir : échange.
    await chip(page, 7).dragTo(place(page, 201));
    await chip(page, 1).dragTo(place(page, 201));
    await expect(place(page, 201)).toContainText("Meudon");
    await expect(place(page, 101)).toContainText("Neuilly");

    await expect(page.getByTestId("tirage-compteur")).toContainText("3/12");
    await expect(page.getByTestId("tirage-compteur")).toContainText("modifications non enregistrées");

    await page.getByRole("button", { name: "Enregistrer le tirage" }).click();
    await expect(page.getByText("· tirage enregistré")).toBeVisible();
    const put = mock.puts.find((p) => p.url === "/format-graphe/1/affectations")!;
    expect(put.status).toBe(200);
    expect(put.body).toEqual({
      affectations: [
        { placeId: 101, equipeRefId: 7 },
        { placeId: 104, equipeRefId: 4 },
        { placeId: 201, equipeRefId: 1 },
      ],
    });

    await page.reload();
    await expect(place(page, 104)).toContainText("Rennes");
    await expect(place(page, 201)).toContainText("Meudon");
    await expect(page.getByTestId("tirage-compteur")).toContainText("3/12 places pourvues");
  });

  test("« Proposer une répartition équilibrée » : suggestion modifiable, puis enregistrement des 12 places (critère 1)", async ({ page }) => {
    await connecter(page);
    await page.goto("/admin/format-competition/tirage");
    await expect(page.getByTestId("tirage-compteur")).toBeVisible();

    await page.getByRole("button", { name: "Proposer une répartition équilibrée" }).click();
    await expect(page.getByTestId("tirage-proposition")).toBeVisible();
    expect(mock.postBodies.find((p) => p.url === "/format-graphe/1/affectations/proposition")?.body).toEqual({
      conserverAffectationsExistantes: true,
    });
    // Rien n'est écrit tant qu'on n'enregistre pas.
    expect(mock.puts).toHaveLength(0);

    await expect(page.getByTestId("tirage-compteur")).toContainText("12/12");
    await expect(page.getByTestId("poule-10-regions")).toContainText("Île-de-France : 3");
    await expect(page.getByTestId("poule-20-regions")).toContainText("Île-de-France : 2");
    for (const nom of ["Meudon", "Champigny", "Les Volants", "Rennes", "Tours", "Caen"]) {
      await expect(page.getByTestId("poule-10")).toContainText(nom);
    }
    for (const nom of ["Neuilly", "Dammarie", "La Roche", "Brest", "Le Mans", "Meyrin"]) {
      await expect(page.getByTestId("poule-20")).toContainText(nom);
    }

    // Modifiable : retirer Caen remet une place vide.
    await page.getByRole("button", { name: "Retirer Caen de la poule Poule A" }).click();
    await expect(page.getByTestId("tirage-compteur")).toContainText("11/12");
    await chip(page, 6).dragTo(place(page, 106));

    await page.getByRole("button", { name: "Enregistrer le tirage" }).click();
    await expect(page.getByText("· tirage enregistré")).toBeVisible();
    const put = mock.puts.find((p) => p.url === "/format-graphe/1/affectations")!;
    expect((put.body as { affectations: unknown[] }).affectations).toEqual(CRITERE_1);
  });

  test("mobile (390 px) : menu « Placer dans… » à la place du glisser-déposer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await connecter(page);
    await page.goto("/admin/format-competition/tirage");
    await expect(page.getByTestId("tirage-compteur")).toBeVisible();

    await expect(chip(page, 1)).toHaveAttribute("draggable", "false");
    await page.getByRole("combobox", { name: "Placer Meudon dans…" }).selectOption("203");
    await expect(place(page, 203)).toContainText("Meudon");
    // Depuis une place : déplacer, puis retirer.
    await page.getByRole("combobox", { name: "Placer Meudon dans…" }).selectOption("101");
    await expect(place(page, 101)).toContainText("Meudon");
    await expect(place(page, 203)).not.toContainText("Meudon");

    await page.getByRole("button", { name: "Enregistrer le tirage" }).click();
    await expect(page.getByText("· tirage enregistré")).toBeVisible();
    expect(mock.puts.find((p) => p.url === "/format-graphe/1/affectations")?.body).toEqual({
      affectations: [{ placeId: 101, equipeRefId: 1 }],
    });
  });

  test("critère 5 : tournoi lancé → tirage figé, aucune écriture possible", async ({ page }) => {
    await connecter(page, "TOURNOI_DEMARRE");
    await page.goto("/admin/format-competition/tirage");
    await expect(page.getByRole("status").first()).toContainText(MESSAGE_FORMULE_FIGEE);
    await expect(page.getByRole("button", { name: "Enregistrer le tirage" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Proposer une répartition équilibrée" })).toHaveCount(0);
    await expect(chip(page, 1)).toHaveAttribute("draggable", "false");

    await chip(page, 1).dragTo(place(page, 101));
    await expect(place(page, 101)).not.toContainText("Meudon");
    expect(mock.puts).toHaveLength(0);
  });

  test("constructeur de formule : sélecteur « Équipe… » sur les places de la phase 1, lien vers le tirage", async ({ page }) => {
    await connecter(page);
    await page.goto("/admin/format-competition");
    const selecteur = page.getByTestId("place-104-equipe");
    await expect(selecteur).toBeEnabled();
    // Phase 2 (places LIEE) : aucun sélecteur.
    await expect(page.getByTestId("place-301-equipe")).toHaveCount(0);

    await selecteur.selectOption("4"); // Rennes, non inscrite
    await expect.poll(() => mock.puts.find((p) => p.url === "/format-graphe/1/places/104/equipe")?.body).toEqual({
      equipeRefId: 4,
    });
    await expect(selecteur).toHaveValue("4");

    await page.getByRole("link", { name: "Tirage des poules →" }).click();
    await expect(page.getByRole("heading", { name: "Tirage des poules" })).toBeVisible();
    await expect(place(page, 104)).toContainText("Rennes");
  });
});
