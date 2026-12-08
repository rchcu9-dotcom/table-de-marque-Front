import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useEffect } from "react";
import type React from "react";
import { fireEvent, render, screen, within, type queries, type BoundFunctions } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import MatchListPage from "../MatchListPage";
import type { Match } from "../../api/match";
import type { StructureTournoi } from "../../api/tournoi";
import { groupe, jour, structure } from "../../utils/__tests__/tournoi5v5.fixture";
import { FL, matchsFormuleLocale, structureFormuleLocale } from "../../utils/__tests__/formuleLocale.fixture";

const mockNavigate = vi.fn();
let mockData: Match[] = [];
vi.mock("../../hooks/useMatches", () => ({
  useMatches: () => ({
    data: mockData,
    isLoading: false,
    isError: false,
  }),
}));

// Spec ux-dates-heures-multi-jours : la page lit les jours dans la structure du tournoi.
const STRUCTURE_LOCALE = structure({
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
  competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
});
let mockStructure: StructureTournoi | undefined = undefined;
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));

vi.mock("react-router-dom", async (orig) => {
  const mod = await orig();
  return {
    ...(mod as any),
    useNavigate: () => mockNavigate,
  };
});

describe("MatchListPage", () => {
  const collectMomentumIds = (root: BoundFunctions<typeof queries>) =>
    root
      .queryAllByTestId(/^momentum-match-/)
      .map((el: HTMLElement) => el.getAttribute("data-testid"))
      .filter((id: string | null): id is string => Boolean(id) && id !== "momentum-match-track");

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    mockStructure = undefined;
    mockData = [
      {
        id: "1",
        date: "2025-11-29T08:00:00.000Z",
        teamA: "Rennes",
        teamB: "Meudon",
        status: "finished",
        scoreA: 2 as number | null,
        scoreB: 1 as number | null,
      },
      {
        id: "2",
        date: "2025-11-29T09:00:00.000Z",
        teamA: "Paris",
        teamB: "Lyon",
        status: "ongoing",
        scoreA: 5 as number | null,
        scoreB: 3 as number | null,
      },
      {
        id: "3",
        date: "2025-11-29T10:00:00.000Z",
        teamA: "Nantes",
        teamB: "Bordeaux",
        status: "planned",
        scoreA: null,
        scoreB: null,
      },
    ];
  });

  it("affiche le fil d'ariane Accueil > Matchs", () => {
    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Accueil")).toBeInTheDocument();
    expect(screen.getByText("Matchs")).toBeInTheDocument();
  });

  it("affiche le score et met en avant l'equipe gagnante", () => {
    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    const planning = within(screen.getByTestId("planning-list"));
    const matchLine = planning.getByTestId("match-line-1");
    expect(matchLine.textContent).toMatch(/Rennes\s*2\s*-\s*1\s*Meudon/i);
  });

  it("filtre les matchs via la recherche", () => {
    render(
      <MemoryRouter>
        <MatchListPage searchQuery="paris" />
      </MemoryRouter>,
    );

    const planning = within(screen.getByTestId("planning-list"));
    expect(planning.queryByTestId("match-line-2")).toBeInTheDocument();
    expect(planning.queryByTestId("match-line-1")).not.toBeInTheDocument();
  });

  it("ne filtre ni ne trie la liste momentum avec la recherche", () => {
    mockData = [
      { id: "a", date: "2025-01-01T08:00:00Z", teamA: "Alpha", teamB: "Beta", status: "planned", scoreA: null, scoreB: null },
      { id: "b", date: "2025-01-01T09:00:00Z", teamA: "Gamma", teamB: "Delta", status: "planned", scoreA: null, scoreB: null },
      { id: "c", date: "2025-01-01T10:00:00Z", teamA: "Paris", teamB: "Omega", status: "planned", scoreA: null, scoreB: null },
    ];

    render(
      <MemoryRouter>
        <MatchListPage searchQuery="paris" />
      </MemoryRouter>,
    );

    const momentum = within(screen.getByTestId("momentum-list"));
    const ids = collectMomentumIds(momentum);
    expect(ids).toEqual(["momentum-match-a", "momentum-match-b", "momentum-match-c"]);

    const planning = within(screen.getByTestId("planning-list"));
    expect(planning.getAllByTestId(/match-line-/).length).toBe(1); // seul le match filtré reste
  });

  it("momentum sans match en cours prend les 3 premiers par date", () => {
    mockData = [
      { id: "a", date: "2025-01-01T08:00:00Z", teamA: "A", teamB: "B", status: "planned", scoreA: null, scoreB: null },
      { id: "b", date: "2025-01-01T09:00:00Z", teamA: "C", teamB: "D", status: "planned", scoreA: null, scoreB: null },
      { id: "c", date: "2025-01-01T10:00:00Z", teamA: "E", teamB: "F", status: "planned", scoreA: null, scoreB: null },
      { id: "d", date: "2025-01-01T11:00:00Z", teamA: "G", teamB: "H", status: "planned", scoreA: null, scoreB: null },
    ];

    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    const momentum = within(screen.getByTestId("momentum-list"));
    const ids = collectMomentumIds(momentum);
    expect(ids).toEqual(["momentum-match-a", "momentum-match-b", "momentum-match-c"]);
  });

  it("momentum autour d'un match en cours affiche precedent, courant, suivant", () => {
    mockData = [
      { id: "a", date: "2025-01-01T08:00:00Z", teamA: "A", teamB: "B", status: "planned", scoreA: null, scoreB: null },
      { id: "b", date: "2025-01-01T09:00:00Z", teamA: "C", teamB: "D", status: "ongoing", scoreA: 1, scoreB: 1 },
      { id: "c", date: "2025-01-01T10:00:00Z", teamA: "E", teamB: "F", status: "planned", scoreA: null, scoreB: null },
      { id: "d", date: "2025-01-01T11:00:00Z", teamA: "G", teamB: "H", status: "planned", scoreA: null, scoreB: null },
    ];

    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    const momentum = within(screen.getByTestId("momentum-list"));
    const ids = collectMomentumIds(momentum);
    expect(ids).toEqual(["momentum-match-a", "momentum-match-b", "momentum-match-c"]);
  });

  it("momentum avec tous les matchs joues prend les 3 derniers par date decroissante", () => {
    mockData = [
      { id: "a", date: "2025-01-01T08:00:00Z", teamA: "A", teamB: "B", status: "finished", scoreA: 1, scoreB: 0 },
      { id: "b", date: "2025-01-01T09:00:00Z", teamA: "C", teamB: "D", status: "finished", scoreA: 2, scoreB: 2 },
      { id: "c", date: "2025-01-01T10:00:00Z", teamA: "E", teamB: "F", status: "finished", scoreA: 3, scoreB: 1 },
      { id: "d", date: "2025-01-01T11:00:00Z", teamA: "G", teamB: "H", status: "finished", scoreA: 4, scoreB: 4 },
    ];

    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    const momentum = within(screen.getByTestId("momentum-list"));
    const ids = collectMomentumIds(momentum).slice(0, 3);
    expect(ids).toEqual(["momentum-match-b", "momentum-match-c", "momentum-match-d"]);
  });

  it("affiche les liserets momentum par statut et la pulsation sur l'en cours", () => {
    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    const momentum = within(screen.getByTestId("momentum-list"));
    const items = collectMomentumIds(momentum).map((id: string) => momentum.getByTestId(id));
    const cardClasses = items.map((el: HTMLElement) => el.closest(".rounded-2xl")?.className ?? "");
    expect(cardClasses[0]).toMatch(/border-sky-400/); // finished (oldest)
    expect(cardClasses[1]).toMatch(/border-amber-300/); // ongoing (middle)
    expect(cardClasses[1]).toMatch(/live-pulse-card/);
    expect(cardClasses[2]).toMatch(/border-slate-600/); // planned (latest)
  });

  describe("bandeau (R6, Arch D6)", () => {
    const renderAt = (iso: string, data: Match[]) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(iso));
      mockData = data;
      return render(
        <MemoryRouter>
          <MatchListPage />
        </MemoryRouter>,
      );
    };
    const planifie = (id: string, date: string): Match => ({
      id, date, teamA: "A", teamB: "B", status: "planned", scoreA: null, scoreB: null,
    });

    it("plus de 48 h avant : « Début du tournoi dans 173 jours », jamais « Live »", () => {
      renderAt("2026-12-06T10:00:00Z", [planifie("a", "2027-05-29T07:00:00Z")]);
      expect(screen.getByText("Début du tournoi dans 173 jours")).toBeInTheDocument();
      expect(screen.queryByText(/Live/)).not.toBeInTheDocument();
    });

    it("moins de 48 h avant : « Début dans 10 h 12 »", () => {
      renderAt("2027-05-28T20:48:00Z", [planifie("a", "2027-05-29T07:00:00Z")]);
      expect(screen.getByText("Début dans 10 h 12")).toBeInTheDocument();
    });

    it("tournoi commencé, aucun match en cours : « Prochain match dans 25 min »", () => {
      renderAt("2027-05-29T07:35:00Z", [
        { ...planifie("a", "2027-05-29T07:00:00Z"), status: "finished", scoreA: 1, scoreB: 0 },
        planifie("b", "2027-05-29T08:00:00Z"),
      ]);
      expect(screen.getByText("Prochain match dans 25 min")).toBeInTheDocument();
    });

    it("« En direct » seulement pendant un match", () => {
      renderAt("2027-05-29T07:10:00Z", [{ ...planifie("a", "2027-05-29T07:00:00Z"), status: "ongoing", scoreA: 1, scoreB: 0 }]);
      // Titre du bloc momentum + badge de statut de la ligne (R5 : « En direct » partout).
      expect(screen.getAllByText("En direct").length).toBeGreaterThanOrEqual(2);
      expect(screen.queryByText("En cours")).not.toBeInTheDocument();
    });

    it("tous terminés : « Tournoi terminé »", () => {
      renderAt("2027-06-01T10:00:00Z", [{ ...planifie("a", "2027-05-29T07:00:00Z"), status: "finished", scoreA: 1, scoreB: 0 }]);
      expect(screen.getByText("Tournoi terminé")).toBeInTheDocument();
    });
  });

  describe("dates (R2, CA3)", () => {
    beforeEach(() => {
      mockStructure = STRUCTURE_LOCALE;
      mockData = [
        { id: "s", date: "2027-05-29T07:00:00Z", teamA: "Champigny", teamB: "La Roche", status: "planned", scoreA: null, scoreB: null },
        { id: "d", date: "2027-05-30T06:00:00Z", teamA: "Rennes", teamB: "Paris", status: "planned", scoreA: null, scoreB: null },
      ];
    });

    it("chaque ligne porte le jour abrégé et l'heure de Paris, sans secondes", () => {
      render(
        <MemoryRouter>
          <MatchListPage />
        </MemoryRouter>,
      );
      const planning = screen.getByTestId("planning-list");
      expect(planning).toHaveTextContent("Sam. 09:00");
      expect(planning).toHaveTextContent("Dim. 08:00");
      expect(planning.textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/);
      expect(screen.getByTestId("planning-list").textContent).not.toMatch(/29\/05\/2027/);
    });

    it("la recherche trouve un match par son jour (« dimanche »)", () => {
      render(
        <MemoryRouter>
          <MatchListPage searchQuery="dimanche" />
        </MemoryRouter>,
      );
      const planning = within(screen.getByTestId("planning-list"));
      expect(planning.queryByTestId("match-line-d")).toBeInTheDocument();
      expect(planning.queryByTestId("match-line-s")).not.toBeInTheDocument();
    });
  });

  describe("libellés des groupes, équipes à déterminer et statuts (spec ux-libelles-placeholders-groupes-statuts)", () => {
    const GRAPHE = structure({
      jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
      phases: [
        { id: 1, nom: "Brassage", ordre: 1, jours: ["J1"], groupes: [groupe({ id: 10, nom: "Poule A", code: "A", nature: "POULE" })] },
        {
          id: 2,
          nom: "Finales",
          ordre: 2,
          jours: ["J2"],
          groupes: [
            groupe({ id: 20, nom: "Demi 1", nature: "DEMI" }),
            groupe({ id: 21, nom: "Classement 5-6", nature: "MATCH_CLASSEMENT", placeMin: 5 }),
            groupe({ id: 22, nom: "Finale", nature: "FINALE" }),
          ],
        },
      ],
    });
    const ligne = (p: Partial<Match> & Pick<Match, "id" | "teamA" | "teamB">): Match => ({
      date: "2027-05-30T08:00:00.000Z",
      status: "planned",
      scoreA: null,
      scoreB: null,
      competitionType: "5v5",
      ...p,
    });

    beforeEach(() => {
      mockStructure = GRAPHE;
      mockData = [
        ligne({ id: "p", teamA: "Rennes", teamB: "Brest", groupeId: 10, pouleName: "Poule A", date: "2027-05-29T07:00:00.000Z", status: "finished", scoreA: 2, scoreB: 1 }),
        ligne({ id: "d", teamA: "1er Groupe Poule A", teamB: "2e Groupe Poule B", groupeId: 20, pouleName: "Demi 1" }),
        ligne({ id: "c", teamA: "3e Poule A", teamB: "3e Poule B", groupeId: 21, pouleName: "Classement 5-6" }),
        ligne({ id: "f", teamA: "Vainqueur Groupe Demi 1", teamB: "Vainqueur Demi 2", groupeId: 22, pouleName: "Finale", date: "2027-05-30T12:00:00.000Z" }),
      ];
    });

    const rendre = () =>
      render(
        <MemoryRouter>
          <MatchListPage />
        </MemoryRouter>,
      );

    it("R4 : pastille de groupe selon la nature, jamais « Poule Poule » ni « Poule Finale »", () => {
      rendre();
      expect(screen.getByTestId("match-groupe-p")).toHaveTextContent(/^Poule A$/);
      expect(screen.getByTestId("match-groupe-d")).toHaveTextContent(/^Demi-finale 1$/);
      expect(screen.getByTestId("match-groupe-c")).toHaveTextContent(/^Match 5e place$/);
      expect(screen.getByTestId("match-groupe-f")).toHaveTextContent(/^Finale$/);
      const planning = screen.getByTestId("planning-list").textContent ?? "";
      expect(planning).not.toMatch(/Poule Poule|Poule Finale|Poule Demi|Poule \?/i);
    });

    it("R1 / CA1 : libellés d'attente nettoyés, aucun « Groupe Poule » ni « Groupe Demi »", () => {
      rendre();
      const planning = within(screen.getByTestId("planning-list"));
      expect(planning.getByTestId("match-line-d")).toHaveTextContent("1er Poule A");
      expect(planning.getByTestId("match-line-d")).toHaveTextContent("2e Poule B");
      expect(planning.getByTestId("match-line-f")).toHaveTextContent("Vainqueur Demi 1");
      expect(document.body.textContent).not.toMatch(/Groupe Poule|Groupe Demi/);
    });

    it("R2 : pastille neutre pour les équipes à déterminer", () => {
      rendre();
      const ligneDemi = within(screen.getByTestId("planning-list")).getByTestId("match-line-d");
      expect(within(ligneDemi).getAllByTestId("pastille-attente")).toHaveLength(2);
    });

    it("R5 : statuts « À venir » et « Terminé », plus de « Planifie »", () => {
      rendre();
      const planning = screen.getByTestId("planning-list");
      expect(within(planning).getAllByText("À venir").length).toBeGreaterThan(0);
      expect(within(planning).getByText("Terminé")).toBeInTheDocument();
      expect(planning.textContent).not.toMatch(/Planifie|Termine\b/);
    });

    it("le filtre « équipes » ne propose pas les équipes à déterminer", () => {
      rendre();
      const options = screen.getAllByRole("option").map((o) => o.textContent);
      expect(options).toContain("Rennes");
      expect(options).toContain("Brest");
      expect(options.some((o) => /^\d+(er|e) |^Vainqueur|^Perdant/.test(o ?? ""))).toBe(false);
    });

    it("match sans groupe : aucune pastille « Poule ? »", () => {
      mockStructure = undefined;
      mockData = [ligne({ id: "x", teamA: "Rennes", teamB: "Brest" })];
      rendre();
      expect(screen.queryByTestId("match-groupe-x")).not.toBeInTheDocument();
      expect(screen.queryByText(/Poule \?/)).not.toBeInTheDocument();
    });
  });

  // Spec ux-liste-matchs-mobile (Dev) : « Les poules » devient « Toutes les phases » ; le filtre
  // phase/groupe n'apparaît que si au moins un match a une poule ou un groupe.
  it("options de filtres par défaut : « Les équipes » ; sans poule ni structure, ni filtre phase ni filtre jour", () => {
    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("option", { name: "Les équipes" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Les poules/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("filtre-groupe")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filtre-jour")).not.toBeInTheDocument();
  });

  it("options de filtres avec poules (legacy) : « Toutes les phases » puis les poules", () => {
    mockData = mockData.map((m, i) => ({ ...m, pouleName: i === 0 ? "Poule B" : "Poule A" }));
    render(
      <MemoryRouter>
        <MatchListPage />
      </MemoryRouter>,
    );

    const options = within(screen.getByTestId("filtre-groupe"))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toEqual(["Toutes les phases", "Poule A", "Poule B"]);
  });

  describe("filtres, recherche et URL (spec ux-liste-matchs-mobile R2, R3, Arch D4)", () => {
    const S = structureFormuleLocale();
    const location = { pathname: "", search: "" };
    const SondeUrl = () => {
      const l = useLocation();
      useEffect(() => {
        location.pathname = l.pathname;
        location.search = l.search;
      }, [l]);
      return null;
    };
    const rendre = (url = "/matches", props: React.ComponentProps<typeof MatchListPage> = {}) =>
      render(
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route
              path="/matches"
              element={
                <>
                  <MatchListPage {...props} />
                  <SondeUrl />
                </>
              }
            />
          </Routes>
        </MemoryRouter>,
      );
    const lignes = () =>
      within(screen.getByTestId("planning-list"))
        .getAllByTestId(/^match-line-/)
        .map((el) => el.getAttribute("data-testid")!.replace("match-line-", ""));
    const params = () => new URLSearchParams(location.search);

    beforeEach(() => {
      mockStructure = S;
      mockData = matchsFormuleLocale();
    });

    it("sans filtre : 38 matchs, compteur « 38 matchs », pas de bouton d'effacement", () => {
      rendre();
      expect(lignes()).toHaveLength(38);
      expect(screen.getByTestId("compteur-matchs")).toHaveTextContent(/^38 matchs$/);
      expect(screen.queryByTestId("filtres-reset")).not.toBeInTheDocument();
    });

    it("la recherche est dans la page (placeholder « Équipe, numéro ou jour »)", () => {
      rendre();
      const zone = screen.getByTestId("recherche-matchs");
      expect(within(zone).getByRole("searchbox")).toHaveAttribute("placeholder", "Équipe, numéro ou jour");
    });

    it("libellés accentués des trois filtres ; jours depuis la structure ; optgroups par phase", () => {
      rendre();
      const jours = within(screen.getByTestId("filtre-jour")).getAllByRole("option").map((o) => o.textContent);
      expect(jours).toEqual(["Tous les jours", "Samedi", "Dimanche"]);
      const groupe = screen.getByTestId("filtre-groupe");
      expect(within(groupe).getAllByRole("option")[0]).toHaveTextContent("Toutes les phases");
      const optgroups = Array.from(groupe.querySelectorAll("optgroup")).map((g) => g.getAttribute("label"));
      expect(optgroups).toEqual(["Phase de poules", "Phase finale"]);
      expect(within(screen.getByTestId("filtre-equipe")).getAllByRole("option")[0]).toHaveTextContent("Les équipes");
      // Ordre : jour, phase/groupe, équipe.
      const selects = within(screen.getByTestId("filtres-matchs")).getAllByRole("combobox");
      expect(selects.map((s) => s.getAttribute("data-testid"))).toEqual(["filtre-jour", "filtre-groupe", "filtre-equipe"]);
    });

    it("CA2 : ?jour=J2 → 14 matchs (6 de poule + 8 de phase finale), compteur et sélection à jour", () => {
      rendre("/matches?jour=J2");
      const ids = lignes();
      expect(ids).toHaveLength(14);
      expect(ids.filter((id) => id.startsWith("F"))).toHaveLength(8);
      expect(ids.filter((id) => !id.startsWith("F"))).toHaveLength(6);
      expect(screen.getByTestId("compteur-matchs")).toHaveTextContent(/^14 matchs$/);
      expect(screen.getByTestId("filtre-jour")).toHaveValue("J2");
      expect(screen.getByTestId("filtres-reset")).toBeInTheDocument();
    });

    it("choisir « Dimanche » écrit ?jour=J2 dans l'URL et filtre la liste", () => {
      rendre();
      fireEvent.change(screen.getByTestId("filtre-jour"), { target: { value: "J2" } });
      expect(params().get("jour")).toBe("J2");
      expect(lignes()).toHaveLength(14);
    });

    it("groupe, équipe et recherche passent par l'URL ; « Tous » retire le paramètre", () => {
      rendre();
      fireEvent.change(screen.getByTestId("filtre-groupe"), { target: { value: `groupe:${FL.FINALE}` } });
      expect(params().get("groupe")).toBe(`groupe:${FL.FINALE}`);
      expect(lignes()).toEqual(["F8"]);
      expect(screen.getByTestId("compteur-matchs")).toHaveTextContent(/^1 match$/);

      fireEvent.change(screen.getByTestId("filtre-groupe"), { target: { value: "" } });
      expect(params().has("groupe")).toBe(false);

      fireEvent.change(screen.getByTestId("filtre-equipe"), { target: { value: "rennes" } });
      expect(params().get("equipe")).toBe("rennes");
      expect(lignes()).toHaveLength(5);

      fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nantes" } });
      expect(params().get("q")).toBe("nantes");
      expect(lignes()).toEqual(["A1"]);
    });

    it("filtres combinés depuis l'URL (jour + phase + équipe)", () => {
      rendre(`/matches?jour=J1&groupe=phase:${FL.PHASE_POULES}&equipe=paris`);
      const ids = lignes();
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.every((id) => id.startsWith("B"))).toBe(true);
      expect(screen.getByTestId("filtre-groupe")).toHaveValue(`phase:${FL.PHASE_POULES}`);
      expect(screen.getByTestId("filtre-equipe")).toHaveValue("paris");
    });

    it("« Effacer les filtres » vide l'URL, rétablit la liste et disparaît", () => {
      rendre(`/matches?q=rennes&jour=J1&groupe=groupe:${FL.POULE_A}&equipe=rennes`);
      fireEvent.click(screen.getByTestId("filtres-reset"));
      expect(location.search).toBe("");
      expect(lignes()).toHaveLength(38);
      expect(screen.queryByTestId("filtres-reset")).not.toBeInTheDocument();
      expect(screen.getByRole("searchbox")).toHaveValue("");
    });

    it("aucun résultat : message dédié, filtres toujours là pour les défaire", () => {
      rendre("/matches?jour=J1&groupe=phase:" + FL.PHASE_FINALES);
      expect(screen.getByTestId("matchs-aucun-resultat")).toHaveTextContent("Aucun match ne correspond à ces filtres.");
      expect(screen.queryByTestId("planning-list")).not.toBeInTheDocument();
      expect(screen.getByTestId("compteur-matchs")).toHaveTextContent(/^0 match$/);
      fireEvent.click(screen.getByTestId("filtres-reset"));
      expect(lignes()).toHaveLength(38);
    });

    it("valeur d'URL inconnue (lien obsolète) : liste vide, pas d'erreur", () => {
      rendre("/matches?jour=J9");
      expect(screen.getByTestId("matchs-aucun-resultat")).toBeInTheDocument();
      expect(screen.getByTestId("filtres-reset")).toBeInTheDocument();
    });

    it("le carrousel momentum reste global quand un filtre est actif", () => {
      rendre(`/matches?groupe=groupe:${FL.FINALE}`);
      expect(lignes()).toEqual(["F8"]);
      const momentum = within(screen.getByTestId("momentum-list"));
      expect(momentum.queryByTestId("momentum-match-F8")).not.toBeInTheDocument();
      expect(collectMomentumIds(momentum).length).toBe(3);
    });

    it("prop searchQuery = valeur initiale seulement si l'URL ne porte pas q", () => {
      rendre("/matches?q=brest", { searchQuery: "paris" });
      expect(screen.getByRole("searchbox")).toHaveValue("brest");
    });

    it("effacer une recherche initiale (prop) écrit q= pour ne pas y retomber", () => {
      rendre("/matches", { searchQuery: "rennes" });
      expect(lignes()).toHaveLength(5);
      fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
      expect(params().get("q")).toBe("");
      expect(lignes()).toHaveLength(38);
    });

    it("sans structure : filtre jour masqué, filtre poule en liste plate", () => {
      mockStructure = undefined;
      mockData = matchsFormuleLocale().map((m) => ({ ...m, groupeId: null, phaseId: null }));
      rendre();
      expect(screen.queryByTestId("filtre-jour")).not.toBeInTheDocument();
      const groupe = screen.getByTestId("filtre-groupe");
      expect(groupe.querySelectorAll("optgroup")).toHaveLength(0);
      fireEvent.change(groupe, { target: { value: "poule:finale" } });
      expect(lignes()).toEqual(["F8"]);
    });

    it("lien « Planning complet » vers /planning (Arch D1)", () => {
      rendre();
      expect(screen.getByTestId("lien-planning-complet")).toHaveAttribute("href", "/planning");
      expect(screen.getByTestId("lien-planning-complet")).toHaveTextContent("Planning complet");
    });

    it("R1 : contraintes de largeur sur la racine, les filtres, les selects et les lignes", () => {
      const { container } = rendre();
      expect(container.firstElementChild).toHaveClass("min-w-0", "max-w-full");
      expect(screen.getByTestId("filtres-matchs")).toHaveClass("min-w-0", "max-w-full");
      for (const id of ["filtre-jour", "filtre-groupe", "filtre-equipe"]) {
        expect(screen.getByTestId(id)).toHaveClass("w-full", "min-w-0", "max-w-full");
      }
      expect(screen.getByTestId("momentum-list")).toHaveClass("min-w-0", "max-w-full");
      expect(screen.getByTestId("planning-list")).toHaveClass("min-w-0", "max-w-full");
      const nom = within(screen.getByTestId("match-line-B15")).getByText("La Roche-sur-Yon").closest(".break-words");
      expect(nom).toHaveClass("min-w-0");
    });
  });
});
