import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import MatchDetailPage from "../MatchDetailPage";
import type { Match } from "../../api/match";
import type { ClassementGroupe, StructureTournoi } from "../../api/tournoi";
import {
  classementsGraphe,
  matchsGraphe,
  structure2026Legacy,
  structureGraphe,
} from "../../utils/__tests__/tournoi5v5.fixture";

const baseMatch: Match = {
  id: "1",
  date: "2025-11-29T08:00:00.000Z",
  teamA: "Rennes",
  teamB: "Meudon",
  status: "finished",
  scoreA: 2,
  scoreB: 1,
  pouleCode: "A",
  pouleName: "Poule A",
};

let mockMatch: Match = { ...baseMatch };

const baseAllMatches: Match[] = [
  { ...baseMatch },
  {
    id: "2",
    date: "2025-11-29T09:00:00.000Z",
    teamA: "Paris",
    teamB: "Lyon",
    status: "planned",
    scoreA: null,
    scoreB: null,
    pouleCode: "A",
    pouleName: "Poule A",
  },
];

let mockAllMatches = baseAllMatches.map((m) => ({ ...m }));

vi.mock("../../hooks/useMatches", () => ({
  useMatch: () => ({
    data: mockMatch,
    isLoading: false,
    isError: false,
  }),
  useMatches: () => ({
    data: mockAllMatches,
    isLoading: false,
    isError: false,
  }),
}));

const mockClassement = {
  pouleCode: "A",
  pouleName: "Poule A",
  equipes: [
    {
      id: "Rennes",
      name: "Rennes",
      logoUrl: "https://example.com/logo.png",
      rang: 1,
      points: 10,
      victoires: 3,
      nuls: 1,
      defaites: 0,
      diff: 5,
      pouleCode: "A",
      pouleName: "Poule A",
    },
  ],
};

const mockJ3Squares = {
  jour: "J3",
  computedAt: "2026-05-25T10:00:00.000Z",
  carres: [
    {
      dbCode: "I",
      label: "Carré Or 1",
      placeRange: "1..4",
      matches: [
        {
          id: "1",
          date: "2025-11-29T08:00:00.000Z",
          status: "finished",
          teamA: { id: "rennes", name: "Rennes", logoUrl: null },
          teamB: { id: "meudon", name: "Meudon", logoUrl: null },
          scoreA: 2,
          scoreB: 1,
          winnerTeamId: "rennes",
        },
        {
          id: "3",
          date: "2025-11-29T10:00:00.000Z",
          status: "planned",
          teamA: { id: "paris", name: "Paris", logoUrl: null },
          teamB: { id: "lyon", name: "Lyon", logoUrl: null },
          scoreA: null,
          scoreB: null,
          winnerTeamId: null,
        },
        {
          id: "4",
          date: "2025-11-29T12:00:00.000Z",
          status: "planned",
          teamA: { id: "rennes", name: "Rennes", logoUrl: null },
          teamB: { id: "paris", name: "Paris", logoUrl: null },
          scoreA: null,
          scoreB: null,
          winnerTeamId: null,
        },
        {
          id: "5",
          date: "2025-11-29T13:00:00.000Z",
          status: "planned",
          teamA: { id: "meudon", name: "Meudon", logoUrl: null },
          teamB: { id: "lyon", name: "Lyon", logoUrl: null },
          scoreA: null,
          scoreB: null,
          winnerTeamId: null,
        },
      ],
      ranking: [
        { rankInSquare: 1, place: 1, team: { id: "rennes", name: "Rennes", logoUrl: null }, placeholder: null },
        { rankInSquare: 2, place: 2, team: { id: "paris", name: "Paris", logoUrl: null }, placeholder: null },
        { rankInSquare: 3, place: 3, team: { id: "meudon", name: "Meudon", logoUrl: null }, placeholder: null },
        { rankInSquare: 4, place: 4, team: null, placeholder: "En attente du résultat" },
      ],
    },
  ],
};

vi.mock("../../hooks/useMatchLive", () => ({
  useMatchLive: () => ({ data: undefined, isLoading: false }),
  matchLiveQueryKey: (n: number) => ["match-live", n],
}));

