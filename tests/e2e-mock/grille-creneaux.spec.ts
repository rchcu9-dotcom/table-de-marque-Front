import { test, expect, type Page } from "@playwright/test";
import { startMockBack, type MockBackHandle, type MockGrille } from "../mocks/mock-back";

/**
 * Spec planning-generation-grille-creneaux-activite — critère 5 (E2E de l'écran).
 * Les heures sont composées en heure locale par le front (G3) : le navigateur est
 * fixé sur Europe/Paris, et les instants du mock sont en CEST (UTC+2) en mai.
 */
const MOCK_PORT = 4000;
const MESSAGE_FORMULE_FIGEE = "La formule sportive n'est plus modifiable une fois le planning publié ou le tournoi lancé.";

test.use({ timezoneId: "Europe/Paris" });

function fakeJwt(sub: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ sub, email: "orga@rchc.fr" })}.sig`;
}

/** Heure de Paris (CEST) → instant ISO. */
const paris = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+02:00`).toISOString();
const J1 = "2027-05-14";
const J2 = "2027-05-15";

const REPAS = { id: 10, editionId: 1, label: "Repas", dureeParEquipeMin: 40, capaciteParallele: 3 };
const CHALLENGE = { id: 11, editionId: 1, label: "Challenge", dureeParEquipeMin: 40, capaciteParallele: 1 };

function creneau(
  id: number,
  activiteId: number,
  date: string,
  hhmm: string,
  over: Partial<MockGrille["creneaux"][number]> = {},
): MockGrille["creneaux"][number] {
  return {
    id,
    editionId: 1,
    activiteId,
    date: `${date}T00:00:00.000Z`,
    heureDebut: paris(date, hhmm),
    dureeMin: 40,
    equipeId: null,
    equipeLabel: null,
    statut: "LIBRE",
    ...over,
  };
}

function grille(creneaux: MockGrille["creneaux"] = [], activites = [REPAS, CHALLENGE]): MockGrille {
  return {
    jours: [
      { id: 2, editionId: 1, numeroJour: 2, date: `${J2}T00:00:00.000Z`, heureDebut: paris(J2, "08:00"), heureFin: paris(J2, "21:00"), typeJournee: "3V3" },
      { id: 1, editionId: 1, numeroJour: 1, date: `${J1}T00:00:00.000Z`, heureDebut: paris(J1, "08:00"), heureFin: paris(J1, "21:00"), typeJournee: "5V5" },
    ],
    activites,
    creneaux,
  };
}

const HEURES_REPAS_J1 = [
  "11:20", "11:25", "11:30", "12:00", "12:05", "12:10",
  "12:40", "12:45", "12:50", "13:20", "13:25", "13:30",
];

