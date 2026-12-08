import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Tournament5v5Page from "../Tournament5v5Page";
import sourcePage from "../Tournament5v5Page.tsx?raw";
import SiCompetition from "../../components/tournoi/SiCompetition";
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
import {
  classementsFormuleLocale,
  FL,
  FL_SEPAREES,
  matchsFormuleLocale,
  structureFormuleLocale,
} from "../../utils/__tests__/formuleLocale.fixture";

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
const scrollToMock = vi.fn();

function avecFormuleLocale(options: { samediJoue?: boolean; finalesSeparees?: boolean } = {}) {
  mockStructure = structureFormuleLocale({ finalesSeparees: options.finalesSeparees });
  mockMatches = matchsFormuleLocale({ samediJoue: options.samediJoue });
  mockClassements = classementsFormuleLocale({ samediJoue: options.samediJoue });
  // Samedi joué → dimanche matin ; sinon samedi matin, avant le premier match.
  vi.setSystemTime(new Date(options.samediJoue ? "2027-05-30T05:00:00.000Z" : "2027-05-29T05:00:00.000Z"));
}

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
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: scrollToMock, writable: true });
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

  it("CA1 : une section par phase (noms admin) et par jour : 4 poules le samedi ; demis, finale, petite finale, match de classement le dimanche", () => {
    renderPage();
    expect(screen.getByTestId("tournoi-5v5-graphe")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Samedi" }));

    expect(titresSections()).toEqual(["Phase de poules — Samedi"]);
    const poules = screen.getByTestId(`phase-${PHASE_POULES}`);
    expect(within(poules).getAllByTestId("badge-nature").map((b) => b.textContent)).toEqual(["Poule", "Poule", "Poule", "Poule"]);
    expect(within(poules).getByTestId(`groupe-classement-${G.POULE_1}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dimanche" }));
    expect(titresSections()).toEqual(["Tableau final — Dimanche"]);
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

  it("A9 / ergonomie A2 : jour initial = jour du prochain match (focus momentum) ; une seule phase ce jour-là → pas de badges de phase", () => {
    renderPage();
    expect(titresSections()).toEqual(["Tableau final — Dimanche"]);
    expect(screen.queryByTestId("badges-phases")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("badges-jours")).getByRole("button", { name: "Dimanche" })).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByTestId("badges-jours")).getByRole("button", { name: "Samedi" })).toHaveAttribute("aria-pressed", "false");
  });

  it("A9 : match en direct en poule → la phase de poules est sélectionnée", () => {
    mockMatches = matchsGraphe().map((m) => (m.id === "3" ? { ...m, status: "ongoing" as const } : m));
    renderPage();
    expect(titresSections()).toEqual(["Phase de poules — Samedi"]);
  });

  it("CA6 : badges de phase = « Toutes » + phases du jour, dans l'ordre ; filtre et « Toutes » réaffiche tout", () => {
    avecFormuleLocale({ samediJoue: true });
    renderPage();
    // Focus = premier match à venir (poule A, dimanche) : Dimanche + Phase de poules.
    expect(badgesPhases().map((b) => b.textContent)).toEqual(["Toutes", "Phase de poules", "Phase finale"]);
    expect(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Phase de poules" })).toHaveAttribute("aria-pressed", "true");
    expect(titresSections()).toEqual(["Phase de poules — Dimanche"]);
    fireEvent.click(screen.getByRole("button", { name: "Phase finale" }));
    expect(titresSections()).toEqual(["Phase finale — Dimanche"]);
    fireEvent.click(screen.getByRole("button", { name: "Toutes" }));
    expect(titresSections()).toEqual(["Phase de poules — Dimanche", "Phase finale — Dimanche"]);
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

  it("ergonomie A2 : clic sur un jour → phase remise à « Toutes », liste ramenée en haut", () => {
    avecFormuleLocale({ samediJoue: true });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Phase finale" }));
    scrollToMock.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Samedi" }));
    expect(screen.getByRole("button", { name: "Samedi" })).toHaveAttribute("aria-pressed", "true");
    expect(scrollToMock).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    // La zone remontée est celle qui défile (elle contient le momentum).
    expect(scrollToMock.mock.contexts.at(-1) as HTMLElement).toContainElement(screen.getByTestId("tournament-momentum"));
    // Samedi : seule la phase de poules, donc pas de badges de phase.
    expect(titresSections()).toEqual(["Phase de poules — Samedi · suite dimanche"]);
    fireEvent.click(screen.getByRole("button", { name: "Dimanche" }));
    expect(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "true");
    expect(titresSections()).toHaveLength(2);
  });

  it("CA7 : avant résolution, libellés d'attente ; après validation, équipes réelles", () => {
    const { unmount } = renderPage();
    const demi = screen.getByTestId(`groupe-${G.DEMI_1}`);
    expect(within(demi).getByText("1er Groupe 1")).toBeInTheDocument();
    expect(within(screen.getByTestId(`groupe-${G.FINALE}`)).getByText("Vainqueur Demi 1")).toBeInTheDocument();
    unmount();

    mockMatches = matchsGraphe({ resolus: true, finaleTerminee: true });
    renderPage();
    expect(within(screen.getByTestId(`groupe-${G.DEMI_1}`)).getByText("Rennes")).toBeInTheDocument();
    expect(within(screen.getByTestId(`groupe-${G.FINALE}`)).getByText("Rennes")).toHaveClass("text-emerald-300");
  });

  // Spec ux-libelles-placeholders-groupes-statuts — R1, R2, R4.
  it("phase finale non résolue : pastilles neutres (jamais « 1E », « VA », « PE ») et titres de groupe selon la nature", () => {
    mockMatches = matchsGraphe().map((m) =>
      m.id === "14" ? { ...m, teamA: "Perdant Groupe Demi 1", teamB: "Perdant Groupe Demi 2" } : m,
    );
    renderPage();
    const demi = screen.getByTestId(`groupe-${G.DEMI_1}`);
    expect(within(demi).getAllByTestId("pastille-attente")).toHaveLength(2);
    expect(within(demi).getByRole("heading", { level: 3 })).toHaveTextContent("Demi-finale 1");
    const finale = screen.getByTestId(`groupe-${G.FINALE}`);
    expect(within(finale).getAllByTestId("pastille-attente")).toHaveLength(2);
    expect(finale.textContent).not.toMatch(/\b(VA|1E|PE)\b/);
    const petite = screen.getByTestId(`groupe-${G.PETITE_FINALE}`);
    expect(within(petite).getByText("Perdant Demi 1")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Groupe Demi|Groupe Poule/);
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
    // Prochain match de Rennes = sa demi (dimanche) ; sa poule est au samedi.
    const groupes = () => screen.getAllByTestId(/^groupe-\d+$/).map((el) => el.getAttribute("data-testid"));
    expect(groupes()).toEqual([`groupe-${G.DEMI_1}`]);
    fireEvent.click(screen.getByRole("button", { name: "Samedi" }));
    expect(groupes()).toEqual([`groupe-${G.POULE_1}`]);
  });

  it("équipe suivie sans aucun groupe → message « Aucun match à afficher »", () => {
    selectedTeam = { id: "Inconnue", name: "Inconnue" };
    mockMatches = matchsGraphe();
    mockMomentum = [];
    renderPage();
    expect(screen.getByText("Aucun match à afficher.")).toBeInTheDocument();
  });

  // Spec ux-page-tournoi-5v5-ergonomie — CA2, CA3, CA4, R5.
  it("CA2 : Samedi → seuls les matchs du samedi (12 par poule), titre « … · suite dimanche »", () => {
    avecFormuleLocale();
    renderPage();
    // Aucun résultat, focus = premier match (samedi).
    expect(screen.getByRole("button", { name: "Samedi" })).toHaveAttribute("aria-pressed", "true");
    expect(titresSections()).toEqual(["Phase de poules — Samedi · suite dimanche"]);
    for (const id of [FL.POULE_A, FL.POULE_B]) {
      expect(screen.getByTestId(`groupe-${id}`).querySelectorAll("div.cursor-pointer")).toHaveLength(12);
    }
    fireEvent.click(screen.getByRole("button", { name: "Dimanche" }));
    expect(screen.getByTestId(`groupe-${FL.POULE_A}`).querySelectorAll("div.cursor-pointer")).toHaveLength(3);
  });

  it("CA3 : Dimanche + Toutes → « Demi-finales et classement » avant « Finales »", () => {
    avecFormuleLocale({ samediJoue: true, finalesSeparees: true });
    renderPage();
    fireEvent.click(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Toutes" }));
    expect(titresSections()).toEqual([
      "Phase de poules — Dimanche",
      "Demi-finales et classement — Dimanche",
      "Finales — Dimanche",
    ]);
    expect(badgesPhases().map((b) => b.textContent)).toEqual(["Toutes", "Phase de poules", "Demi-finales et classement", "Finales"]);
    const ids = screen.getAllByTestId(/^phase-\d+$/).map((s) => s.getAttribute("data-testid"));
    expect(ids.indexOf(`phase-${FL_SEPAREES.PHASE_DEMIS}`)).toBeLessThan(ids.indexOf(`phase-${FL_SEPAREES.PHASE_FINALES}`));
  });

  it("CA4 : avant tout résultat, aucun classement de poule n'affiche « 1 » pour plus d'une équipe ; mention affichée", () => {
    avecFormuleLocale();
    renderPage();
    for (const id of [FL.POULE_A, FL.POULE_B]) {
      const table = screen.getByTestId(`groupe-classement-${id}`);
      const rangs = within(table).getAllByRole("row").slice(1).map((r) => r.firstElementChild!.textContent);
      expect(rangs).toHaveLength(6);
      expect(rangs.filter((r) => r === "1").length).toBeLessThanOrEqual(1);
      expect(within(table).getByTestId("classement-vierge-mention")).toHaveTextContent("Classement après le premier match");
    }
  });

  it("CA4 : après les matchs du samedi, rangs du back et plus de mention", () => {
    avecFormuleLocale({ samediJoue: true });
    renderPage();
    const table = screen.getByTestId(`groupe-classement-${FL.POULE_A}`);
    expect(within(table).getAllByRole("row").slice(1).map((r) => r.firstElementChild!.textContent)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(screen.queryByTestId("classement-vierge-mention")).not.toBeInTheDocument();
  });

  it("R5 : rangées libellées « Jour : » et « Phase : »", () => {
    avecFormuleLocale({ samediJoue: true });
    renderPage();
    expect(screen.getByRole("group", { name: "Jour" }).textContent).toBe("Jour :SamediDimanche");
    expect(screen.getByRole("group", { name: "Phase" }).textContent).toBe("Phase :ToutesPhase de poulesPhase finale");
  });

  it("édition à un seul jour 5v5 : pas de filtre par jour", () => {
    const st = structureGraphe();
    mockStructure = { ...st, competitions: [{ ...st.competitions[0], jours: ["J1"] }] };
    renderPage();
    fireEvent.click(within(screen.getByTestId("badges-phases")).getByRole("button", { name: "Toutes" }));
    expect(titresSections()).toEqual(["Phase de poules — Samedi", "Tableau final — Dimanche"]);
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

  // Spec ux-pages-et-liens-selon-formule A2 : la garde a quitté la page pour le routeur.
  it("édition sans 5v5 → état vide « Pas de tournoi 5v5 » via la garde SiCompetition", () => {
    mockStructure = { ...structureGraphe(), competitions: [] };
    mockMatches = [];
    render(
      <MemoryRouter>
        <SiCompetition type="5v5">
          <Tournament5v5Page />
        </SiCompetition>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("competition-absente")).toHaveTextContent("Pas de tournoi 5v5 dans cette édition");
  });

  it("la page seule ne porte plus de garde inline (source unique : SiCompetition)", () => {
    expect(sourcePage).not.toMatch(/CompetitionAbsente/);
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