// Lien « Ouvrir à la table de marque » (docs/specs/tdm-navigation-acces-operateur.md §2.4) :
// la page lit le rôle de la session. Visiteur par défaut.
let mockRole: string | null = null;
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({ role: mockRole, etape: "TOURNOI_DEMARRE", isLoading: false }),
}));

vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [], isLoading: false }),
}));

vi.mock("../../hooks/useClassement", () => ({
  useClassementForMatch: () => ({
    data: mockClassement,
    isLoading: false,
    isError: false,
  }),
  useClassement: () => ({
    data: mockClassement,
    isLoading: false,
    isError: false,
  }),
  // R6 (spec ux-pages-et-liens-selon-formule) : la page ne demande les carrés J3 qu'en legacy.
  useJ3FinalSquares: (options?: { enabled?: boolean }) => {
    useJ3FinalSquaresSpy(options);
    return options?.enabled === false
      ? { data: undefined, isLoading: false, isError: false }
      : { data: mockJ3Squares, isLoading: false, isError: false };
  },
}));
const useJ3FinalSquaresSpy = vi.fn();

// Spec tournoi-5v5-selon-formule-sportive (A12) : par défaut, aucune structure → chemin legacy.
let mockStructure: StructureTournoi | undefined = undefined;
let mockClassementsGroupes: ClassementGroupe[] = [];
const useClassementsGroupesSpy = vi.fn();
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useClassementsGroupes", () => ({
  useClassementsGroupes: (options?: { enabled?: boolean }) => {
    useClassementsGroupesSpy(options);
    return { data: mockClassementsGroupes, isLoading: false, isError: false };
  },
}));

