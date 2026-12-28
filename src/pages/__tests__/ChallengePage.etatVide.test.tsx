import "@testing-library/jest-dom/vitest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ChallengePage from "../ChallengePage";
import type {
  ChallengeAllResponse,
  ChallengeAttempt,
  ChallengeGardienJ3Response,
  ChallengeJ1MomentumEntry,
  ChallengeVitesseJ3Response,
} from "../../api/challenge";
import type { CreneauActivitePublic, StructureTournoi } from "../../api/tournoi";
import { jour, structure } from "../../utils/__tests__/tournoi5v5.fixture";

// Spec ux-etats-vides-et-microcopie — R1/CA1 (un seul état vide), R2/CA2 (vocabulaire), R5 (icônes).

let mockChallengeAll: ChallengeAllResponse | undefined;
let mockVitesseJ3: ChallengeVitesseJ3Response | undefined;
let mockGardienJ3: ChallengeGardienJ3Response | undefined;
let mockMomentum: ChallengeJ1MomentumEntry[] = [];
let mockCreneaux: CreneauActivitePublic[] = [];
let mockStructure: StructureTournoi | undefined;
let mockMaintenant = new Date("2027-05-20T10:00:00+02:00");
let mockSelectedTeam: { id: string; name: string } | null = null;

vi.mock("../../hooks/useChallengeAll", () => ({
  useChallengeAll: () => ({ data: mockChallengeAll, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeVitesseFinales", () => ({
  useChallengeVitesseFinales: () => ({ data: mockVitesseJ3, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeMitraillette", () => ({ useChallengeMitraillette: () => ({ data: undefined }) }));
vi.mock("../../hooks/useChallengeGardienFinales", () => ({
  useChallengeGardienFinales: () => ({ data: mockGardienJ3, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useChallengeJ1Momentum", () => ({
  useChallengeJ1Momentum: () => ({ data: mockMomentum, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useTeams", () => ({
  useTeams: () => ({ data: [{ id: "rennes", name: "Rennes", logoUrl: null }], isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useCreneauxActivitePublics", () => ({
  useCreneauxActivitePublics: () => ({ data: mockCreneaux, isLoading: false, isError: false }),
}));
vi.mock("../../hooks/useMaintenant", () => ({
  useMaintenant: () => mockMaintenant,
}));
vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({ selectedTeam: mockSelectedTeam }),
}));

beforeAll(() => {
  (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo = vi.fn();
});

function creneau(id: number, activiteLabel: string, debut: string): CreneauActivitePublic {
  return { id, activiteId: id, activiteLabel, jour: "J1", debut, fin: debut, equipeId: 1, equipeNom: "Rennes" };
}

function tentative(overrides: Partial<ChallengeAttempt>): ChallengeAttempt {
  return {
    joueurId: "p1",
    joueurName: "Léo Martin",
    equipeId: "rennes",
    equipeName: "Rennes",
    equipeLogoUrl: null,
    atelierId: "vitesse-1",
    atelierLabel: "Atelier Vitesse",
    atelierType: "vitesse",
    phase: "evaluation",
    attemptDate: "2027-05-29T09:40:00+02:00",
    metrics: { type: "vitesse", tempsMs: 27000 },
    ...overrides,
  } as ChallengeAttempt;
}

function rendre() {
  return render(
    <MemoryRouter>
      <ChallengePage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockChallengeAll = { jour1: [], jour3: [], autres: [] };
  mockVitesseJ3 = { slots: {}, winnerId: null } as ChallengeVitesseJ3Response;
  mockGardienJ3 = undefined;
  mockMomentum = [];
  mockStructure = structure({ challenge: true, jours: [jour("J1", 1, "2027-05-29", "Samedi")] });
  mockCreneaux = [
    creneau(1, "Repas", "2027-05-29T08:00:00+02:00"),
    creneau(2, "Challenge", "2027-05-29T11:00:00+02:00"),
    creneau(3, "Challenge", "2027-05-29T09:30:00+02:00"),
  ];
  mockMaintenant = new Date("2027-05-20T10:00:00+02:00");
  mockSelectedTeam = null;
});

describe("ChallengePage — état vide de page (R1, CA1)", () => {
  it("avant le début : un seul message daté depuis la formule", () => {
    rendre();

    const etats = screen.getAllByTestId("etat-vide");
    expect(etats).toHaveLength(1);
    expect(etats[0]).toHaveAttribute("role", "status");
    expect(etats[0]).toHaveTextContent("Le challenge commence samedi 29 mai à 09:30");
  });

  it("avant le début : aucun « Aucune donn… », aucun « Aucun événement », aucun titre de section", () => {
    const { container } = rendre();

    expect(container.textContent).not.toMatch(/Aucune donn/i);
    expect(container.textContent).not.toMatch(/Aucun événement/i);
    expect(container.textContent).not.toMatch(/Aucun résultat pour cet atelier/);
    expect(screen.queryByText("En ce moment")).not.toBeInTheDocument();
    expect(screen.queryByText("Evaluation Joueur")).not.toBeInTheDocument();
    expect(screen.queryByText("Evaluation Gardien")).not.toBeInTheDocument();
  });

  it("avant le début : recherche et filtres du bandeau masqués (rien à filtrer)", () => {
    rendre();

    expect(screen.queryByPlaceholderText("Recherche joueur/équipe")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Finale Gardien" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Challenge" })).toBeInTheDocument();
  });

  it("créneau passé mais aucun résultat : « Les premiers résultats du challenge arrivent bientôt »", () => {
    mockMaintenant = new Date("2027-05-29T10:00:00+02:00");
    rendre();

    expect(screen.getByTestId("etat-vide")).toHaveTextContent("Les premiers résultats du challenge arrivent bientôt");
  });

  it("aucun créneau challenge publié : « Le programme du challenge sera publié prochainement »", () => {
    mockCreneaux = [creneau(1, "Repas", "2027-05-29T08:00:00+02:00")];
    rendre();

    expect(screen.getByTestId("etat-vide")).toHaveTextContent("Le programme du challenge sera publié prochainement");
  });

  it("données challenge pas encore chargées : pas d'état vide prématuré", () => {
    mockChallengeAll = undefined;
    rendre();

    expect(screen.queryByTestId("etat-vide")).not.toBeInTheDocument();
  });

  it("des tentatives J1 existent : pas d'état vide, l'évaluation est affichée", () => {
    mockChallengeAll = { jour1: [tentative({})], jour3: [], autres: [] };
    rendre();

    expect(screen.queryByTestId("etat-vide")).not.toBeInTheDocument();
    expect(screen.getByText("Evaluation Joueur")).toBeInTheDocument();
    expect(screen.getByText("Léo Martin")).toBeInTheDocument();
  });

  it("un passage « En ce moment » suffit à sortir de l'état vide, titre public « En ce moment »", () => {
    mockMomentum = [
      {
        teamId: "rennes",
        teamName: "Rennes",
        teamLogoUrl: null,
        slotStart: "2027-05-29T09:30:00+02:00",
        slotEnd: "2027-05-29T10:10:00+02:00",
        status: "planned",
        startedAt: null,
        finishedAt: null,
      } as ChallengeJ1MomentumEntry,
    ];
    rendre();

    expect(screen.queryByTestId("etat-vide")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "En ce moment" })).toBeInTheDocument();
    expect(screen.queryByText(/Momentum/)).not.toBeInTheDocument();
  });

  it("une finale vitesse J3 suffit à sortir de l'état vide", () => {
    mockVitesseJ3 = {
      slots: { F1: [{ id: "f1", name: "Finaliste", teamId: "rennes", teamName: "Rennes", status: "finalist" }] },
      winnerId: null,
    } as ChallengeVitesseJ3Response;
    rendre();

    expect(screen.queryByTestId("etat-vide")).not.toBeInTheDocument();
    expect(screen.getByText(/Finales Challenge Joueur/)).toBeInTheDocument();
  });

  it("sections vides masquées : avec seulement du joueur, pas de bloc « Evaluation Gardien »", () => {
    mockChallengeAll = { jour1: [tentative({})], jour3: [], autres: [] };
    rendre();

    expect(screen.queryByText("Evaluation Gardien")).not.toBeInTheDocument();
    expect(screen.queryByText(/Aucune donn/)).not.toBeInTheDocument();
  });

  it("une recherche sans résultat ne déclenche pas l'état vide de page", () => {
    mockChallengeAll = { jour1: [tentative({})], jour3: [], autres: [] };
    rendre();

    fireEvent.change(screen.getByPlaceholderText("Recherche joueur/équipe"), { target: { value: "zzz" } });

    expect(screen.queryByTestId("etat-vide")).not.toBeInTheDocument();
    expect(screen.getByText("Evaluation Joueur")).toBeInTheDocument();
  });

  it("une équipe suivie sans tentative ne déclenche pas l'état vide de page", () => {
    mockSelectedTeam = { id: "paris", name: "Paris" };
    mockChallengeAll = { jour1: [tentative({})], jour3: [], autres: [] };
    rendre();

    expect(screen.queryByTestId("etat-vide")).not.toBeInTheDocument();
  });
});

describe("ChallengePage — icônes d'atelier (R5)", () => {
  beforeEach(() => {
    mockChallengeAll = {
      jour1: [
        tentative({ joueurId: "v", atelierType: "vitesse" }),
        tentative({ joueurId: "t", atelierId: "tir-1", atelierType: "tir", metrics: { type: "tir", tirs: [1], totalPoints: 1 } }),
        tentative({
          joueurId: "g",
          atelierId: "glisse-1",
          atelierType: "glisse_crosse",
          metrics: { type: "glisse_crosse", tempsMs: 30000, penalites: 0 },
        }),
      ],
      jour3: [],
      autres: [],
    } as ChallengeAllResponse;
  });

  it("aucune image chargée depuis drive.google.com/thumbnail", () => {
    const { container } = rendre();

    const srcs = Array.from(container.querySelectorAll("img")).map((img) => img.getAttribute("src") ?? "");
    expect(srcs.some((s) => s.includes("drive.google.com/thumbnail"))).toBe(false);
  });

  it("icônes vitesse, tir, agilité décoratives : alt vide, aria-hidden, sans lazy loading", () => {
    rendre();

    for (const atelier of ["vitesse", "tir", "agilite"]) {
      const icones = screen.getAllByTestId(`icone-atelier-${atelier}`);
      expect(icones.length).toBeGreaterThan(0);
      for (const icone of icones) {
        expect(icone).toHaveAttribute("alt", "");
        expect(icone).toHaveAttribute("aria-hidden", "true");
        expect(icone).not.toHaveAttribute("loading", "lazy");
      }
    }
  });

  it("le libellé texte voisin porte le sens de l'atelier", () => {
    rendre();

    expect(screen.getByText("Joueur - Atelier Vitesse")).toBeInTheDocument();
    expect(screen.getByText("Joueur - Atelier Tir")).toBeInTheDocument();
    expect(screen.getByText("Joueur - Atelier Agilité")).toBeInTheDocument();
    expect(screen.queryByAltText(/Atelier/)).not.toBeInTheDocument();
  });
});
