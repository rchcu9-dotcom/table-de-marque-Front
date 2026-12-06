import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Tournament5v5Page from "../Tournament5v5Page";
import sourcePage from "../Tournament5v5Page.tsx?raw";
import type { Match } from "../../api/match";
import type { ClassementGroupe, StructureTournoi } from "../../api/tournoi";
import {
  classementsGraphe,
  G,
  matchsGraphe,
  PHASE_FINALES,
  PHASE_POULES,
  structure2026Legacy,
  structureGraphe,
} from "../../utils/__tests__/tournoi5v5.fixture";

// Spec tournoi-5v5-selon-formule-sportive — page en mode « graphe » (CA1, 5, 6, 7, 8, 12) et bascule legacy (A7).

let mockStructure: StructureTournoi | undefined;
let mockMatches: Match[] = [];
let mockMomentum: Match[] | undefined;
let mockClassements: ClassementGroupe[] = [];
let selectedTeam: { id: string; name: string; logoUrl?: string } | null = null;

const normaliser = (v?: string | null) => (v ?? "").trim().toLowerCase();
const filtrer = (source: Match[], teamId?: string) =>
  teamId ? source.filter((m) => normaliser(m.teamA) === normaliser(teamId) || normaliser(m.teamB) === normaliser(teamId)) : source;

vi.mock("../../hooks/useMatches", () => ({
  useMatchesFiltered: (f: { teamId?: string } = {}) => ({ data: filtrer(mockMatches, f.teamId), isLoading: false, isError: false }),
  useMomentumMatches: (f: { teamId?: string } = {}) => ({
    data: mockMomentum ?? filtrer(mockMatches, f.teamId),
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useClassementsGroupes", () => ({
  useClassementsGroupes: () => ({ data: mockClassements, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useClassement", () => ({
  useClassement: () => ({ data: undefined, isLoading: false, isError: false }),
  useJ3FinalSquares: () => ({ data: undefined, isLoading: false, isError: false }),
}));
vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({ selectedTeam }),
}));
vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [], isLoading: false }),
}));

const scrollIntoViewMock = vi.fn();

function renderPage() {
  return render(
    <MemoryRouter>
      <Tournament5v5Page />
    </MemoryRouter>,
  );
}

const titresSections = () => screen.queryAllByTestId(/^phase-\d+$/).map((s) => within(s).getByRole("heading", { level: 2 }).textContent);
const badgesPhases = () => within(screen.getByTestId("badges-phases")).getAllByRole("button");

