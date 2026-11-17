import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import AuthCallbackPage from "../AuthCallbackPage";

const mockNavigate = vi.fn();
const mockSetAuthToken = vi.fn();
const mockConsumeRedirectPath = vi.fn();
const mockFetchMaCandidature = vi.fn();
const mockMarquerArriveeStatut = vi.fn();

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ setAuthToken: mockSetAuthToken }),
}));

vi.mock("../../auth/postLoginRedirect", () => ({
  consumeRedirectPath: (fallback: string) => mockConsumeRedirectPath(fallback),
}));

vi.mock("../../auth/arriveeStatutInscription", () => ({
  marquerArriveeStatut: () => mockMarquerArriveeStatut(),
}));

vi.mock("../../api/inscription", () => ({
  fetchMaCandidature: (token: string) => mockFetchMaCandidature(token),
}));

vi.mock("react-router-dom", async (orig) => {
  const mod = await orig();
  return {
    ...(mod as any),
    useNavigate: () => mockNavigate,
  };
});

const CANDIDATURE = {
  id: 7,
  equipeNom: "Les Castors",
  equipeLogoUrl: null,
  statut: "CANDIDATE",
  createdAt: "2026-11-01T10:00:00.000Z",
  nbJoueurs: 0,
  fraisInscriptionPaye: false,
  repasPaiementRecu: false,
};

function renderPage() {
  // AuthCallbackPage lit window.location.search directement (pas useSearchParams) :
  // MemoryRouter ne touche pas window.location, il faut le poser explicitement.
  window.history.pushState({}, "", "/auth/callback?token=fake-jwt");
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthCallbackPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  mockSetAuthToken.mockClear();
  mockMarquerArriveeStatut.mockClear();
  mockConsumeRedirectPath.mockReturnValue("/inscription");
  mockFetchMaCandidature.mockReset();
  mockFetchMaCandidature.mockResolvedValue(null);
});

describe("AuthCallbackPage", () => {
  it("stocke le token puis redirige vers la page mémorisée par consumeRedirectPath (pas systématiquement /inscription)", async () => {
    mockConsumeRedirectPath.mockReturnValue("/challenge");
    renderPage();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/challenge", { replace: true });
    });
    expect(mockSetAuthToken).toHaveBeenCalledWith("fake-jwt");
    expect(mockConsumeRedirectPath).toHaveBeenCalledWith("/inscription");
    expect(mockMarquerArriveeStatut).not.toHaveBeenCalled();
  });

  it("retombe sur /inscription quand rien n'a été mémorisé", async () => {
    mockConsumeRedirectPath.mockReturnValue("/inscription");
    renderPage();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/inscription", { replace: true });
    });
  });

  it("envoie un référent qui a une candidature sur son statut (/inscription), même depuis une autre page", async () => {
    mockConsumeRedirectPath.mockReturnValue("/");
    mockFetchMaCandidature.mockResolvedValue(CANDIDATURE);
    renderPage();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/inscription", { replace: true });
    });
    expect(mockFetchMaCandidature).toHaveBeenCalledWith("fake-jwt");
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockMarquerArriveeStatut).toHaveBeenCalled();
  });

  it("revient à la page mémorisée si la candidature ne peut pas être chargée", async () => {
    mockConsumeRedirectPath.mockReturnValue("/planning");
    mockFetchMaCandidature.mockRejectedValue(new Error("network error"));
    renderPage();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/planning", { replace: true });
    });
  });
});
