import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useNavigate } from "react-router-dom";
import { useEffect } from "react";

import TableDeMarqueOperatorPage from "../TableDeMarqueOperatorPage";
import type { MatchLiveDetail, EffectifsMatch } from "../../api/tableDeMarque";

const mockUseInscriptionSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => mockUseInscriptionSession(),
}));

vi.mock("../../hooks/useMatches", () => ({
  useMatches: () => ({
    data: [
      {
        id: "1",
        teamA: "Rennes",
        teamB: "Paris",
        competitionType: "5v5",
        status: "ongoing",
      },
    ],
    isLoading: false,
  }),
}));

vi.mock("../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  fetchEffectifsMatch: vi.fn(),
}));

// L'écran opérateur (feature 2) a ses propres tests : ici, on vérifie seulement
// que la page le rend pour un opérateur, avec son token.
// Le stub expose matchInitial et compte ses montages (clé = paramètre ?match=).
const montages = vi.fn();
vi.mock("../../components/tableDeMarque/ecran/EcranOperateur", async () => {
  const { useEffect } = await import("react");
  function EcranOperateurStub({ token, matchInitial }: { token: string; matchInitial?: number | null }) {
    useEffect(() => {
      montages(matchInitial ?? null);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return (
      <div data-testid="ecran-operateur-stub" data-match-initial={String(matchInitial ?? "")}>
        {token}
      </div>
    );
  }
  return { default: EcranOperateurStub };
});

import * as api from "../../api/tableDeMarque";

const LIVE_MOCK: MatchLiveDetail = {
  matchLive: {
    numMatch: 1,
    etat: "EN_PAUSE",
    tempsEcouleSecondes: 90,
    chronoEnCours: false,
    chronoDerniereMajAt: null,
    score1Cache: 1,
    score2Cache: 0,
    createdAt: "2026-09-04T10:00:00.000Z",
    updatedAt: "2026-09-04T10:00:00.000Z",
  },
  buts: [],
  penalites: [],
};

const EFFECTIFS_MOCK: EffectifsMatch = {
  equipe1: { equipeId: 10, nom: "Rennes", joueurs: [], coachs: [] },
  equipe2: { equipeId: 20, nom: "Paris", joueurs: [], coachs: [] },
};

const navigation: { naviguer?: ReturnType<typeof useNavigate> } = {};
function CaptureNavigate() {
  const naviguer = useNavigate();
  useEffect(() => {
    navigation.naviguer = naviguer;
  }, [naviguer]);
  return null;
}
const naviguer = (url: string) => navigation.naviguer!(url);

function renderPage(url = "/table-de-marque") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <CaptureNavigate />
        <TableDeMarqueOperatorPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function selectMatch() {
  const select = screen.getByRole("combobox");
  fireEvent.change(select, { target: { value: "1|Rennes vs Paris" } });
}

describe("TableDeMarqueOperatorPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.fetchMatchLive as ReturnType<typeof vi.fn>).mockResolvedValue(LIVE_MOCK);
    (api.fetchEffectifsMatch as ReturnType<typeof vi.fn>).mockResolvedValue(EFFECTIFS_MOCK);
  });

  it("affiche un spinner pendant le chargement de la session", () => {
    mockUseInscriptionSession.mockReturnValue({ role: null, token: null, isLoading: true });
    const { container } = renderPage();
    expect(container.querySelector(".animate-spin")).toBeTruthy();
  });

  it("un visiteur (rôle null) n'a accès qu'à une vue lecture seule, sans contrôles opérateur", async () => {
    mockUseInscriptionSession.mockReturnValue({ role: null, token: null, isLoading: false });
    renderPage();

    await selectMatch();

    expect(await screen.findByText("Vue lecture seule")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Démarrer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lancer l'annonce" })).not.toBeInTheDocument();
  });

  it.each(["TABLE_DE_MARQUE", "ORGANISATEUR"])(
    "un %s ouvre directement l'écran opérateur, avec son token, sans passer par le sélecteur",
    (role) => {
      mockUseInscriptionSession.mockReturnValue({ role, token: "test-token", isLoading: false });
      renderPage();

      expect(screen.getByTestId("ecran-operateur-stub")).toHaveTextContent("test-token");
      expect(screen.queryByRole("option", { name: "— Choisir un match —" })).not.toBeInTheDocument();
      expect(screen.queryByText("Vue lecture seule")).not.toBeInTheDocument();
    },
  );

  it("un responsable d'équipe garde la vue lecture seule", async () => {
    mockUseInscriptionSession.mockReturnValue({ role: "RESPONSABLE_EQUIPE", token: "t", isLoading: false });
    renderPage();

    expect(screen.queryByTestId("ecran-operateur-stub")).not.toBeInTheDocument();
    await selectMatch();
    expect(await screen.findByText("Vue lecture seule")).toBeInTheDocument();
  });
});

// docs/specs/tdm-navigation-acces-operateur.md §2.4 — lien profond ?match=N.
describe("TableDeMarqueOperatorPage — lien profond ?match=", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseInscriptionSession.mockReturnValue({ role: "ORGANISATEUR", token: "tok", isLoading: false });
  });

  const stub = () => screen.getByTestId("ecran-operateur-stub");

  it("?match=33 : l'écran reçoit matchInitial = 33", () => {
    renderPage("/table-de-marque?match=33");
    expect(stub()).toHaveAttribute("data-match-initial", "33");
  });

  it.each(["/table-de-marque", "/table-de-marque?match=", "/table-de-marque?match=abc", "/table-de-marque?match=0", "/table-de-marque?match=-1", "/table-de-marque?match=3.5"])(
    "%s : pas de match demandé (ouverture automatique)",
    (url) => {
      renderPage(url);
      expect(stub()).toHaveAttribute("data-match-initial", "");
    },
  );

  it("passer de ?match=33 à /table-de-marque (onglet « Table ») remonte l'écran en ouverture automatique", () => {
    renderPage("/table-de-marque?match=33");
    expect(montages).toHaveBeenLastCalledWith(33);

    act(() => naviguer("/table-de-marque"));

    expect(montages).toHaveBeenCalledTimes(2);
    expect(montages).toHaveBeenLastCalledWith(null);
    expect(stub()).toHaveAttribute("data-match-initial", "");
  });

  it("passer de ?match=33 à ?match=31 remonte l'écran sur le N°31", () => {
    renderPage("/table-de-marque?match=33");
    act(() => naviguer("/table-de-marque?match=31"));
    expect(montages).toHaveBeenCalledTimes(2);
    expect(stub()).toHaveAttribute("data-match-initial", "31");
  });

  it("un autre paramètre de l'URL ne remonte pas l'écran", () => {
    renderPage("/table-de-marque?match=33");
    act(() => naviguer("/table-de-marque?match=33&x=1"));
    expect(montages).toHaveBeenCalledTimes(1);
  });

  it("critère 3 : un visiteur ou un responsable avec ?match= garde la vue lecture seule", () => {
    for (const role of [null, "RESPONSABLE_EQUIPE"]) {
      mockUseInscriptionSession.mockReturnValue({ role, token: role ? "t" : null, isLoading: false });
      const { unmount } = renderPage("/table-de-marque?match=33");
      expect(screen.queryByTestId("ecran-operateur-stub")).not.toBeInTheDocument();
      expect(screen.getByRole("option", { name: "— Choisir un match —" })).toBeInTheDocument();
      unmount();
    }
  });
});
