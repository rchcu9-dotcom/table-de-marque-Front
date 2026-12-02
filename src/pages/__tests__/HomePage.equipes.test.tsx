import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { Team } from "../../api/team";
import HomePage from "../HomePage";
import Accueil2Page from "../Accueil2Page";
import {
  EQUIPES_14_LIGNES,
  EQUIPES_2026_LIGNES,
  EQUIPES_2027_LIGNES,
  EQUIPES_2027_ORDRE_ATTENDU,
} from "../../utils/__tests__/fixtures/equipes2027.fixture";

/**
 * Spec accueil-equipes-selon-formule — grille « Équipes » de l'accueil et de l'accueil 2 :
 * dédoublonnage par id, borne = nbPlacesMax de l'édition courante (CA1, CA2, CA3, CA4, CA7).
 */

let mockTeams: Team[] = [];
let mockEdition: { nbPlacesMax: number } | undefined;
const mockNavigate = vi.fn();

vi.mock("../../hooks/useTeams", () => ({
  useTeams: () => ({ data: mockTeams, isLoading: false, isError: false }),
}));

vi.mock("../../hooks/useEditionCourante", () => ({
  useEditionCourante: () => ({ data: mockEdition }),
}));

vi.mock("../../hooks/useMatches", () => ({
  useMatches: () => ({ data: [], isLoading: false, isError: false }),
}));

vi.mock("../../hooks/useMeals", () => ({
  useMeals: () => ({ data: { mealOfDay: null } }),
}));

vi.mock("../../hooks/useChallengeJ1Momentum", () => ({
  useChallengeJ1Momentum: () => ({ data: [], isLoading: false, isError: false }),
}));

vi.mock("../../hooks/useChallengeVitesseJ3", () => ({
  useChallengeVitesseJ3: () => ({ data: null, isLoading: false, isError: false }),
}));

vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [], isLoading: false }),
}));

vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({ selectedTeam: null, setSelectedTeam: vi.fn(), toggleMuted: vi.fn() }),
}));

vi.mock("react-router-dom", async (orig) => {
  const mod = await orig();
  return { ...(mod as object), useNavigate: () => mockNavigate };
});

function Wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

function cartesEquipes(): string[] {
  const grille = screen.getByTestId("home-teams-grid");
  return within(grille)
    .queryAllByTestId(/^home-teams-card-/)
    .map((el) => el.getAttribute("data-testid")!.replace("home-teams-card-", ""));
}

let errorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  mockTeams = [];
  mockEdition = undefined;
  mockNavigate.mockReset();
  errorSpy = vi.spyOn(console, "error");
});

afterEach(() => {
  errorSpy.mockRestore();
});

function clesDupliqueesSignalees() {
  return (errorSpy.mock.calls as unknown[][]).some((args) =>
    args.some((a: unknown) => typeof a === "string" && a.includes("same key")),
  );
}

describe.each([
  ["HomePage", HomePage],
  ["Accueil2Page", Accueil2Page],
])("%s — grille des équipes selon la formule", (_nom, Page) => {
  it("CA1/CA2/CA7 — 20 lignes /equipes et nbPlacesMax = 12 : 12 cartes d'id distinct, poule A puis B, sans clé dupliquée", () => {
    mockTeams = EQUIPES_2027_LIGNES;
    mockEdition = { nbPlacesMax: 12 };

    render(<Page />, { wrapper: Wrapper });

    const ids = cartesEquipes();
    expect(ids).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    expect(new Set(ids).size).toBe(12);
    expect(clesDupliqueesSignalees()).toBe(false);
  });

  it("CA3 — édition 2026 (16 équipes, nbPlacesMax = 16) : 16 cartes", () => {
    mockTeams = EQUIPES_2026_LIGNES;
    mockEdition = { nbPlacesMax: 16 };

    render(<Page />, { wrapper: Wrapper });

    expect(cartesEquipes()).toHaveLength(16);
  });

  it("CA4 — édition indisponible : toutes les équipes dédoublonnées, sans borne", () => {
    mockTeams = EQUIPES_14_LIGNES;
    mockEdition = undefined;

    render(<Page />, { wrapper: Wrapper });

    expect(cartesEquipes()).toHaveLength(14);
    expect(clesDupliqueesSignalees()).toBe(false);
  });

  it("CA5 — 14 équipes distinctes et nbPlacesMax = 12 : 12 cartes", () => {
    mockTeams = EQUIPES_14_LIGNES;
    mockEdition = { nbPlacesMax: 12 };

    render(<Page />, { wrapper: Wrapper });

    expect(cartesEquipes()).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
  });
});
