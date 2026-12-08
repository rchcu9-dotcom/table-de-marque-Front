import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TeamPage from "../TeamPage";
import type { ChallengeAttempt, ChallengeEquipeResponse } from "../../api/challenge";
import type { Match } from "../../api/match";
import type { ClassementGroupe, StructureTournoi } from "../../api/tournoi";
import {
  AVANT_TOURNOI,
  FE,
  WEASPORT,
  classementsLocaux,
  creneauxLocaux,
  matchsLocaux,
  structureLocale,
} from "../../utils/__tests__/ficheEquipe.fixture";
import { structure2026Complete } from "../../utils/__tests__/structure2026.fixture";

/**
 * Spec ux-fiche-equipe-selon-formule — fiche de Champigny sur la formule locale
 * (CA1 résultats réels, CA2 carte de groupe + parcours, CA3 fil unique, R2 ordre, R5 repli).
 */

let mockMatches: Match[] = [];
let mockStructure: StructureTournoi | undefined;
let mockClassements: ClassementGroupe[] | undefined = [];
let mockClassementsEnChargement = false;
let mockChallenge: ChallengeEquipeResponse | undefined;
let mockMaintenant = AVANT_TOURNOI;

const EFFECTIF = Array.from({ length: 10 }, (_, i) => ({
  id: String(i + 1),
  prenom: `Joueur${i + 1}`,
  nom: "Champigny",
  numero: i + 1,
  poste: i === 9 ? "Gardien" : "Attaquant",
}));

const spyClassementsGroupes = vi.fn();
const spyJ3 = vi.fn();
const spyFetchPoule = vi.fn(async (code: string) => ({ pouleCode: code, pouleName: `Poule ${code}`, equipes: [] }));

