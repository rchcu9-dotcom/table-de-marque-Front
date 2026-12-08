import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { CreneauActivitePublic } from "../../api/tournoi";
import PlanningCalendairePage from "../PlanningCalendairePage";
import { creneauxLocaux } from "../../utils/__tests__/ficheEquipe.fixture";

/**
 * Spec ux-planning-calendaire-et-timeline — R1 (jour du tournoi), R3 (abréviation d'un bloc
 * étroit) et R5 (hauteur de la grille, légende « Maintenant »). Formule locale 2027 :
 * samedi J1, axe 08:00–20:00 (720 min sur 1500 px), 6 lignes d'équipe.
 */

let creneaux: CreneauActivitePublic[] = [];
let hauteurZone = 0;

vi.mock("../../hooks/useStructureTournoi", async () => {
  const { structureLocale } = await import("../../utils/__tests__/ficheEquipe.fixture");
  const data = structureLocale();
  return { useStructureTournoi: () => ({ data, isLoading: false, isError: false }) };
});

vi.mock("../../hooks/useMatches", async () => {
  const { matchsLocaux } = await import("../../utils/__tests__/ficheEquipe.fixture");
  const data = matchsLocaux();
  return { useMatchesFiltered: () => ({ data, isLoading: false, isError: false }) };
});

vi.mock("../../hooks/useCreneauxActivitePublics", () => ({
  useCreneauxActivitePublics: () => ({ data: creneaux, isLoading: false, isError: false }),
}));

const descripteurOrigine = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");

beforeAll(() => {
  // jsdom ne fait pas de mise en page : la hauteur disponible de la zone défilante est simulée.
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.testid === "calendrier-defilement" ? hauteurZone : 0;
    },
  });
});

afterAll(() => {
  if (descripteurOrigine) Object.defineProperty(HTMLElement.prototype, "clientHeight", descripteurOrigine);
});

beforeEach(() => {
  creneaux = creneauxLocaux();
  hauteurZone = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

function renderPage(maintenant: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(maintenant));
  return render(
    <MemoryRouter>
      <PlanningCalendairePage />
    </MemoryRouter>,
  );
}

const lignes = () => screen.getAllByTestId("ligne-calendrier-equipe");
const hauteurBarre = () => Number(screen.getAllByTestId("barre-calendrier")[0].querySelector("rect")!.getAttribute("height"));

describe("R5 — hauteur de la grille", () => {
  it("la hauteur de ligne suit la hauteur disponible : (400 − 36 − 10) / 6 = 59 px, barres à la moitié", () => {
    hauteurZone = 400;
    renderPage("2027-05-27T08:00:00Z");

    expect(lignes()).toHaveLength(6);
    for (const l of lignes()) expect(l).toHaveStyle({ height: "59px" });
    expect(hauteurBarre()).toBe(30);
  });

  it("grand écran : plafonnée à 64 px (du vide plutôt que des barres géantes)", () => {
    hauteurZone = 1200;
    renderPage("2027-05-27T08:00:00Z");

    for (const l of lignes()) expect(l).toHaveStyle({ height: "64px" });
    expect(hauteurBarre()).toBe(32);
  });

  it("petit écran : jamais sous 44 px", () => {
    hauteurZone = 200;
    renderPage("2027-05-27T08:00:00Z");

    for (const l of lignes()) expect(l).toHaveStyle({ height: "44px" });
  });
});

describe("R5 — légende « Maintenant » seulement si la ligne est dessinée", () => {
  it("jour du tournoi, heure dans l'axe (14:00) : ligne et légende", () => {
    renderPage("2027-05-29T12:00:00Z");

    expect(screen.getByTestId("ligne-maintenant")).toBeInTheDocument();
    expect(screen.getByTestId("legende-maintenant")).toBeInTheDocument();
  });

  it("jour du tournoi, heure hors de l'axe (21:30, axe jusqu'à 20:00) : ni ligne ni légende", () => {
    renderPage("2027-05-29T19:30:00Z");

    expect(screen.queryByTestId("ligne-maintenant")).not.toBeInTheDocument();
    expect(screen.queryByTestId("legende-maintenant")).not.toBeInTheDocument();
  });

  it("jour du tournoi, avant l'ouverture (06:30) : ni ligne ni légende", () => {
    renderPage("2027-05-29T04:30:00Z");

    expect(screen.queryByTestId("ligne-maintenant")).not.toBeInTheDocument();
    expect(screen.queryByTestId("legende-maintenant")).not.toBeInTheDocument();
  });
});

describe("R1 — position initiale le jour du tournoi (formule littérale de la spec)", () => {
  const scrollLeft = () => screen.getByTestId("calendrier-defilement").scrollLeft;

  it("avant le premier match (08:45) : maintenant − 30 → 08:15, soit (495 − 480) / 720 × 1500 px", () => {
    renderPage("2027-05-29T06:45:00Z");
    expect(scrollLeft()).toBeCloseTo(31.25, 1);
  });

  it("en cours de journée (14:00) : premier événement du jour, 09:00 → 125 px (decisions.json #1796700996478)", () => {
    renderPage("2027-05-29T12:00:00Z");
    expect(scrollLeft()).toBeCloseTo(125, 1);
  });

  it("hors jour du tournoi : premier événement − 15 min → 08:45 → 93,75 px", () => {
    renderPage("2027-05-27T08:00:00Z");
    expect(scrollLeft()).toBeCloseTo(93.75, 1);
  });
});

describe("R3 — abréviation d'un bloc étroit, infobulle complète", () => {
  it("Repas de 10 min (≈ 21 px) : « R » dans le bloc, « Repas · 12:40–12:50 » en infobulle", () => {
    creneaux = creneauxLocaux().map((c) =>
      c.id === 201 ? { ...c, fin: "2027-05-29T10:50:00+00:00" } : c,
    );
    renderPage("2027-05-27T08:00:00Z");

    const barre = screen
      .getAllByTestId("barre-calendrier")
      .find((b) => b.querySelector("title")?.textContent === "Repas · 12:40–12:50")!;
    expect(barre.querySelector("text")?.textContent).toBe("R");
  });

  it("bloc trop étroit même pour l'abréviation (2 min) : pas de texte, l'infobulle reste", () => {
    creneaux = creneauxLocaux().map((c) =>
      c.id === 201 ? { ...c, fin: "2027-05-29T10:42:00+00:00" } : c,
    );
    renderPage("2027-05-27T08:00:00Z");

    const barre = screen
      .getAllByTestId("barre-calendrier")
      .find((b) => b.querySelector("title")?.textContent === "Repas · 12:40–12:42")!;
    expect(barre.querySelector("text")).toBeNull();
  });
});