test.describe("Planning — générer une grille de créneaux d'activité", () => {
  let mock: MockBackHandle;

  test.afterEach(async () => {
    await mock.close();
  });

  async function ouvrir(page: Page, etape: string, g: MockGrille) {
    mock = await startMockBack(MOCK_PORT, { organisateur: true, editionEtape: etape, grille: g });
    await page.addInitScript((token) => {
      localStorage.setItem("auth_token", token);
    }, fakeJwt("organisateur-1"));
    await page.goto("/admin/parametres-sportifs");
    await expect(page.getByRole("table", { name: "Grilles de créneaux" })).toBeVisible();
  }

  const formulaire = (page: Page, activite: string, jour: number) =>
    page.getByRole("region", { name: `Générer une grille — ${activite}, jour ${jour}` });

  /** Heures de début affichées dans l'aperçu (2e colonne). */
  async function heuresApercu(page: Page): Promise<string[]> {
    const lignes = page.getByLabel("Aperçu de la grille").locator("tbody tr");
    return lignes.locator("td:nth-child(2)").allInnerTexts();
  }

  test("critère 1 : repas J1, 11:20, 12 créneaux, 3 tables, décalage 5, 40 min → grille de prod", async ({ page }) => {
    await ouvrir(page, "INSCRIPTIONS_OUVERTES", grille());

    // Tableau activités × jours, jours triés.
    const tableau = page.getByRole("table", { name: "Grilles de créneaux" });
    await expect(tableau.locator("thead th")).toHaveText(["Activité", "Jour 1", "Jour 2"]);

    await page.getByRole("button", { name: "Générer une grille — Repas, jour 1" }).click();
    const form = formulaire(page, "Repas", 1);
    // Pré-remplissage : capacité et durée de l'activité, nombre = nbPlacesMax de l'édition (16 dans le mock).
    await expect(form.getByLabel("Places en parallèle")).toHaveValue("3");
    await expect(form.getByLabel("Durée (min)")).toHaveValue("40");
    await expect(form.getByLabel("Nombre de créneaux")).toHaveValue("16");

    await form.getByLabel("Heure de début").fill("11:20");
    await form.getByLabel("Nombre de créneaux").fill("12");
    await form.getByLabel("Décalage (min)").fill("5");

    const creer = form.getByRole("button", { name: /^Créer/ });
    await expect(creer).toBeDisabled();
    await form.getByRole("button", { name: "Aperçu" }).click();
    await expect.poll(() => heuresApercu(page)).toEqual(HEURES_REPAS_J1);
    await expect(form.getByLabel("Aperçu de la grille")).toContainText(
      "12 créneau(x) de 40 min, 3 place(s) en parallèle, décalage de 5 min.",
    );
    // Aperçu sans écriture.
    expect(mock.getCreneaux()).toHaveLength(0);

    await expect(creer).toHaveText("Créer 12 créneau(x)");
    await creer.click();
    await expect(form.getByRole("status")).toHaveText("12 créneau(x) créé(s).");

    const ecritures = mock.postBodies.filter((p) => p.url === "/parametres-sportifs/1/creneaux-activite/grille");
    expect(ecritures).toHaveLength(1);
    expect(ecritures[0]).toMatchObject({
      status: 201,
      body: {
        activiteId: 10,
        jourId: 1,
        heureDebut: paris(J1, "11:20"),
        nbCreneaux: 12,
        capacite: 3,
        decalageMin: 5,
        dureeMin: 40,
        remplacerLibres: false,
      },
    });
    expect(mock.getCreneaux().map((c) => c.heureDebut)).toEqual(HEURES_REPAS_J1.map((h) => paris(J1, h)));

    // Liste des créneaux relue (invalidation) : le tableau compte les 12 libres.
    const ligneRepas = tableau.getByRole("row", { name: /Repas/ });
    await expect(ligneRepas.locator("td").first()).toContainText("12 libre(s)");
  });

  test("aperçu périmé : toute modification après l'aperçu désactive « Créer »", async ({ page }) => {
    await ouvrir(page, "INSCRIPTIONS_OUVERTES", grille());
    await page.getByRole("button", { name: "Générer une grille — Repas, jour 1" }).click();
    const form = formulaire(page, "Repas", 1);
    await form.getByRole("button", { name: "Aperçu" }).click();
    const creer = form.getByRole("button", { name: /^Créer/ });
    await expect(creer).toBeEnabled();
    await form.getByLabel("Décalage (min)").fill("5");
    await expect(creer).toBeDisabled();
  });

  test("critère 2 : challenge J1, 2 créneaux à 9:30 puis 10 à 14:30, 1 place, 40 min", async ({ page }) => {
    await ouvrir(page, "INSCRIPTIONS_OUVERTES", grille());
    await page.getByRole("button", { name: "Générer une grille — Challenge, jour 1" }).click();
    const form = formulaire(page, "Challenge", 1);
    await expect(form.getByLabel("Places en parallèle")).toHaveValue("1");

    await form.getByLabel(/Répartir en plages/).check();
    const plages = form.getByRole("list", { name: "Plages" }).locator("li");
    await expect(plages.nth(0).getByLabel("Créneaux")).toHaveValue("2");
    await expect(plages.nth(0).getByLabel("À partir de")).toHaveValue("09:30");
    await expect(plages.nth(1).getByLabel("À partir de")).toHaveValue("14:30");
    await plages.nth(1).getByLabel("Créneaux").fill("10");

    await form.getByRole("button", { name: "Aperçu" }).click();
    await expect
      .poll(() => heuresApercu(page))
      .toEqual(["09:30", "10:10", "14:30", "15:10", "15:50", "16:30", "17:10", "17:50", "18:30", "19:10", "19:50", "20:30"]);
    // Jour jusqu'à 21:00 : le créneau de 20:30 (fin 21:10) sort de la journée.
    await expect(form.getByLabel("Aperçu de la grille").getByRole("status")).toContainText(
      "1 hors de la plage horaire du jour.",
    );
    await expect(form.getByText("hors journée")).toHaveCount(1);

    await form.getByRole("button", { name: "Créer 12 créneau(x)" }).click();
    await expect(form.getByRole("status")).toHaveText("12 créneau(x) créé(s).");
    const ecriture = mock.postBodies.find((p) => p.url === "/parametres-sportifs/1/creneaux-activite/grille");
    expect(ecriture?.body).toMatchObject({
      activiteId: 11,
      plages: [
        { debut: paris(J1, "09:30"), nbCreneaux: 2 },
        { debut: paris(J1, "14:30"), nbCreneaux: 10 },
      ],
      capacite: 1,
    });
    expect(ecriture?.body).not.toHaveProperty("heureDebut");
  });

  test("critère 3 : « remplacer » ne supprime que les LIBRE de l'activité ce jour-là", async ({ page }) => {
    await ouvrir(
      page,
      "INSCRIPTIONS_OUVERTES",
      grille([
        creneau(1, 10, J1, "11:20"), // repas J1 libre → remplacé
        creneau(2, 10, J1, "12:00"), // repas J1 libre → remplacé
        creneau(3, 10, J1, "11:25", { statut: "CONFIRME", equipeId: 7, equipeLabel: "Rennes" }), // conservé
        creneau(4, 11, J1, "11:20"), // challenge J1 → autre activité, conservé
        creneau(5, 10, J2, "11:20"), // repas J2 → autre jour, conservé
      ]),
    );
    const ligneRepas = page.getByRole("table", { name: "Grilles de créneaux" }).getByRole("row", { name: /Repas/ });
    await expect(ligneRepas.locator("td").first()).toHaveText(/2 libre\(s\), 1 confirmé\(s\)/);

    await page.getByRole("button", { name: "Générer une grille — Repas, jour 1" }).click();
    const form = formulaire(page, "Repas", 1);
    await form.getByLabel("Heure de début").fill("11:20");
    await form.getByLabel("Nombre de créneaux").fill("12");
    await form.getByLabel("Décalage (min)").fill("5");
    await form.getByLabel(/Remplacer les créneaux libres/).check();
    await form.getByRole("button", { name: "Aperçu" }).click();

    const apercu = form.getByLabel("Aperçu de la grille");
    await expect(apercu).toContainText("2 créneau(x) libre(s) existant(s) seront remplacés.");
    await expect(apercu).toContainText("1 créneau(x) confirmé(s) conservé(s).");
    // Le confirmé (11:25–12:05) reste compté dans les chevauchements ; les libres remplacés, non.
    const badges = apercu.locator("tbody span", { hasText: /^chevauche n°/ });
    await expect(badges).toHaveText(["chevauche n° 3", "chevauche n° 3", "chevauche n° 3", "chevauche n° 3"]);

    await form.getByRole("button", { name: "Créer 12 créneau(x)" }).click();
    await expect(form.getByRole("status")).toHaveText("12 créneau(x) créé(s), 2 créneau(x) libre(s) remplacé(s).");

    const ids = mock.getCreneaux().map((c) => c.id);
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(2);
    expect(ids).toEqual(expect.arrayContaining([3, 4, 5]));
    expect(mock.getCreneaux().filter((c) => c.activiteId === 10 && c.date.startsWith(J1))).toHaveLength(13);
    await expect(ligneRepas.locator("td").first()).toHaveText(/12 libre\(s\), 1 confirmé\(s\)/);
  });

  test("critère 4 : tournoi démarré → lecture seule, aucune action « Générer une grille »", async ({ page }) => {
    await ouvrir(page, "TOURNOI_DEMARRE", grille([creneau(1, 10, J1, "11:20", { dureeMin: 30 })]));
    await expect(page.getByRole("status").first()).toContainText(MESSAGE_FORMULE_FIGEE);
    await expect(page.getByRole("button", { name: /^Générer une grille/ })).toHaveCount(0);
    // Le bandeau de recalage n'est pas proposé en lecture seule.
    await expect(page.getByRole("status", { name: "Grilles à recaler" })).toHaveCount(0);
  });

  test("critère 4 : formule figée entre l'aperçu et la création → 409 affiché, rien n'est écrit", async ({ page }) => {
    await ouvrir(page, "CLOTUREE", grille());
    await page.getByRole("button", { name: "Générer une grille — Repas, jour 1" }).click();
    const form = formulaire(page, "Repas", 1);
    await form.getByRole("button", { name: "Aperçu" }).click();
    await expect(form.getByRole("button", { name: /^Créer/ })).toBeEnabled();

    // Le tournoi est lancé depuis un autre poste (planning publié d'abord, spec cloture-2).
    const p = await fetch(`http://localhost:${MOCK_PORT}/inscription/editions/1/publier-planning`, { method: "POST" });
    expect(p.ok).toBe(true);
    const r = await fetch(`http://localhost:${MOCK_PORT}/inscription/editions/1/demarrer-tournoi`, { method: "POST" });
    expect(r.ok).toBe(true);
    expect(mock.getEtape()).toBe("TOURNOI_DEMARRE");

    await form.getByRole("button", { name: /^Créer/ }).click();
    await expect.poll(() => mock.postBodies.filter((p) => p.status === 409).length).toBe(1);
    expect(mock.getCreneaux()).toHaveLength(0);
    // useConflitVerrou relit l'édition : l'écran bascule en lecture seule.
    await expect(page.getByText(MESSAGE_FORMULE_FIGEE).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Générer une grille/ })).toHaveCount(0);
  });

  test("recalage : durée changée au catalogue → bandeau, « Régénérer » pré-remplit, puis le bandeau disparaît", async ({ page }) => {
    // Grille repas J1 créée à 40 min, catalogue passé à 45 min.
    const anciens = ["11:20", "11:25", "11:30", "12:00", "12:05", "12:10"].map((h, i) => creneau(i + 1, 10, J1, h));
    await ouvrir(page, "INSCRIPTIONS_OUVERTES", grille(anciens, [{ ...REPAS, dureeParEquipeMin: 45 }, CHALLENGE]));

    const bandeau = page.getByRole("status", { name: "Grilles à recaler" });
    await expect(bandeau).toContainText("Repas, jour 1 : 6 créneau(x) de 40 min (catalogue : 45 min)");
    await bandeau.getByRole("button", { name: "Régénérer la grille" }).click();

    const form = formulaire(page, "Repas", 1);
    await expect(form.getByLabel("Heure de début")).toHaveValue("11:20");
    await expect(form.getByLabel("Nombre de créneaux")).toHaveValue("6");
    await expect(form.getByLabel("Places en parallèle")).toHaveValue("3");
    await expect(form.getByLabel("Décalage (min)")).toHaveValue("5");
    await expect(form.getByLabel("Durée (min)")).toHaveValue("45");
    await expect(form.getByLabel(/Remplacer les créneaux libres/)).toBeChecked();

    await form.getByRole("button", { name: "Aperçu" }).click();
    await expect.poll(() => heuresApercu(page)).toEqual(["11:20", "11:25", "11:30", "12:05", "12:10", "12:15"]);
    await form.getByRole("button", { name: "Créer 6 créneau(x)" }).click();
    await expect(form.getByRole("status")).toHaveText("6 créneau(x) créé(s), 6 créneau(x) libre(s) remplacé(s).");

    await expect(bandeau).toHaveCount(0);
    expect(mock.getCreneaux().every((c) => c.dureeMin === 45)).toBe(true);
  });
});
