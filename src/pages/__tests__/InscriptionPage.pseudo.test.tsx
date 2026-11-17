import "@testing-library/jest-dom/vitest";
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../api/env", () => ({
  getApiBaseUrl: () => "http://localhost:3000",
}));

const mockGetIdToken = vi.fn().mockResolvedValue("fake-firebase-token");
// uid requis : InscriptionPage appelle queryClient.setQueryData(PROFIL_QUERY_KEY(user.uid), ...)
// après la mise à jour du pseudo. Sans uid, la clé de cache ne correspond pas à celle
// utilisée par useInscriptionSession (qui utilise user?.uid ?? null).
const mockUser = {
  getIdToken: mockGetIdToken,
  uid: "test-uid-123",
} as unknown as import("../../auth/types").AuthUser;

const mockUseAuth = vi.fn();
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockFetchEditionCourante = vi.fn();
const mockFetchEquipesReferentiel = vi.fn();
const mockFetchProfilInscription = vi.fn();
const mockUpdatePseudo = vi.fn();
const mockFetchMaCandidature = vi.fn();

vi.mock("../../api/inscription", () => ({
  fetchEditionCourante: (...args: unknown[]) => mockFetchEditionCourante(...args),
  fetchEquipesReferentiel: (...args: unknown[]) => mockFetchEquipesReferentiel(...args),
  createEquipeDemande: vi.fn(),
  fetchProfilInscription: (...args: unknown[]) => mockFetchProfilInscription(...args),
  updatePseudo: (...args: unknown[]) => mockUpdatePseudo(...args),
  fetchMaCandidature: (...args: unknown[]) => mockFetchMaCandidature(...args),
  soumettreCanditature: vi.fn(),
  fetchToutesCandidatures: vi.fn(),
  accepterCandidature: vi.fn(),
  promouvoCandidature: vi.fn(),
  mettreListeAttente: vi.fn(),
  refuserCandidature: vi.fn(),
  validerPaiement: vi.fn(),
  validerDossier: vi.fn(),
  rouvrirDossier: vi.fn(),
}));

let InscriptionPage: typeof import("../InscriptionPage").default;

// InscriptionPage appelle useQueryClient() (TanStack Query) depuis le refactoring
// qui a remplacé useState/useEffect par useInscriptionSession(). Un QueryClientProvider
// est fourni par createWrapper() pour chaque rendu de test.
function createWrapper() {
  const queryClient = new QueryClient({
    // retryDelay: 0 — la requête profil définit son propre `retry` (pas de
    // nouvel essai sur 401/403) qui prime sur retry:false ; sans délai, ses
    // nouveaux essais sur erreur réseau ne ralentissent pas les tests.
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  }
  return { queryClient, Wrapper };
}

beforeEach(async () => {
  vi.clearAllMocks();
  mockGetIdToken.mockResolvedValue("fake-firebase-token");
  mockUseAuth.mockReturnValue({
    user: mockUser,
    token: "fake-firebase-token",
    loading: false,
    configured: true,
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    logout: vi.fn(),
  });
  mockFetchEditionCourante.mockResolvedValue(null);
  mockFetchEquipesReferentiel.mockResolvedValue([]);
  mockFetchProfilInscription.mockResolvedValue({ id: 1, pseudo: null, role: "RESPONSABLE_EQUIPE" });
  mockFetchMaCandidature.mockResolvedValue(null);

  ({ default: InscriptionPage } = await import("../InscriptionPage"));
});

describe("InscriptionPage — plus d'écran pseudo", () => {
  it("goes straight to the registration form for a responsable without a pseudo, showing the « faisons connaissance » message", async () => {
    mockFetchEditionCourante.mockResolvedValue({
      id: 1,
      etape: "INSCRIPTIONS_OUVERTES",
      msgFaisonsConnaissance: "Bienvenue au RCHC !",
    });

    const { Wrapper } = createWrapper();
    render(<InscriptionPage />, { wrapper: Wrapper });

    expect(await screen.findByText("Pour inscrire ton équipe, suis ces 3 étapes !")).toBeInTheDocument();
    expect(screen.getByText("Bienvenue au RCHC !")).toBeInTheDocument();
    expect(screen.queryByLabelText("Ton pseudo")).not.toBeInTheDocument();
    expect(mockUpdatePseudo).not.toHaveBeenCalled();
  });

  it("shows the registration status, not a pseudo screen, for a responsable without a pseudo but with a candidature", async () => {
    mockFetchMaCandidature.mockResolvedValue({
      id: 7,
      equipeNom: "Les Castors",
      equipeLogoUrl: null,
      statut: "CANDIDATE",
      createdAt: "2026-11-01T10:00:00.000Z",
      nbJoueurs: 0,
      fraisInscriptionPaye: false,
      repasPaiementRecu: false,
    });

    const { Wrapper } = createWrapper();
    render(<InscriptionPage />, { wrapper: Wrapper });

    expect(await screen.findByText("Les Castors")).toBeInTheDocument();
    expect(screen.queryByLabelText("Ton pseudo")).not.toBeInTheDocument();
  });

  it("logs out instead of showing the pseudo screen when the session is refused (expired JWT → 401)", async () => {
    const { ServerError } = await import("../../api/errors");
    mockFetchProfilInscription.mockRejectedValue(new ServerError(401, "Token invalide ou expiré"));
    const logout = vi.fn();
    mockUseAuth.mockReturnValue({ user: mockUser, token: "expired-token", loading: false, logout });

    const { Wrapper } = createWrapper();
    render(<InscriptionPage />, { wrapper: Wrapper });

    await waitFor(() => expect(logout).toHaveBeenCalled());
    expect(screen.queryByLabelText("Ton pseudo")).not.toBeInTheDocument();
  });

  it("shows an error, not the pseudo screen, when the profile cannot be loaded", async () => {
    mockFetchProfilInscription.mockRejectedValue(new Error("network error"));

    const { Wrapper } = createWrapper();
    render(<InscriptionPage />, { wrapper: Wrapper });

    expect(
      await screen.findByText("Impossible de charger ton profil. Réessaie plus tard."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Ton pseudo")).not.toBeInTheDocument();
  });
});