describe("MatchDetailPage", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      value: vi.fn(),
      writable: true,
    });
  });

  beforeEach(() => {
    mockMatch = { ...baseMatch };
    mockAllMatches = baseAllMatches.map((m) => ({ ...m }));
    mockRole = null;
    mockStructure = undefined;
    mockClassementsGroupes = [];
  });

  it("affiche le score et met en avant l'equipe gagnante", () => {
    render(
      <MemoryRouter initialEntries={["/matches/1"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const scoreBlock = screen.getByTestId("match-score");
    expect(scoreBlock.textContent).toMatch(/Rennes\s*2\s*-\s*1\s*Meudon/i);
  });

  it("affiche le classement de la poule hors contexte J3", () => {
    render(
      <MemoryRouter initialEntries={["/matches/1"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Classement/i)).toBeInTheDocument();
    expect(screen.getByText(/Pts/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Rennes/i).length).toBeGreaterThan(0);
  });

  it("utilise le contexte J3 pour le classement, le slider et les resumes 5v5", () => {
    // R6 : contexte « carrés J3 » réservé à l'archive 2026 (phases legacy du back).
    mockStructure = structure2026Legacy();
    mockMatch = {
      ...mockMatch,
      competitionType: "5v5",
      jour: "J3",
      pouleCode: "I",
      pouleName: "Carré Or 1",
    };
    mockAllMatches = [
      { ...baseAllMatches[0], competitionType: "5v5", jour: "J3", pouleCode: "I", pouleName: "Carré Or 1" },
      { id: "3", date: "2025-11-29T10:00:00.000Z", teamA: "Paris", teamB: "Lyon", status: "planned" as const, scoreA: null, scoreB: null, competitionType: "5v5", jour: "J3", pouleCode: "I", pouleName: "Carré Or 1" },
      { id: "4", date: "2025-11-29T12:00:00.000Z", teamA: "Rennes", teamB: "Paris", status: "planned" as const, scoreA: null, scoreB: null, competitionType: "5v5", jour: "J3", pouleCode: "I", pouleName: "Carré Or 1" },
      { id: "5", date: "2025-11-29T13:00:00.000Z", teamA: "Meudon", teamB: "Lyon", status: "planned" as const, scoreA: null, scoreB: null, competitionType: "5v5", jour: "J3", pouleCode: "I", pouleName: "Carré Or 1" },
      { ...baseAllMatches[1], id: "9", competitionType: "5v5", jour: "J3", pouleCode: "Z", pouleName: "Autre contexte" },
    ];

    render(
      <MemoryRouter initialEntries={["/matches/1"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getAllByText(/I - Carré Or 1/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Matchs du carré I - Carré Or 1/i)).toBeInTheDocument();
    expect(screen.queryByText(/Matchs de la poule/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Poule I - Carré Or 1$/i)).not.toBeInTheDocument();
    expect(screen.getByText(/^Place$/)).toBeInTheDocument();
    expect(screen.getByTestId("poule-slider-card-3")).toBeInTheDocument();
    expect(screen.getByTestId("poule-slider-card-4")).toBeInTheDocument();
    expect(screen.getByTestId("poule-slider-card-5")).toBeInTheDocument();
    expect(screen.getByTestId("summary-card-4")).toBeInTheDocument();
  });

  it("retombe sur le carré J3 via les équipes si le match n'est pas retrouvé par id", () => {
    mockStructure = structure2026Legacy();
    mockMatch = {
      ...mockMatch,
      id: "999",
      competitionType: "5v5",
      jour: "J3",
      pouleCode: "",
      pouleName: "",
    };
    mockAllMatches = [
      { ...baseAllMatches[0], id: "999", competitionType: "5v5", jour: "J3", pouleCode: "", pouleName: "" },
      { id: "4", date: "2025-11-29T12:00:00.000Z", teamA: "Rennes", teamB: "Paris", status: "planned" as const, scoreA: null, scoreB: null, competitionType: "5v5", jour: "J3", pouleCode: "I", pouleName: "Carré Or 1" },
      { id: "5", date: "2025-11-29T13:00:00.000Z", teamA: "Meudon", teamB: "Lyon", status: "planned" as const, scoreA: null, scoreB: null, competitionType: "5v5", jour: "J3", pouleCode: "I", pouleName: "Carré Or 1" },
      { ...baseAllMatches[1], id: "9", competitionType: "5v5", jour: "J3", pouleCode: "Z", pouleName: "Autre contexte" },
    ];

    render(
      <MemoryRouter initialEntries={["/matches/999"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const classementSection = screen.getByTestId("classement-section");
    expect(within(classementSection).getByText("I - Carré Or 1")).toBeInTheDocument();
    expect(within(classementSection).queryByText(/^Poule /i)).not.toBeInTheDocument();
    expect(screen.getByText(/Matchs du carré I - Carré Or 1/i)).toBeInTheDocument();
    expect(screen.getByTestId("poule-slider-card-4")).toBeInTheDocument();
    expect(screen.getByTestId("poule-slider-card-5")).toBeInTheDocument();
    expect(screen.getByTestId("summary-card-5")).toBeInTheDocument();
  });
});

describe("MatchDetailPage — héritage 2026 « J3 = carrés finaux » (spec ux-pages-et-liens-selon-formule R6)", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), writable: true });
  });

  const matchJ3SansGroupe = (): Match => ({
    ...baseMatch,
    competitionType: "5v5",
    jour: "J3",
    pouleCode: "A",
    pouleName: "Poule A",
    groupeId: null,
  });

  beforeEach(() => {
    mockRole = null;
    mockClassementsGroupes = [];
    useJ3FinalSquaresSpy.mockClear();
    mockMatch = matchJ3SansGroupe();
    mockAllMatches = baseAllMatches.map((m) => ({ ...m, competitionType: "5v5", jour: "J3" }));
  });

  function renderPage() {
    return render(
      <MemoryRouter initialEntries={["/matches/1"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("édition à graphe, match 5v5 J3 sans groupe : pas de libellé de carré, carrés J3 non demandés", () => {
    mockStructure = structureGraphe({ jours4: true });
    renderPage();

    expect(screen.queryByText(/Carré Or 1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Matchs du carré/i)).not.toBeInTheDocument();
    expect(useJ3FinalSquaresSpy).toHaveBeenCalled();
    for (const [options] of useJ3FinalSquaresSpy.mock.calls) {
      expect(options).toEqual({ enabled: false });
    }
    // Contexte de poule conservé.
    expect(screen.getByTestId("classement-section")).toBeInTheDocument();
  });

  it("structure non chargée : comportement non-legacy (pas de carré, pas de requête J3)", () => {
    mockStructure = undefined;
    renderPage();

    expect(screen.queryByText(/Matchs du carré/i)).not.toBeInTheDocument();
    for (const [options] of useJ3FinalSquaresSpy.mock.calls) {
      expect(options).toEqual({ enabled: false });
    }
  });

  it("archive 2026 (phases legacy) : carrés J3 demandés et contexte de carré affiché", () => {
    mockStructure = structure2026Legacy();
    renderPage();

    expect(useJ3FinalSquaresSpy).toHaveBeenLastCalledWith({ enabled: true });
    expect(screen.getByText(/Matchs du carré I - Carré Or 1/i)).toBeInTheDocument();
  });

  it("archive 2026, match J2 : pas de contexte de carré ni de requête J3", () => {
    mockStructure = structure2026Legacy();
    mockMatch = { ...matchJ3SansGroupe(), jour: "J2" };
    renderPage();

    expect(useJ3FinalSquaresSpy).toHaveBeenLastCalledWith({ enabled: false });
    expect(screen.queryByText(/Matchs du carré/i)).not.toBeInTheDocument();
  });
});

describe("MatchDetailPage — lien vers la table de marque", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), writable: true });
  });

  beforeEach(() => {
    mockMatch = { ...baseMatch, id: "33" };
    mockAllMatches = baseAllMatches.map((m) => ({ ...m }));
    mockRole = null;
  });

  function rendre(id = "33") {
    render(
      <MemoryRouter initialEntries={[`/matches/${id}`]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it.each(["ORGANISATEUR", "TABLE_DE_MARQUE"])("%s : lien vers /table-de-marque?match=33", (role) => {
    mockRole = role;
    rendre();

    const lien = screen.getByTestId("lien-table-de-marque");
    expect(lien).toHaveTextContent("Ouvrir à la table de marque");
    expect(lien).toHaveAttribute("href", "/table-de-marque?match=33");
  });

  it.each([null, "RESPONSABLE_EQUIPE"])("critère 3 : %s n'a pas de lien", (role) => {
    mockRole = role;
    rendre();

    expect(screen.queryByTestId("lien-table-de-marque")).not.toBeInTheDocument();
  });

  it.each<Match["competitionType"]>(["5v5", "3v3", undefined])("match %s : lien présent", (competitionType) => {
    mockRole = "ORGANISATEUR";
    mockMatch = { ...mockMatch, competitionType };
    rendre();

    expect(screen.getByTestId("lien-table-de-marque")).toBeInTheDocument();
  });

  it("challenge : pas de lien (la table de marque ne gère que les matchs)", () => {
    mockRole = "ORGANISATEUR";
    mockMatch = { ...mockMatch, competitionType: "challenge" };
    rendre();

    expect(screen.queryByTestId("lien-table-de-marque")).not.toBeInTheDocument();
  });

  it("identifiant non numérique : pas de lien", () => {
    mockRole = "ORGANISATEUR";
    mockMatch = { ...mockMatch, id: "abc" };
    rendre("abc");

    expect(screen.queryByTestId("lien-table-de-marque")).not.toBeInTheDocument();
  });
});

describe("MatchDetailPage — match rattaché à un groupe du graphe (A12)", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), writable: true });
  });

  beforeEach(() => {
    mockRole = null;
    mockStructure = structureGraphe();
    mockClassementsGroupes = classementsGraphe();
    mockAllMatches = matchsGraphe();
    useClassementsGroupesSpy.mockClear();
  });

  function renderMatch(id: string) {
    mockMatch = mockAllMatches.find((m) => m.id === id)!;
    return render(
      <MemoryRouter initialEntries={[`/matches/${id}`]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("groupe POULE : « Classement du groupe » avec le nom du groupe, badge Poule et tableau du groupe", () => {
    renderMatch("1");
    const section = screen.getByTestId("classement-section");
    expect(within(section).getByText("Classement du groupe")).toBeInTheDocument();
    expect(within(section).getByText(/Groupe 1/)).toBeInTheDocument();
    expect(within(section).getByTestId("badge-nature")).toHaveTextContent("Poule");
    expect(within(section).getByText("Phase de poules")).toBeInTheDocument();
    // Tableau tiré de useClassementsGroupes (groupe 11) : Rennes, Nantes, Brest — pas les équipes du groupe 2.
    expect(within(section).getByText("Brest")).toBeInTheDocument();
    expect(within(section).queryByText("Lyon")).not.toBeInTheDocument();
    expect(useClassementsGroupesSpy).toHaveBeenCalledWith({ enabled: true });
    // Une poule de brassage n'affiche pas de places disputées.
    expect(within(section).queryByTestId("groupe-places")).not.toBeInTheDocument();
  });

  it("groupe POULE : une ligne en attente s'affiche en italique avec « – » comme rang", () => {
    renderMatch("3");
    const section = screen.getByTestId("classement-section");
    const attente = within(section).getByText("3e Groupe 2");
    expect(attente.closest("span")).toHaveClass("italic");
    expect(within(section).getByText("–")).toBeInTheDocument();
  });

  it("groupe POULE : le slider ne montre que les matchs du même groupeId", () => {
    renderMatch("1");
    expect(screen.getByTestId("poule-slider-card-2")).toBeInTheDocument();
    expect(screen.queryByTestId("poule-slider-card-3")).not.toBeInTheDocument();
  });

  it("match unique (finale) : titre = nom du groupe, badge « Finale », places 1–2, pas de tableau ni de classement legacy", () => {
    renderMatch("15");
    const section = screen.getByTestId("classement-section");
    expect(within(section).getByText("Grande finale")).toBeInTheDocument();
    expect(within(section).getByTestId("badge-nature")).toHaveTextContent("Finale");
    expect(within(section).getByTestId("groupe-places")).toHaveTextContent("Match pour la 1re place");
    expect(within(section).queryByText("Classement du groupe")).not.toBeInTheDocument();
    expect(within(section).queryByText("Pts")).not.toBeInTheDocument();
    expect(useClassementsGroupesSpy).toHaveBeenCalledWith({ enabled: false });
    // Pas de second bloc « Classement » legacy (pouleCode) ni de slider de poule.
    expect(screen.getAllByTestId("classement-section")).toHaveLength(1);
    expect(screen.queryByTestId(/^poule-slider-card-/)).not.toBeInTheDocument();
  });

  it("demi-finale : badge « Demi-finale »", () => {
    renderMatch("11");
    expect(within(screen.getByTestId("classement-section")).getByTestId("badge-nature")).toHaveTextContent("Demi-finale");
  });

  it("groupe inconnu de la structure : chemin legacy inchangé (classement par pouleCode)", () => {
    mockAllMatches = baseAllMatches.map((m) => ({ ...m, groupeId: 999 }));
    renderMatch("1");
    expect(screen.queryByText("Classement du groupe")).not.toBeInTheDocument();
    expect(screen.getByText(/Pts/i)).toBeInTheDocument();
    expect(useClassementsGroupesSpy).toHaveBeenCalledWith({ enabled: false });
  });
});

// Spec ux-libelles-placeholders-groupes-statuts — R1, R2, R4, R5, R6 (Arch D8).
describe("MatchDetailPage — libellés, pastilles et grilles par équipe", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), writable: true });
  });

  beforeEach(() => {
    mockRole = null;
    mockStructure = structureGraphe();
    mockClassementsGroupes = classementsGraphe();
    mockAllMatches = matchsGraphe();
  });

  function renderMatch(id: string) {
    mockMatch = mockAllMatches.find((m) => m.id === id)!;
    return render(
      <MemoryRouter initialEntries={[`/matches/${id}`]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("R6 : une grille titrée par équipe (« Matchs de Rennes », « Matchs de Nantes »)", () => {
    renderMatch("1");
    expect(within(screen.getByTestId("summary-grid-teamA")).getByTestId("summary-grid-titre")).toHaveTextContent("Matchs de Rennes");
    expect(within(screen.getByTestId("summary-grid-teamB")).getByTestId("summary-grid-titre")).toHaveTextContent("Matchs de Nantes");
  });

  it("R6 : parcours sur deux jours → jour abrégé + heure sur les vignettes planifiées", () => {
    mockAllMatches = matchsGraphe({ resolus: true });
    renderMatch("1");
    const grilleRennes = screen.getByTestId("summary-grid-teamA");
    // Match 1 (samedi) terminé : score ; demi 11 (dimanche 10:00 Paris) planifiée : « Dim. 10:00 ».
    expect(within(grilleRennes).getByTestId("summary-heure-11")).toHaveTextContent("Dim. 10:00");
  });

  it("R6 : deux équipes à déterminer → aucune grille ni carte vide", () => {
    renderMatch("11");
    expect(screen.queryByTestId("summary-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("summary-grid-teamA")).not.toBeInTheDocument();
  });

  it("R2 : en-tête d'un match non résolu → pastilles neutres, pas d'initiales", () => {
    renderMatch("14");
    expect(screen.getAllByTestId("pastille-attente").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Perdant Demi 1").length).toBeGreaterThan(0);
  });

  it("R1 : libellés d'attente au format d'avant la spec nettoyés dans l'en-tête", () => {
    mockAllMatches = matchsGraphe().map((m) => (m.id === "14" ? { ...m, teamA: "Perdant Groupe Demi 1", teamB: "Perdant Groupe Demi 2" } : m));
    const { container } = renderMatch("14");
    expect(screen.getAllByText("Perdant Demi 1").length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/Groupe Demi/);
  });

  it("R4 : titre d'un groupe à match unique selon la nature (« Demi 1 » → « Demi-finale 1 »)", () => {
    renderMatch("11");
    const section = screen.getByTestId("classement-section");
    expect(within(section).getByText("Demi-finale 1")).toBeInTheDocument();
  });

  it("R5 : match en cours → « En direct », jamais « En cours »", () => {
    mockAllMatches = matchsGraphe().map((m) => (m.id === "1" ? { ...m, status: "ongoing" as const, scoreA: 1, scoreB: 0 } : m));
    renderMatch("1");
    expect(screen.getAllByText("En direct").length).toBeGreaterThan(0);
    expect(screen.queryByText("En cours")).not.toBeInTheDocument();
  });

  it("libellés de colonnes accentués : « Équipe »", () => {
    renderMatch("1");
    expect(within(screen.getByTestId("classement-section")).getByText("Équipe")).toBeInTheDocument();
  });
});

// Spec ux-dates-heures-multi-jours — R2 (en-tête de fiche match), CA3 (jamais de secondes).
describe("MatchDetailPage — date de l'en-tête", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), writable: true });
  });

  function renderDetail(id: string) {
    return render(
      <MemoryRouter initialEntries={[`/matches/${id}`]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("avec la structure : « Samedi 15 mai · 10:00 » (jour de structure.jours, heure de Paris)", () => {
    mockRole = null;
    mockStructure = structureGraphe();
    mockClassementsGroupes = classementsGraphe();
    mockAllMatches = matchsGraphe();
    mockMatch = mockAllMatches.find((m) => m.id === "1")!;

    renderDetail("1");

    expect(screen.getByTestId("match-detail-date")).toHaveTextContent("Samedi 15 mai · 10:00");
    expect(document.body.textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/);
  });

  it("sans structure (archive) : jour de semaine calculé, toujours sans secondes", () => {
    mockRole = null;
    mockStructure = undefined;
    mockClassementsGroupes = [];
    mockAllMatches = baseAllMatches.map((m) => ({ ...m }));
    mockMatch = { ...baseMatch };

    renderDetail("1");

    expect(screen.getByTestId("match-detail-date")).toHaveTextContent("Samedi 29 novembre · 09:00");
    expect(screen.getByTestId("match-detail-date").textContent).not.toMatch(/\d{2}:\d{2}:\d{2}|29\/11\/2025/);
  });
});

// Spec ux-etats-vides-et-microcopie — D7 : fiche d'un match planifié, « À venir » une seule fois.
describe("MatchDetailPage — statut « À venir » (D7)", () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), writable: true });
  });

  beforeEach(() => {
    mockRole = null;
    mockStructure = undefined;
    mockClassementsGroupes = [];
    mockMatch = { ...baseMatch, status: "planned", scoreA: null, scoreB: null };
    mockAllMatches = [
      { ...mockMatch },
      ...Array.from({ length: 10 }, (_, i) => ({
        ...baseMatch,
        id: String(100 + i),
        date: `2025-11-29T${String(9 + i).padStart(2, "0")}:00:00.000Z`,
        teamA: "Paris",
        teamB: "Lyon",
        status: "planned" as const,
        scoreA: null,
        scoreB: null,
      })),
    ];
  });

  it("affiche « À venir » (accentué) une seule fois, jamais « A venir »", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/matches/1"]}>
        <Routes>
          <Route path="/matches/:id" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getAllByText("À venir")).toHaveLength(1);
    expect(container.textContent).not.toMatch(/A venir/);
    expect((container.textContent ?? "").match(/venir/g)).toHaveLength(1);
  });
});