vi.mock("../../hooks/useMatches", () => ({
  useMatches: () => ({ data: mockMatches, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useTeams", () => ({
  useTeams: () => ({ data: [{ id: "champigny", name: "Champigny", logoUrl: null }], isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useCreneauxActivitePublics", () => ({
  useCreneauxActivitePublics: () => ({ data: creneauxLocaux(), isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useClassementsGroupes", () => ({
  useClassementsGroupes: (options: { enabled?: boolean }) => {
    spyClassementsGroupes(options);
    return { data: options.enabled ? mockClassements : undefined, isLoading: !!options.enabled && mockClassementsEnChargement };
  },
}));
vi.mock("../../hooks/useClassement", () => ({
  useJ3FinalSquares: (options: { enabled?: boolean } = {}) => {
    spyJ3(options);
    return { data: undefined, isLoading: false, isError: false };
  },
}));
vi.mock("../../api/classement", async (orig) => ({
  ...(await orig<typeof import("../../api/classement")>()),
  fetchClassementByPoule: (code: string) => spyFetchPoule(code),
}));
vi.mock("../../hooks/useMaintenant", () => ({
  useMaintenant: () => mockMaintenant,
}));
vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [WEASPORT], isLoading: false }),
}));
vi.mock("../../hooks/usePlayers", () => ({
  usePlayersByEquipe: () => ({ data: EFFECTIF, isLoading: false }),
}));
vi.mock("../../hooks/useChallengeByEquipe", () => ({
  useChallengeByEquipe: () => ({ data: mockChallenge, isLoading: false, isError: false }),
}));

function rendre(equipe = "Champigny") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/teams/${equipe}`]}>
        <Routes>
          <Route path="/teams/:id" element={<TeamPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function tentative(o: Partial<ChallengeAttempt>): ChallengeAttempt {
  return {
    joueurId: "1",
    joueurName: "Joueur1 Champigny",
    equipeId: "champigny",
    equipeName: "Champigny",
    atelierId: "atelier-vitesse",
    atelierLabel: "Vitesse",
    atelierType: "vitesse",
    phase: "Jour 1",
    metrics: { type: "vitesse", tempsMs: 26120 },
    ...o,
  } as ChallengeAttempt;
}

beforeEach(() => {
  mockMatches = matchsLocaux();
  mockStructure = structureLocale();
  mockClassements = classementsLocaux();
  mockClassementsEnChargement = false;
  mockChallenge = { equipeId: "champigny", equipeName: "Champigny", jour1: [], jour3: [], autres: [] };
  mockMaintenant = AVANT_TOURNOI;
  spyClassementsGroupes.mockClear();
  spyJ3.mockClear();
  spyFetchPoule.mockClear();
});

describe("TeamPage — résultats de challenge réels (R1, CA1)", () => {
  it("effectif de 10 joueurs sans résultat : pas de section Challenge, aucun temps ni point", () => {
    const { container } = rendre();

    expect(screen.queryByTestId("team-challenge")).not.toBeInTheDocument();
    expect(screen.queryByText(/2 meilleurs/)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\d+(\.\d+)?\s?s\b/);
    expect(container.textContent).not.toMatch(/\d+\s?pts\b/);
    // L'effectif est bien chargé : ce n'est pas l'absence de joueurs qui masque les blocs.
    expect(screen.getByText("Joueur10 Champigny")).toBeInTheDocument();
  });

  it("avec des résultats réels : section Challenge, valeurs issues des tentatives", () => {
    mockChallenge = {
      equipeId: "champigny",
      equipeName: "Champigny",
      jour1: [
        tentative({}),
        tentative({ joueurId: "2", joueurName: "Joueur2 Champigny", atelierType: "tir", metrics: { type: "tir", tirs: [3, 3], totalPoints: 18 } }),
      ],
      jour3: [],
      autres: [],
    };
    rendre();

    const section = screen.getByTestId("team-challenge");
    expect(within(section).getByText("Joueur - Vitesse (2 meilleurs)")).toBeInTheDocument();
    expect(within(section).getByText("26.12 s")).toBeInTheDocument();
    expect(within(section).getByText("18 pts")).toBeInTheDocument();
    // Pas de bloc agilité ni gardien sans résultat ; aucune valeur fictive (27 s, 20 pts, 30 s).
    expect(within(section).queryByText("Joueur - Agilité (2 meilleurs)")).not.toBeInTheDocument();
    expect(within(section).queryByText(/Gardien/)).not.toBeInTheDocument();
    expect(within(section).queryByText(/^(27|27\.4|30|30\.8)s$/)).not.toBeInTheDocument();
    expect(within(section).queryByText("20 pts")).not.toBeInTheDocument();
  });
});

describe("TeamPage — classements par groupe de la formule (R2, R3, CA2)", () => {
  it("une carte « Brassage · Poule A (Weasport) — samedi et dimanche » avec les 6 équipes", () => {
    rendre();

    const carte = screen.getByTestId(`team-groupe-${FE.POULE_A}`);
    expect(within(carte).getByRole("heading", { name: "Brassage · Poule A (Weasport) — samedi et dimanche" })).toBeInTheDocument();
    const table = within(carte).getByTestId(`team-groupe-classement-${FE.POULE_A}`);
    expect(within(table).getAllByRole("row")).toHaveLength(7); // en-tête + 6 équipes
    const focus = within(table).getAllByRole("row").find((r) => r.getAttribute("aria-current") === "true");
    expect(focus).toHaveTextContent("Champigny");
    expect(screen.getAllByTestId(/^team-groupe-\d+$/)).toHaveLength(1);
  });

  it("parcours prévu : demi-finale et matchs de classement du dimanche, rang actuel mis en avant", () => {
    rendre();

    const parcours = screen.getByTestId("team-parcours");
    expect(parcours).toHaveTextContent("Selon ton rang :");
    const etapes = within(parcours).getAllByTestId("team-parcours-etape");
    expect(etapes.map((e) => e.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "1er–2e → : Demi-finale (Dim. 11:02 / Dim. 11:35)",
      "3e → : Match pour la 5e place (Dim. 12:28)",
      "4e → : Match pour la 7e place (Dim. 13:00)",
    ]);
    expect(etapes[1]).toHaveAttribute("aria-current", "true");
    expect(etapes[0]).not.toHaveAttribute("aria-current");
  });

  it("finales commencées : la carte de phase finale passe devant la poule", () => {
    mockMatches = matchsLocaux({ finalesCommencees: true });
    rendre();

    const cartes = screen.getAllByTestId(/^team-groupe-\d+$/).map((c) => c.getAttribute("data-testid"));
    expect(cartes).toEqual([`team-groupe-${FE.DEMI_1}`, `team-groupe-${FE.FINALE}`, `team-groupe-${FE.POULE_A}`]);
    const demi = screen.getByTestId(`team-groupe-${FE.DEMI_1}`);
    expect(within(demi).getByText("Places 1 à 4")).toBeInTheDocument();
    expect(within(demi).getByText("Demi-finale")).toBeInTheDocument();
    expect(within(demi).getByText("Metz")).toBeInTheDocument();
    expect(within(demi).queryByTestId("team-parcours")).not.toBeInTheDocument();
  });

  it("classement en cours de chargement : message dans la carte, pas de table", () => {
    mockClassements = undefined;
    mockClassementsEnChargement = true;
    rendre();

    const carte = screen.getByTestId(`team-groupe-${FE.POULE_A}`);
    expect(within(carte).getByText("Chargement du classement…")).toBeInTheDocument();
    expect(within(carte).queryByRole("table")).not.toBeInTheDocument();
    expect(within(carte).queryByText("Classement indisponible.")).not.toBeInTheDocument();
  });

  it("R5 : en mode graphe, ni cartes « Jour n » ni requêtes legacy", () => {
    rendre();

    expect(screen.queryByTestId("team-classement-j1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("team-classement-j2")).not.toBeInTheDocument();
    expect(screen.queryByTestId("team-classement-j3")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Jour \d/)).not.toBeInTheDocument();
    expect(spyFetchPoule).not.toHaveBeenCalled();
    expect(spyJ3).toHaveBeenCalledWith({ enabled: false });
    expect(spyClassementsGroupes).toHaveBeenCalledWith({ enabled: true });
  });

  it("R5 : sans graphe de phases (édition 2026), cartes « Jour n » et pas de classements de groupe", () => {
    mockStructure = structure2026Complete();
    mockMatches = matchsLocaux().map(({ groupeId: _g, phaseId: _p, ...m }) => m);
    rendre();

    expect(screen.getByTestId("team-classement-j1")).toBeInTheDocument();
    expect(screen.queryAllByTestId(/^team-groupe-\d+$/)).toHaveLength(0);
    expect(spyClassementsGroupes).toHaveBeenCalledWith({ enabled: false });
    expect(spyJ3).toHaveBeenCalledWith({ enabled: true });
    expect(spyFetchPoule).toHaveBeenCalledWith("A");
  });

  it("équipe absente de tous les groupes : pas de titre « Classements » vide", () => {
    mockMatches = [...matchsLocaux(), { ...matchsLocaux()[0], id: "99", teamA: "Orpheline", teamB: "Autre", groupeId: null }];
    rendre("Orpheline");

    expect(screen.queryByRole("heading", { name: "Classements" })).not.toBeInTheDocument();
  });
});

describe("TeamPage — fil « Prochains matchs et activités » (R4, CA3)", () => {
  it("5 matchs + 3 activités, ordre chronologique, intercalaires samedi / dimanche", () => {
    rendre();

    const fil = screen.getByTestId("team-prochains");
    expect(within(fil).getAllByTestId("team-fil-activite")).toHaveLength(3);
    expect(within(fil).getAllByText("Samedi 29 mai")).toHaveLength(1);
    expect(within(fil).getAllByText("Dimanche 30 mai")).toHaveLength(1);

    // Ordre de lecture : on reconstruit la séquence des lignes (matchs : adversaire ; activités : libellé).
    const sequence = Array.from(fil.querySelectorAll<HTMLElement>('[data-testid="team-fil-activite"], .cursor-pointer, [data-testid="intercalaire-jour"]'))
      .map((el) => {
        if (el.dataset.testid === "team-fil-activite") return el.textContent?.match(/Challenge|Repas/)?.[0];
        if (el.dataset.testid === "intercalaire-jour") return `#${el.textContent?.trim()}`;
        return el.textContent?.match(/Rennes|Paris|Brest|Nantes|Caen/)?.[0];
      })
      .filter(Boolean);
    expect(sequence.filter((x) => !x!.startsWith("#"))).toEqual([
      "Rennes",
      "Challenge",
      "Paris",
      "Repas",
      "Brest",
      "Nantes",
      "Caen",
      "Repas",
    ]);
  });

  it("le créneau d'une autre équipe n'apparaît pas ; plus de carte « Activités »", () => {
    rendre();

    expect(screen.queryByTestId("team-meals")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("team-prochains")).getAllByTestId("team-fil-activite")).toHaveLength(3);
  });

  it("icônes de type : challenge et activité, décoratives", () => {
    rendre();

    const activites = within(screen.getByTestId("team-prochains")).getAllByTestId("team-fil-activite");
    for (const a of activites) {
      const img = a.querySelector("img");
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("aria-hidden", "true");
    }
    expect(activites[0].querySelector("img")?.getAttribute("src")).toMatch(/challenge/);
    expect(activites[1].querySelector("img")?.getAttribute("src")).toMatch(/planning/);
  });

  it("dimanche 12:00 : seuls restent les matchs et créneaux non terminés (repas en cours conservé)", () => {
    mockMaintenant = new Date("2027-05-30T10:00:00.000Z"); // repas du dimanche 09:20–10:05 UTC en cours
    mockMatches = matchsLocaux({ finalesCommencees: true });
    rendre();

    const fil = screen.getByTestId("team-prochains");
    const activites = within(fil).getAllByTestId("team-fil-activite");
    expect(activites).toHaveLength(1);
    expect(activites[0]).toHaveTextContent("Repas");
    expect(fil).not.toHaveTextContent("Challenge");
    // Il reste la finale (planifiée) de Champigny.
    expect(fil).toHaveTextContent("Vainqueur Demi 2");
  });

  it("rien à venir : message unique", () => {
    mockMaintenant = new Date("2027-06-01T10:00:00.000Z");
    mockMatches = matchsLocaux().map((m) => ({ ...m, status: "finished" as const, scoreA: 1, scoreB: 0 }));
    rendre();

    expect(within(screen.getByTestId("team-prochains")).getByText("Aucun match ni activité à venir")).toBeInTheDocument();
  });
});