describe("Tournament5v5Page — mode graphe", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { value: scrollIntoViewMock, writable: true });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });

  beforeEach(() => {
    mockStructure = structureGraphe();
    mockMatches = matchsGraphe();
    mockMomentum = undefined;
    mockClassements = classementsGraphe();
    selectedTeam = null;
    scrollIntoViewMock.mockClear();
    // Dimanche matin (J2) : poules jouées la veille, tableau final à venir.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-05-16T06:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("CA1 : après « Toutes », une section par phase (noms admin), 4 poules, 2 demis, finale, petite finale, match de classement", () => {
    renderPage();
    expect(screen.getByTestId("tournoi-5v5-graphe")).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Toutes" }));

    expect(titresSections()).toEqual(["Tableau final — Dimanche", "Phase de poules — Samedi"]);
    const poules = screen.getByTestId(`phase-${PHASE_POULES}`);
    expect(within(poules).getAllByTestId("badge-nature").map((b) => b.textContent)).toEqual(["Poule", "Poule", "Poule", "Poule"]);
    expect(within(poules).getByTestId(`groupe-classement-${G.POULE_1}`)).toBeInTheDocument();

    const finales = screen.getByTestId(`phase-${PHASE_FINALES}`);
    expect(within(finales).getAllByTestId("badge-nature").map((b) => b.textContent)).toEqual([
      "Demi-finale",
      "Demi-finale",
      "Match de classement",
      "Petite finale",
      "Finale",
    ]);
    expect(within(screen.getByTestId(`groupe-${G.FINALE}`)).getByTestId("groupe-places")).toHaveTextContent("1re place");
    expect(within(screen.getByTestId(`groupe-${G.PETITE_FINALE}`)).getByTestId("groupe-places")).toHaveTextContent("3e place");
  });

  it("A9 : sélection initiale = phase du prochain match (focus momentum) ; badge actif", () => {
    renderPage();
    expect(titresSections()).toEqual(["Tableau final — Dimanche"]);
    expect(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Tableau final" })).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByTestId("badges-jours")).getByRole("button", { name: "Dimanche" })).toHaveAttribute("aria-pressed", "true");
  });

  it("A9 : match en direct en poule → la phase de poules est sélectionnée", () => {
    mockMatches = matchsGraphe().map((m) => (m.id === "3" ? { ...m, status: "ongoing" as const } : m));
    renderPage();
    expect(titresSections()).toEqual(["Phase de poules — Samedi"]);
  });

  it("CA6 : badges de phase = « Toutes » + noms de l'admin, dans l'ordre ; filtre et « Toutes » réaffiche tout", () => {
    renderPage();
    expect(badgesPhases().map((b) => b.textContent)).toEqual(["Toutes", "Phase de poules", "Tableau final"]);
    fireEvent.click(screen.getByRole("button", { name: "Phase de poules" }));
    expect(titresSections()).toEqual(["Phase de poules — Samedi"]);
    fireEvent.click(screen.getByRole("button", { name: "Toutes" }));
    expect(titresSections()).toHaveLength(2);
  });

  it("CA5 : édition à 2 jours → 2 badges ; à 4 jours → 4 badges, libellés de l'édition", () => {
    const { unmount } = renderPage();
    expect(within(screen.getByTestId("badges-jours")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Samedi", "Dimanche"]);
    unmount();
    mockStructure = structureGraphe({ jours4: true });
    renderPage();
    expect(within(screen.getByTestId("badges-jours")).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Samedi",
      "Dimanche",
      "Lundi",
      "Mardi",
    ]);
  });

  it("A9 : clic sur un jour → filtre remis à « Toutes » et défilement vers la première section de ce jour", async () => {
    renderPage();
    scrollIntoViewMock.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Samedi" }));
    expect(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Samedi" })).toHaveAttribute("aria-pressed", "true");
    expect(titresSections()).toHaveLength(2);
    await waitFor(() => expect(scrollIntoViewMock).toHaveBeenCalledWith(expect.objectContaining({ block: "start" })));
    const section = scrollIntoViewMock.mock.contexts.at(-1) as HTMLElement;
    expect(section).toHaveAttribute("data-testid", `phase-${PHASE_POULES}`);
  });

  it("CA7 : avant résolution, libellés d'attente ; après validation, équipes réelles", () => {
    const { unmount } = renderPage();
    const demi = screen.getByTestId(`groupe-${G.DEMI_1}`);
    expect(within(demi).getByText("1er Groupe 1")).toBeInTheDocument();
    expect(within(screen.getByTestId(`groupe-${G.FINALE}`)).getByText("Vainqueur Demi 1")).toBeInTheDocument();
    unmount();

    mockMatches = matchsGraphe({ resolus: true, finaleTerminee: true });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Toutes" }));
    expect(within(screen.getByTestId(`groupe-${G.DEMI_1}`)).getByText("Rennes")).toBeInTheDocument();
    expect(within(screen.getByTestId(`groupe-${G.FINALE}`)).getByText("Rennes")).toHaveClass("text-emerald-300");
  });

  it("CA8 : équipe suivie → seules ses cartes de groupe sont visibles", () => {
    selectedTeam = { id: "Rennes", name: "Rennes" };
    renderPage();
    expect(screen.getByText("Équipe suivie : Rennes")).toBeInTheDocument();
    // Rennes n'apparaît que dans le Groupe 1 (demis non résolues) : une seule phase, pas de badges de phase.
    expect(screen.queryByTestId("badges-phases")).not.toBeInTheDocument();
    expect(titresSections()).toEqual(["Phase de poules — Samedi"]);
    expect(screen.getAllByTestId(/^groupe-\d+$/).map((el) => el.getAttribute("data-testid"))).toEqual([`groupe-${G.POULE_1}`]);
  });

  it("CA8 : équipe suivie, demi résolue → sa demi apparaît aussi", () => {
    selectedTeam = { id: "Rennes", name: "Rennes" };
    mockMatches = matchsGraphe({ resolus: true });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Toutes" }));
    expect(screen.getAllByTestId(/^groupe-\d+$/).map((el) => el.getAttribute("data-testid"))).toEqual([
      `groupe-${G.DEMI_1}`,
      `groupe-${G.POULE_1}`,
    ]);
  });

  it("équipe suivie sans aucun groupe → message « Aucun match à afficher »", () => {
    selectedTeam = { id: "Inconnue", name: "Inconnue" };
    mockMatches = matchsGraphe();
    mockMomentum = [];
    renderPage();
    expect(screen.getByText("Aucun match à afficher.")).toBeInTheDocument();
  });

  it("bloc momentum conservé", () => {
    renderPage();
    expect(screen.getByTestId("tournament-momentum")).toBeInTheDocument();
  });
});

describe("Tournament5v5Page — choix du rendu (A7)", () => {
  beforeEach(() => {
    mockClassements = [];
    mockMomentum = undefined;
    selectedTeam = null;
  });

  it("CA9 : matchs sans groupeId → repli legacy 2026", () => {
    mockStructure = structure2026Legacy();
    mockMatches = matchsGraphe().map((m) => ({ ...m, groupeId: null, groupeNom: null, phaseId: null, phaseNom: null }));
    renderPage();
    expect(screen.queryByTestId("tournoi-5v5-graphe")).not.toBeInTheDocument();
    expect(screen.getByText(/Classements Samedi \(Brassage\)/)).toBeInTheDocument();
  });

  it("structure en chargement → repli legacy (pas de page vide)", () => {
    mockStructure = undefined;
    mockMatches = matchsGraphe();
    renderPage();
    expect(screen.queryByTestId("tournoi-5v5-graphe")).not.toBeInTheDocument();
    expect(screen.queryByTestId("competition-absente")).not.toBeInTheDocument();
  });

  it("édition sans 5v5 → état vide « Pas de tournoi 5v5 »", () => {
    mockStructure = { ...structureGraphe(), competitions: [] };
    mockMatches = [];
    renderPage();
    expect(screen.getByTestId("competition-absente")).toHaveTextContent("Pas de tournoi 5v5");
  });
});

describe("Tournament5v5Page.tsx — CA12 : aucune constante 2026 hors module legacy", () => {
  const source = sourcePage
    // Commentaires exclus : seule la logique compte.
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

  it("pas de codes jour J1/J2/J3 en dur", () => {
    expect(source).not.toMatch(/["'`]J[1-3]["'`]/);
  });

  it("pas de codes de poule A–L en dur ni de constantes legacy", () => {
    expect(source).not.toMatch(/["'`][A-L]["'`]/);
    expect(source).not.toMatch(/BRASSAGE_LEGACY|QUALIF_LEGACY|J3_SQUARE|useJ3FinalSquares|CODES_JOURS/);
  });

  it("pas de « Or » / « Argent »", () => {
    expect(source).not.toMatch(/\bOr\b|Argent/);
  });
});
