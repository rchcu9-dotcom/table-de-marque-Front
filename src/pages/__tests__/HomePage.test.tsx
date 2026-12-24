import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, waitFor, act, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { Match } from "../../api/match";
import type { ChallengeJ1MomentumEntry, ChallengeVitesseJ3Response } from "../../api/challenge";
import type { CreneauActivitePublic } from "../../api/tournoi";
import { jour, structure } from "../../utils/__tests__/tournoi5v5.fixture";

let HomePage: typeof import("../HomePage").default;
let mockMatches: Match[] = [];
let mockMeals: { mealOfDay: { dateTime: string | null; message?: string | null } | null } | null = null;
let mockChallengeJ1Momentum: ChallengeJ1MomentumEntry[] = [];
let mockChallengeVitesseJ3: ChallengeVitesseJ3Response | null = null;
const mockNavigate = vi.fn();
let dateNowSpy: ReturnType<typeof vi.spyOn> | null = null;
const RealDate = Date;
let mockSelectedTeam: {
  selectedTeam: { id: string; name: string; logoUrl?: string } | null;
  setSelectedTeam: ReturnType<typeof vi.fn>;
  toggleMuted: ReturnType<typeof vi.fn>;
};

// Spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas- §2.6 (CA14) : le jour affiché
// pour l'équipe suivie vient de `structure.jours`, la « Prochaine activité » des créneaux publics.
// Jours alignés sur les dates des matchs de ce fichier (17–19 janvier 2026).
const STRUCTURE_JANVIER = structure({
  jours: [
    jour("J1", 1, "2026-01-17", "Samedi"),
    jour("J2", 2, "2026-01-18", "Dimanche"),
    jour("J3", 3, "2026-01-19", "Lundi"),
  ],
  competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J1", "J2", "J3"] }],
});
// Spec ux-accueil-blocs-selon-formule : formule 2026 rejouée (3 jours, 3v3 en J2, Challenge en J1).
const ACTIVITE_CHALLENGE = { id: -2, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] };
const STRUCTURE_2026_JANVIER = structure({
  challenge: true,
  jours: STRUCTURE_JANVIER.jours,
  competitions: [
    { type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J1", "J2", "J3"] },
    { type: "3v3", dureeMatchMin: 30, dureeMatchFinaleMin: null, jours: ["J2"] },
  ],
  activites: [ACTIVITE_CHALLENGE],
});
// Même formule, jours alignés sur les tests des finales vitesse (28/02 → 02/03/2026).
const STRUCTURE_2026_MARS = structure({
  ...STRUCTURE_2026_JANVIER,
  jours: [
    jour("J1", 1, "2026-02-28", "Samedi"),
    jour("J2", 2, "2026-03-01", "Dimanche"),
    jour("J3", 3, "2026-03-02", "Lundi"),
  ],
});
let mockStructure = STRUCTURE_JANVIER;
let mockCreneaux: CreneauActivitePublic[] = [];
let j1MomentumOptions: Array<{ enabled?: boolean } | undefined> = [];
let vitesseJ3Options: Array<{ enabled?: boolean } | undefined> = [];

function creneauChallenge(id: number, equipeId: number, equipeNom: string, debut: string, fin: string): CreneauActivitePublic {
  return { id, activiteId: -2, activiteLabel: "Challenge", jour: "J1", debut, fin, equipeId, equipeNom };
}

vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));

vi.mock("../../hooks/useCreneauxActivitePublics", () => ({
  useCreneauxActivitePublics: () => ({ data: mockCreneaux, isLoading: false, isError: false }),
}));

vi.mock("../../api/match", () => ({
  fetchMatches: vi.fn(() => Promise.resolve(mockMatches)),
}));

vi.mock("../../hooks/useTeams", () => ({
  useTeams: () => ({
    data: [
      { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      { id: "paris", name: "Paris", logoUrl: "logo-paris" },
    ],
    isLoading: false,
    isError: false,
  }),
}));

// Formule du tournoi (spec accueil-equipes-selon-formule) : pas d'appel réseau
// à /inscription/edition/courante, édition non chargée = pas de borne.
vi.mock("../../hooks/useEditionCourante", () => ({
  useEditionCourante: () => ({ data: undefined }),
}));

vi.mock("../../hooks/useMeals", () => ({
  useMeals: () => ({
    data: mockMeals,
  }),
}));

vi.mock("../../hooks/useChallengeJ1Momentum", () => ({
  useChallengeJ1Momentum: (options?: { enabled?: boolean }) => {
    j1MomentumOptions.push(options);
    return { data: mockChallengeJ1Momentum, isLoading: false, isError: false };
  },
}));

vi.mock("../../hooks/useChallengeVitesseJ3", () => ({
  useChallengeVitesseJ3: (options?: { enabled?: boolean }) => {
    vitesseJ3Options.push(options);
    return { data: mockChallengeVitesseJ3, isLoading: false, isError: false };
  },
}));


vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => mockSelectedTeam,
}));

vi.mock("react-router-dom", async (orig) => {
  const mod = await orig();
  return {
    ...(mod as any),
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../hooks/usePartenaires", () => ({
  usePartenaires: () => ({ data: [], isLoading: false }),
}));

function createWrapper() {
  const queryClient = new QueryClient();
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

async function renderHome(simulatedNow: string) {
  vi.resetModules();
  dateNowSpy?.mockRestore();
  const fixedNow = new RealDate(simulatedNow);
  globalThis.Date = class extends RealDate {
    constructor(value?: string | number | Date) {
      super(value === undefined ? fixedNow.toISOString() : value);
    }

    static now() {
      return fixedNow.getTime();
    }
  } as DateConstructor;
  dateNowSpy = vi.spyOn(Date, "now").mockReturnValue(new Date(simulatedNow).getTime());
  HomePage = (await import("../HomePage")).default;
  render(<HomePage />, { wrapper: createWrapper() });
}

function getHeroSection() {
  return screen.getByTestId("home-hero-title").closest("section") as HTMLElement;
}

function getHeroSubtitle() {
  return within(getHeroSection()).getByText(
    (_content, element) => element?.tagName.toLowerCase() === "p" && !element.hasAttribute("data-testid"),
  );
}

function getSelectedTeamButton(label: "Samedi" | "Dimanche" | "Lundi") {
  return screen.getByRole("button", {
    name: (_name, element) => {
      const text = element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
      return text === `${label} · Rennes`;
    },
  });
}

beforeEach(() => {
  mockNavigate.mockReset();
  mockMeals = { mealOfDay: null };
  mockCreneaux = [];
  mockStructure = STRUCTURE_JANVIER;
  j1MomentumOptions = [];
  vitesseJ3Options = [];
  mockChallengeJ1Momentum = [];
  mockChallengeVitesseJ3 = null;
  mockSelectedTeam = {
    selectedTeam: null,
    setSelectedTeam: vi.fn(),
    toggleMuted: vi.fn(),
  };
});

afterEach(() => {
  dateNowSpy?.mockRestore();
  dateNowSpy = null;
  globalThis.Date = RealDate;
});

describe("HomePage dynamique", () => {
  it("affiche la section 'En ce moment' pendant le tournoi avec live centrÃ© et cartes cliquables", async () => {
    mockMatches = [
      {
        id: "m-last",
        date: "2026-01-17T12:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
      {
        id: "m-next",
        date: "2026-01-17T15:00:00Z",
        teamA: "E",
        teamB: "F",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
      {
        id: "c1",
        date: "2026-01-17T13:00:00Z",
        teamA: "Glace",
        teamB: "N/A",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "challenge",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const momentum = await screen.findByTestId("home-momentum");
    const cards = within(momentum).getAllByTestId(/home-momentum-card-/);
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(within(momentum).getByTestId("home-momentum-card-m-last")).toBeInTheDocument();
    expect(within(momentum).getByTestId("home-momentum-card-m-live")).toBeInTheDocument();
    expect(within(momentum).getByTestId("home-momentum-card-m-next")).toBeInTheDocument();
    const focusMarker = within(screen.getByTestId("home-now-5v5")).getByTestId("home-momentum-focus");
    const focusedCard = focusMarker.closest('[data-testid^="home-momentum-card-"]') as HTMLElement;
    expect(focusedCard).toHaveAttribute("data-testid", "home-momentum-card-m-live");

    screen.getByTestId("home-momentum-card-m-live").click();
    expect(mockNavigate).toHaveBeenCalledWith("/matches/m-live");
  });

  it("affiche le badge Live quand un match 5v5 est ongoing", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-live-badge")).toHaveTextContent(/live/i);
  });

  it("affiche le badge ECART vert pour le match 5v5 en cours et le place avant Live", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        ecart: 12,
      },
      {
        id: "m-challenge",
        date: "2026-01-17T14:05:00Z",
        teamA: "Sprint",
        teamB: "Challenge",
        status: "ongoing",
        scoreA: null,
        scoreB: null,
        competitionType: "challenge",
        ecart: -9,
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const ecartBadge = await screen.findByTestId("home-hero-ecart-badge");
    const liveBadge = await screen.findByTestId("home-live-badge");

    expect(ecartBadge).toHaveTextContent(`12" d'avance`);
    expect(ecartBadge).toHaveClass("border-emerald-200/70");
    expect(ecartBadge.compareDocumentPosition(liveBadge) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("affiche le badge ECART rouge depuis le dernier match 5v5 termine s'il n'y a pas de live", async () => {
    mockMatches = [
      {
        id: "m-finished-old",
        date: "2026-01-17T10:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "finished",
        scoreA: 3,
        scoreB: 2,
        competitionType: "5v5",
        ecart: 4,
      },
      {
        id: "m-finished-last",
        date: "2026-01-17T12:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
        ecart: -7,
      },
      {
        id: "m-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "Lyon",
        teamB: "Angers",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const ecartBadge = await screen.findByTestId("home-hero-ecart-badge");

    expect(ecartBadge).toHaveTextContent('7" de retard');
    expect(ecartBadge).toHaveClass("border-rose-200/70");
    expect(screen.queryByTestId("home-live-badge")).not.toBeInTheDocument();
  });

  it("masque le badge ECART si la valeur est 0 ou absente", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        ecart: 0,
      },
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
        ecart: null,
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(screen.queryByTestId("home-hero-ecart-badge")).not.toBeInTheDocument();
  });

  it("rend le badge Live interactif et navigue vers /live au clic", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-03-02T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-03-02T14:30:00Z");

    const badge = await screen.findByRole("button", { name: /aller a la page live/i });

    expect(badge).toHaveTextContent(/live/i);

    fireEvent.click(badge);

    expect(mockNavigate).toHaveBeenCalledWith("/live");
  });

  it("masque le badge Live s'il n'y a pas de 5v5 ongoing", async () => {
    mockMatches = [
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "Lyon",
        teamB: "Angers",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(screen.queryByTestId("home-live-badge")).not.toBeInTheDocument();
  });

  it("expose le badge Live comme bouton focusable avec un libelle accessible", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const badge = await screen.findByRole("button", { name: /aller a la page live/i });

    badge.focus();
    expect(badge).toHaveFocus();
    expect(badge).toHaveAccessibleName("Aller a la page Live");
    expect(badge).toHaveTextContent(/live/i);
  });


  it("n'affiche pas de titre dynamique dans le bloc momentum Accueil", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const nowBlock = await screen.findByTestId("home-now");
    expect(within(nowBlock).queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("centre la valeur score/heure dans les cartes momentum", async () => {
    mockMatches = [
      {
        id: "m-planned",
        date: "2026-01-17T16:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const center = await screen.findByTestId("home-momentum-center-m-planned");
    expect(center).toHaveClass("justify-self-center");
    expect(center).toHaveClass("text-center");
    expect(screen.getByTestId("home-momentum-card-m-planned")).toHaveClass("w-full");
    expect(screen.getByTestId("home-momentum-card-m-planned")).toHaveClass("md:flex-auto");
  });

  it("affiche l'heure pour planned et le score pour ongoing/finished dans la zone centrale", async () => {
    mockMatches = [
      {
        id: "m-planned",
        date: "2026-01-17T16:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
      {
        id: "m-ongoing",
        date: "2026-01-17T14:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 4,
        scoreB: 2,
        competitionType: "5v5",
      },
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "E",
        teamB: "F",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-momentum-center-m-planned")).toHaveTextContent(/\d{2}:\d{2}/);
    expect(screen.getByTestId("home-momentum-center-m-ongoing")).toHaveTextContent("4-2");
    expect(screen.getByTestId("home-momentum-center-m-finished")).toHaveTextContent("1-0");
  });

  it("sans match ongoing, le rendu central momentum reste cohÃƒÂ©rent", async () => {
    mockMatches = [
      {
        id: "m-last",
        date: "2026-01-17T12:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "C",
        teamB: "D",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const nextCenter = await screen.findByTestId("home-momentum-center-m-next");
    expect(screen.getByTestId("home-momentum-center-m-next")).toHaveClass("justify-self-center");
    expect(nextCenter).toHaveTextContent(/\d{2}:\d{2}/);
    expect(screen.queryByTestId("home-momentum-card-m-live")).not.toBeInTheDocument();
  });

  it("affiche Samedi pour l'Ã©quipe suivie avant et pendant le samedi du tournoi", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockMatches = [
      {
        id: "p-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
      {
        id: "p-last",
        date: "2026-01-17T11:00:00Z",
        teamA: "Rennes",
        teamB: "Lyon",
        status: "finished",
        scoreA: 3,
        scoreB: 2,
        competitionType: "5v5",
      },
      {
        id: "chal",
        date: "2026-01-17T13:00:00Z",
        teamA: "Rennes",
        teamB: "N/A",
        status: "ongoing",
        scoreA: null,
        scoreB: null,
        competitionType: "challenge",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const today = await screen.findByTestId("home-today");
    expect(within(today).getByTestId("home-today-next")).toHaveTextContent(/Rennes/i);
    expect(within(today).getByTestId("home-today-last")).toHaveTextContent(/Lyon/i);
    // R5 : prochain match avec le jour ; pas de section 3v3 sans compétition 3v3 dans la formule.
    expect(within(today).getByTestId("home-today-next-titre")).toHaveTextContent("Prochain match · samedi 17:00");
    expect(within(today).queryByTestId("home-today-alt")).not.toBeInTheDocument();
    expect(getSelectedTeamButton("Samedi")).toBeInTheDocument();
    expect(screen.getAllByText(/Équipe suivie : Rennes/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: /Équipes/i })).toBeInTheDocument();
  });

  it("affiche Dimanche pour l'Ã©quipe suivie le dimanche du tournoi", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockMatches = [
      {
        id: "j1",
        date: "2026-01-17T11:00:00Z",
        teamA: "Rennes",
        teamB: "Lyon",
        status: "finished",
        scoreA: 3,
        scoreB: 2,
        competitionType: "5v5",
      },
      {
        id: "j2",
        date: "2026-01-18T16:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
      {
        id: "j3",
        date: "2026-01-19T13:00:00Z",
        teamA: "Rennes",
        teamB: "Rouen",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-18T10:30:00Z");

    await waitFor(() => {
      expect(getSelectedTeamButton("Dimanche")).toBeInTheDocument();
    });
  });

  it("affiche Lundi pour l'Ã©quipe suivie le lundi du tournoi et apres", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockMatches = [
      {
        id: "j1",
        date: "2026-01-17T11:00:00Z",
        teamA: "Rennes",
        teamB: "Lyon",
        status: "finished",
        scoreA: 3,
        scoreB: 2,
        competitionType: "5v5",
      },
      {
        id: "j2",
        date: "2026-01-18T16:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 4,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "j3",
        date: "2026-01-19T13:00:00Z",
        teamA: "Rennes",
        teamB: "Rouen",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-20T10:30:00Z");

    await waitFor(() => {
      expect(getSelectedTeamButton("Lundi")).toBeInTheDocument();
    });
  });
  it("affiche la banniÃ¨re mode dÃ©gradÃ© quand le flux SSE signale une erreur", async () => {
    mockMatches = [];
    await renderHome("2026-01-17T14:30:00Z");

    await act(async () => {
      window.dispatchEvent(new Event("match-stream:error"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("home-degraded-banner")).toBeInTheDocument();
    });
  });

  // Ex-« Repas du jour » (/meals) : remplacé par la prochaine activité lue dans les créneaux publics (§2.6).
  it("affiche la prochaine activité de l'équipe suivie depuis les créneaux publics", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockCreneaux = [
      { id: 1, activiteId: 1, activiteLabel: "Repas", jour: "J1", debut: "2026-01-17T12:30:00+01:00", fin: "2026-01-17T13:10:00+01:00", equipeId: 1, equipeNom: "Rennes" },
      { id: 2, activiteId: 2, activiteLabel: "Challenge", jour: "J1", debut: "2026-01-17T16:00:00+01:00", fin: "2026-01-17T16:30:00+01:00", equipeId: 1, equipeNom: "Rennes" },
      { id: 3, activiteId: 1, activiteLabel: "Repas", jour: "J1", debut: "2026-01-17T15:00:00+01:00", fin: "2026-01-17T15:40:00+01:00", equipeId: 2, equipeNom: "Paris" },
    ];

    // 15:30 à Paris : le repas de Rennes est passé, son challenge est à venir.
    await renderHome("2026-01-17T14:30:00Z");

    const bloc = screen.getByTestId("home-today-activite");
    expect(bloc).toHaveTextContent("Prochaine activité");
    expect(bloc).toHaveTextContent("Samedi · Challenge");
    expect(bloc).toHaveTextContent(/16:00.*16:30/);
  });

  it("sans créneau pour l'équipe suivie : « Aucune activité planifiée »", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockCreneaux = [
      { id: 3, activiteId: 1, activiteLabel: "Repas", jour: "J1", debut: "2026-01-17T15:00:00+01:00", fin: "2026-01-17T15:40:00+01:00", equipeId: 2, equipeNom: "Paris" },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(screen.getByTestId("home-today-activite")).toHaveTextContent("Aucune activité planifiée");
  });

  it("affiche le fallback hero quand il n'y a pas de match en cours", async () => {
    mockMatches = [
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "Lyon",
        teamB: "Angers",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Ça joue !");
    expect(screen.getByTestId("home-hero-commentary")).toHaveTextContent("Prochain match en préparation");
  });

  it("affiche 'En cours' dans le sous-titre du hero pendant quand un match 5v5 est ongoing", async () => {
    mockMatches = [
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "Lyon",
        teamB: "Paris",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "Rennes",
        teamB: "Meudon",
        status: "ongoing",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "Nice",
        teamB: "Lille",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Ça joue !");
    expect(getHeroSubtitle()).toHaveTextContent("En cours : Rennes vs Meudon");
  });

  it("affiche 'Prochain match' dans le sous-titre du hero pendant sans match 5v5 ongoing", async () => {
    mockMatches = [
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-next",
        date: "2026-01-17T16:00:00Z",
        teamA: "Lyon",
        teamB: "Angers",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Ça joue !");
    expect(getHeroSubtitle()).toHaveTextContent("Prochain match : Lyon vs Angers");
  });

  it("avec une Ã©quipe suivie, garde le sous-titre match et affiche la ligne 'Ã‰quipe suivie'", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "Paris",
        teamB: "Lyon",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const heroSection = getHeroSection();
    await waitFor(() => {
      expect(getHeroSubtitle()).toHaveTextContent("En cours : Paris vs Lyon");
    });
    expect(within(heroSection).queryByText(/^Rennes$/)).not.toBeInTheDocument();
    expect(within(heroSection).getByText(/Équipe suivie : Rennes/i)).toBeInTheDocument();
  });

  it("utilise les placeholders du hero si les Ã©quipes du match sont absentes", async () => {
    mockMatches = [
      {
        id: "m-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "",
        teamB: undefined as unknown as string,
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Ça joue !");
    expect(getHeroSubtitle()).toHaveTextContent("En cours : Équipe A vs Équipe B");
  });

  // Spec ux-libelles-placeholders-groupes-statuts, D10 / G2 : sous-titre du hero nettoyé (R1, CA1).
  it("nettoie les placeholders à l'ancien format dans le sous-titre « Prochain match » du hero", async () => {
    mockMatches = [
      {
        id: "m-finished",
        date: "2026-01-17T12:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "5v5",
      },
      {
        id: "m-demi",
        date: "2026-01-17T16:00:00Z",
        teamA: "1er Groupe Poule A",
        teamB: "2e Groupe Poule B",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Ça joue !");
    const sousTitre = getHeroSubtitle();
    expect(sousTitre).toHaveTextContent("Prochain match : 1er Poule A vs 2e Poule B");
    expect(sousTitre.textContent).not.toMatch(/Groupe Poule|Groupe Demi/);
  });

  it("nettoie Vainqueur/Perdant à l'ancien format dans le sous-titre « En cours » du hero", async () => {
    mockMatches = [
      {
        id: "m-finale",
        date: "2026-01-17T14:00:00Z",
        teamA: "Vainqueur Groupe Demi-finale 1",
        teamB: "Vainqueur Demi-finale 2",
        status: "ongoing",
        scoreA: 0,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Ça joue !");
    expect(getHeroSubtitle()).toHaveTextContent("En cours : Vainqueur Demi-finale 1 vs Vainqueur Demi-finale 2");
  });

  it("prÃ©serve l'Ã©tat hero avant avec le premier match planifiÃ©", async () => {
    mockMatches = [
      {
        id: "m-first",
        date: "2026-01-17T10:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
      {
        id: "m-second",
        date: "2026-01-17T11:00:00Z",
        teamA: "Lyon",
        teamB: "Lille",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T09:00:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Prêts à jouer !");
    expect(getHeroSubtitle()).toHaveTextContent("Rennes vs Paris");
  });

  it("prÃ©serve l'Ã©tat hero aprÃ¨s avec le dernier match terminÃ©", async () => {
    mockMatches = [
      {
        id: "m-finished-1",
        date: "2026-01-17T10:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
      {
        id: "m-finished-2",
        date: "2026-01-17T12:00:00Z",
        teamA: "Lyon",
        teamB: "Lille",
        status: "finished",
        scoreA: 3,
        scoreB: 2,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T18:00:00Z");

    expect(await screen.findByTestId("home-hero-title")).toHaveTextContent("Clap de fin !");
    expect(getHeroSubtitle()).toHaveTextContent("Lyon vs Lille");
  });

  it("conserve les accents dans le ticker", async () => {
    mockMatches = [
      {
        id: "m-prev",
        date: "2026-01-17T10:00:00Z",
        teamA: "Rennes",
        teamB: "Paris",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
      {
        id: "m-focus",
        date: "2026-01-17T12:00:00Z",
        teamA: "Lyon",
        teamB: "Angers",
        status: "finished",
        scoreA: 2,
        scoreB: 2,
        competitionType: "5v5",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const ticker = await screen.findByTestId("home-focus-ticker");
    // R4 : « Dernier résultat » (accent conservé), plus de « Focus » ni de « Précédent ».
    expect(ticker.textContent).toContain("Dernier résultat : Lyon 2 - 2 Angers");
    expect(ticker.textContent).not.toMatch(/Focus|Précédent|avant focus/);
    // Aucun match planifié : la phrase « À suivre » est omise.
    expect(ticker.textContent).not.toContain("À suivre");
  });
  it("J1 : passages du challenge lus dans les créneaux publics, statut du momentum, pas les matchs legacy", async () => {
    mockStructure = STRUCTURE_2026_JANVIER;
    mockCreneaux = [
      creneauChallenge(5, 77, "Momentum Team", "2026-01-17T14:05:00Z", "2026-01-17T14:45:00Z"),
    ];
    mockMatches = [
      {
        id: "m5v5-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
      {
        id: "m-challenge-legacy",
        date: "2026-01-17T14:10:00Z",
        teamA: "Legacy Team",
        teamB: "Challenge",
        status: "ongoing",
        scoreA: null,
        scoreB: null,
        competitionType: "challenge",
      },
    ];
    mockChallengeJ1Momentum = [
      {
        teamId: "77",
        teamName: "Momentum Team",
        teamLogoUrl: null,
        slotStart: "2026-01-17T14:05:00Z",
        slotEnd: "2026-01-17T14:45:00Z",
        status: "ongoing",
        startedAt: "2026-01-17T14:05:00Z",
        finishedAt: null,
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const bloc = await screen.findByTestId("home-bloc-challenge");
    const smallGlace = within(bloc).getByTestId("home-now-smallglace");
    expect(within(smallGlace).getByText("Momentum Team")).toBeInTheDocument();
    expect(within(smallGlace).queryByText("Legacy Team")).not.toBeInTheDocument();
    expect(screen.getByTestId("home-momentum-center-challenge-5")).toHaveTextContent("En cours");
    // CA3 : J1 2026 = blocs 5v5 et Challenge, pas de 3v3.
    expect(screen.getByTestId("home-bloc-5v5")).toBeInTheDocument();
    expect(screen.queryByTestId("home-bloc-3v3")).not.toBeInTheDocument();
    // R2 : momentum appelé (bloc challenge par activité), vitesse appelée (challenge + 3v3 dans la formule).
    expect(j1MomentumOptions.at(-1)).toEqual({ enabled: true });
    expect(vitesseJ3Options.at(-1)).toEqual({ enabled: true });
  });

  it("J1 small-glace focuses ongoing, then planned, then finished", async () => {
    mockStructure = STRUCTURE_2026_JANVIER;
    mockCreneaux = [
      creneauChallenge(11, 11, "Planned Team", "2026-01-17T14:20:00Z", "2026-01-17T15:00:00Z"),
      creneauChallenge(12, 12, "Ongoing Team", "2026-01-17T14:10:00Z", "2026-01-17T14:50:00Z"),
      creneauChallenge(13, 13, "Finished Team", "2026-01-17T13:10:00Z", "2026-01-17T13:50:00Z"),
    ];
    mockMatches = [
      {
        id: "m5v5-live",
        date: "2026-01-17T14:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
    ];
    mockChallengeJ1Momentum = [
      {
        teamId: "11",
        teamName: "Planned Team",
        teamLogoUrl: null,
        slotStart: "2026-01-17T14:20:00Z",
        slotEnd: "2026-01-17T15:00:00Z",
        status: "planned",
        startedAt: null,
        finishedAt: null,
      },
      {
        teamId: "12",
        teamName: "Ongoing Team",
        teamLogoUrl: null,
        slotStart: "2026-01-17T14:10:00Z",
        slotEnd: "2026-01-17T14:50:00Z",
        status: "ongoing",
        startedAt: "2026-01-17T14:10:00Z",
        finishedAt: null,
      },
      {
        teamId: "13",
        teamName: "Finished Team",
        teamLogoUrl: null,
        slotStart: "2026-01-17T13:10:00Z",
        slotEnd: "2026-01-17T13:50:00Z",
        status: "finished",
        startedAt: "2026-01-17T13:10:00Z",
        finishedAt: "2026-01-17T13:50:00Z",
      },
    ];

    await renderHome("2026-01-17T14:30:00Z");

    const smallGlace = await screen.findByTestId("home-now-smallglace");
    const focusMarker = within(smallGlace).getByTestId("home-momentum-focus");
    const focusedCard = focusMarker.closest('[data-testid^="home-momentum-card-"]') as HTMLElement;
    expect(focusedCard).toHaveAttribute("data-testid", "home-momentum-card-challenge-12");
  });

  it("J2/J3 small-glace stays on 3v3 and ignores J1 momentum dataset", async () => {
    mockStructure = STRUCTURE_2026_JANVIER;
    mockCreneaux = [
      creneauChallenge(5, 77, "Momentum Team", "2026-01-17T14:05:00Z", "2026-01-17T14:45:00Z"),
    ];
    mockMatches = [
      {
        id: "m5v5-live-j2",
        date: "2026-01-17T09:00:00Z",
        teamA: "A",
        teamB: "B",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
      },
      {
        id: "m-3v3",
        date: "2026-01-18T10:00:00Z",
        teamA: "3v3 Team",
        teamB: "Opponent",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "3v3",
      },
    ];
    mockChallengeJ1Momentum = [
      {
        teamId: "77",
        teamName: "Momentum Team",
        teamLogoUrl: null,
        slotStart: "2026-01-17T14:05:00Z",
        slotEnd: "2026-01-17T14:45:00Z",
        status: "ongoing",
        startedAt: "2026-01-17T14:05:00Z",
        finishedAt: null,
      },
    ];

    await renderHome("2026-01-18T10:30:00Z");

    const bloc = await screen.findByTestId("home-bloc-3v3");
    const smallGlace = within(bloc).getByTestId("home-now-smallglace");
    expect(within(smallGlace).getByText("3v3 Team")).toBeInTheDocument();
    expect(screen.queryByText("Momentum Team")).not.toBeInTheDocument();
    // CA3 : J2 2026 = 5v5 + 3v3, pas de bloc Challenge ; R2 : momentum non appelé.
    expect(screen.queryByTestId("home-bloc-challenge")).not.toBeInTheDocument();
    expect(j1MomentumOptions.at(-1)).toEqual({ enabled: false });
  });

  it("J3 small-glace consomme les phases backend avec leurs labels et statuts", async () => {
    mockStructure = STRUCTURE_2026_MARS;
    mockMatches = [
      {
        id: "j1",
        date: "2026-02-28T10:00:00+01:00",
        teamA: "A",
        teamB: "B",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J1",
      },
      {
        id: "j2",
        date: "2026-03-01T10:00:00+01:00",
        teamA: "C",
        teamB: "D",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J2",
      },
      {
        id: "j3",
        date: "2026-03-02T10:00:00+01:00",
        teamA: "E",
        teamB: "F",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J3",
      },
    ];
    mockChallengeVitesseJ3 = {
      slots: {},
      winnerId: null,
      phases: {
        QF: {
          label: "Quart de finale",
          scheduledAt: "2026-03-02T09:48:00+01:00",
          status: "finished",
          visible: true,
          homeVisible: true,
        },
        DF: {
          label: "Demi-finale",
          scheduledAt: "2026-03-02T11:56:00+01:00",
          status: "ongoing",
          visible: true,
          homeVisible: true,
        },
        F: {
          label: "Finale",
          scheduledAt: "2026-03-02T14:04:00+01:00",
          status: "planned",
          visible: true,
          homeVisible: true,
        },
      },
    };

    await renderHome("2026-03-02T11:10:00+01:00");

    const smallGlace = await screen.findByTestId("home-now-smallglace");
    expect(within(smallGlace).getByText("Quart de finale")).toBeInTheDocument();
    expect(within(smallGlace).getByText("Demi-finale")).toBeInTheDocument();
    expect(within(smallGlace).getByText("Finale")).toBeInTheDocument();
    expect(screen.getByTestId("home-momentum-center-challenge-vitesse-phase-qf")).toHaveTextContent("Termin");
    expect(screen.getByTestId("home-momentum-center-challenge-vitesse-phase-df")).toHaveTextContent("En cours");
    expect(screen.getByTestId("home-momentum-center-challenge-vitesse-phase-f")).toHaveTextContent(/1[34]:04/);

    const focusMarker = within(smallGlace).getByTestId("home-momentum-focus");
    const focusedCard = focusMarker.closest('[data-testid^="home-momentum-card-"]') as HTMLElement;
    expect(focusedCard).toHaveAttribute("data-testid", "home-momentum-card-challenge-vitesse-phase-df");

    screen.getByTestId("home-momentum-card-challenge-vitesse-phase-df").click();
    expect(mockNavigate).toHaveBeenCalledWith("/challenge");
  });

  it("J2 n'affiche pas les phases J3 sur Accueil meme si le payload backend les expose deja", async () => {
    mockStructure = STRUCTURE_2026_MARS;
    mockMatches = [
      {
        id: "j1",
        date: "2026-02-28T10:00:00+01:00",
        teamA: "A",
        teamB: "B",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J1",
      },
      {
        id: "j2",
        date: "2026-03-01T10:00:00+01:00",
        teamA: "C",
        teamB: "D",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J2",
      },
      {
        id: "m-3v3-j2",
        date: "2026-03-01T12:00:00+01:00",
        teamA: "3v3 Team",
        teamB: "Opponent",
        status: "finished",
        scoreA: 2,
        scoreB: 1,
        competitionType: "3v3",
        jour: "J2",
      },
      {
        id: "j3",
        date: "2026-03-02T10:00:00+01:00",
        teamA: "E",
        teamB: "F",
        status: "planned",
        scoreA: null,
        scoreB: null,
        competitionType: "5v5",
        jour: "J3",
      },
    ];
    mockChallengeVitesseJ3 = {
      slots: {
        QF1: [{ id: "q1", name: "Joueur 1", teamId: "rennes", teamName: "Rennes" }],
      },
      winnerId: null,
      phases: {
        QF: {
          label: "Quart de finale",
          scheduledAt: "2026-03-02T09:48:00+01:00",
          status: "planned",
          visible: true,
          homeVisible: false,
        },
        DF: {
          label: "Demi-finale",
          scheduledAt: "2026-03-02T11:56:00+01:00",
          status: "planned",
          visible: false,
          homeVisible: false,
        },
        F: {
          label: "Finale",
          scheduledAt: "2026-03-02T14:04:00+01:00",
          status: "planned",
          visible: false,
          homeVisible: false,
        },
      },
    };

    await renderHome("2026-03-01T12:15:00+01:00");

    // J2 : blocs 5v5 + 3v3 ; les phases vitesse (programmées en J3, homeVisible:false) ne sont pas affichées.
    expect(screen.queryByText("Quart de finale")).not.toBeInTheDocument();
  });

  it("J3 affiche le status backend sans reinterpreter localement scheduledAt", async () => {
    mockStructure = STRUCTURE_2026_MARS;
    mockMatches = [
      {
        id: "j1",
        date: "2026-02-28T10:00:00+01:00",
        teamA: "A",
        teamB: "B",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J1",
      },
      {
        id: "j2",
        date: "2026-03-01T10:00:00+01:00",
        teamA: "C",
        teamB: "D",
        status: "finished",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J2",
      },
      {
        id: "j3",
        date: "2026-03-02T10:00:00+01:00",
        teamA: "E",
        teamB: "F",
        status: "ongoing",
        scoreA: 1,
        scoreB: 0,
        competitionType: "5v5",
        jour: "J3",
      },
    ];
    mockChallengeVitesseJ3 = {
      slots: {},
      winnerId: null,
      phases: {
        QF: {
          label: "Quart de finale",
          scheduledAt: "2026-03-02T12:30:00+01:00",
          status: "ongoing",
          visible: true,
          homeVisible: true,
        },
        DF: {
          label: "Demi-finale",
          scheduledAt: "2026-03-02T13:30:00+01:00",
          status: "planned",
          visible: true,
          homeVisible: true,
        },
        F: {
          label: "Finale",
          scheduledAt: "2026-03-02T14:30:00+01:00",
          status: "planned",
          visible: true,
          homeVisible: true,
        },
      },
    };

    await renderHome("2026-03-02T11:10:00+01:00");

    expect(await screen.findByTestId("home-momentum-center-challenge-vitesse-phase-qf")).toHaveTextContent("En cours");
  });
});

// ---------------------------------------------------------------------------
// Spec ux-accueil-blocs-selon-formule — formule locale 2027 (2 jours, pas de 3v3,
// Challenge le samedi seulement, Repas les deux jours).
// ---------------------------------------------------------------------------
const STRUCTURE_LOCALE = structure({
  challenge: true,
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
  competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
  activites: [
    { id: 1, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] },
    { id: 2, label: "Repas", dureeParEquipeMin: 45, jours: ["J1", "J2"] },
  ],
});

function matchLocal(id: string, date: string, teamA: string, teamB: string, status: Match["status"] = "planned"): Match {
  const fini = status === "finished";
  return { id, date, teamA, teamB, status, scoreA: fini ? 3 : null, scoreB: fini ? 1 : null, competitionType: "5v5" };
}

const MATCHS_LOCAUX: Match[] = [
  matchLocal("s1", "2027-05-29T07:00:00Z", "Champigny", "La Roche"),
  matchLocal("s2", "2027-05-29T08:00:00Z", "Rennes", "Paris"),
  matchLocal("d1", "2027-05-30T06:00:00Z", "Champigny", "Rennes"),
  matchLocal("d2", "2027-05-30T09:00:00Z", "La Roche", "Paris"),
];

function creneauLocal(id: number, activiteId: number, label: string, jourCode: string, debut: string, fin: string, equipeNom: string): CreneauActivitePublic {
  return { id, activiteId, activiteLabel: label, jour: jourCode, debut, fin, equipeId: id, equipeNom };
}

const CRENEAUX_LOCAUX: CreneauActivitePublic[] = [
  creneauLocal(101, 1, "Challenge", "J1", "2027-05-29T07:30:00Z", "2027-05-29T08:10:00Z", "Champigny"),
  creneauLocal(102, 1, "Challenge", "J1", "2027-05-29T08:10:00Z", "2027-05-29T08:50:00Z", "La Roche"),
  creneauLocal(201, 2, "Repas", "J1", "2027-05-29T10:00:00Z", "2027-05-29T10:45:00Z", "Rennes"),
  creneauLocal(202, 2, "Repas", "J2", "2027-05-30T10:00:00Z", "2027-05-30T10:45:00Z", "Rennes"),
];

describe("Accueil — blocs construits depuis la formule sportive (formule locale)", () => {
  beforeEach(() => {
    mockStructure = STRUCTURE_LOCALE;
    mockCreneaux = CRENEAUX_LOCAUX;
    mockMatches = MATCHS_LOCAUX.map((m) => ({ ...m }));
  });

  it("CA1 — dimanche 30/05 10:00 : bloc 5v5 seul, ni 3v3 ni Challenge, hooks challenge non appelés", async () => {
    mockMatches = MATCHS_LOCAUX.map((m) =>
      m.id.startsWith("s") ? { ...m, status: "finished", scoreA: 3, scoreB: 1 } : m,
    );

    await renderHome("2027-05-30T08:00:00Z");

    expect(await screen.findByTestId("home-bloc-5v5")).toBeInTheDocument();
    expect(screen.queryByTestId("home-bloc-3v3")).not.toBeInTheDocument();
    expect(screen.queryByTestId("home-bloc-challenge")).not.toBeInTheDocument();
    expect(screen.queryByText("3v3")).not.toBeInTheDocument();
    expect(j1MomentumOptions.length).toBeGreaterThan(0);
    expect(j1MomentumOptions.every((o) => o?.enabled === false)).toBe(true);
    expect(vitesseJ3Options.every((o) => o?.enabled === false)).toBe(true);
  });

  it("CA2 — samedi 29/05 09:10 : blocs 5v5 et Challenge, le Challenge liste les passages du samedi", async () => {
    await renderHome("2027-05-29T07:10:00Z");

    expect(await screen.findByTestId("home-bloc-5v5")).toBeInTheDocument();
    const blocs = screen.getAllByTestId(/^home-bloc-/).map((el) => el.getAttribute("data-testid"));
    expect(blocs).toEqual(["home-bloc-5v5", "home-bloc-challenge"]);

    const challenge = screen.getByTestId("home-bloc-challenge");
    expect(within(challenge).getByText("Challenge")).toBeInTheDocument();
    expect(within(challenge).getByText("Champigny")).toBeInTheDocument();
    expect(within(challenge).getByText("La Roche")).toBeInTheDocument();
    // Statut horaire (pas de momentum) : 09:10 < 09:30 → passage à venir, heure affichée.
    expect(screen.getByTestId("home-momentum-center-challenge-101")).toHaveTextContent("09:30");
    expect(j1MomentumOptions.at(-1)).toEqual({ enabled: true });
    // Formule sans 3v3 : les finales vitesse ne sont jamais demandées.
    expect(vitesseJ3Options.at(-1)).toEqual({ enabled: false });
  });

  it("CA2 — samedi 09:50 : le passage en cours est mis en avant", async () => {
    await renderHome("2027-05-29T07:50:00Z");

    expect(await screen.findByTestId("home-momentum-center-challenge-101")).toHaveTextContent("En cours");
    const challenge = screen.getByTestId("home-bloc-challenge");
    const focus = within(challenge).getByTestId("home-momentum-focus");
    expect(focus.closest('[data-testid^="home-momentum-card-"]')).toHaveAttribute(
      "data-testid",
      "home-momentum-card-challenge-101",
    );
  });

  it("avant le tournoi (6 décembre) : jour 1 retenu, blocs 5v5 et Challenge", async () => {
    await renderHome("2026-12-06T10:00:00Z");

    expect(await screen.findByTestId("home-bloc-5v5")).toBeInTheDocument();
    expect(screen.getByTestId("home-bloc-challenge")).toBeInTheDocument();
  });

  it("après le tournoi : dernier jour retenu, pas de bloc Challenge", async () => {
    mockMatches = MATCHS_LOCAUX.map((m) => ({ ...m, status: "finished", scoreA: 2, scoreB: 1 }));

    await renderHome("2027-06-10T10:00:00Z");

    expect(await screen.findByTestId("home-bloc-5v5")).toHaveAttribute("data-etat", "apres");
    expect(screen.queryByTestId("home-bloc-challenge")).not.toBeInTheDocument();
  });

  it("R3 — bloc Challenge sans passage : message explicite au lieu d'un titre seul", async () => {
    mockCreneaux = [];

    await renderHome("2027-05-29T07:10:00Z");

    const challenge = await screen.findByTestId("home-bloc-challenge");
    expect(within(challenge).getByTestId("home-challenge-compact-vide")).toHaveTextContent(
      "Aucun passage programmé aujourd'hui",
    );
  });

  it("R3 — bloc 5v5 sans match : « Aucun match programmé aujourd'hui »", async () => {
    mockMatches = [];

    await renderHome("2027-05-29T07:10:00Z");

    const bloc5v5 = await screen.findByTestId("home-bloc-5v5");
    expect(within(bloc5v5).getByTestId("home-now-5v5-vide")).toHaveTextContent("Aucun match programmé aujourd'hui");
  });

  it("CA4 / R4 — bandeau : « Dernier résultat » et « À suivre » avec le jour, jamais « Focus »", async () => {
    mockMatches = MATCHS_LOCAUX.map((m) => (m.id === "s1" ? { ...m, status: "finished", scoreA: 3, scoreB: 1 } : m));

    await renderHome("2027-05-29T07:40:00Z");

    const ticker = await screen.findByTestId("home-focus-ticker");
    expect(ticker.textContent).toContain("Dernier résultat : Champigny 3 - 1 La Roche");
    expect(ticker.textContent).toContain("À suivre : Rennes – Paris, samedi 10:00");
    expect(ticker.textContent).not.toContain("En cours :");
    expect(screen.getByTestId("home-page").textContent).not.toMatch(/Focus|avant focus|Précédent/);
  });

  it("CA4 — avant le premier match : pas de « Dernier résultat », « À suivre » présent, aucun « Focus »", async () => {
    await renderHome("2027-05-29T06:00:00Z");

    const ticker = await screen.findByTestId("home-focus-ticker");
    expect(ticker.textContent).toContain("À suivre : Champigny – La Roche, samedi 09:00");
    expect(ticker.textContent).not.toContain("Dernier résultat");
    expect(screen.getByTestId("home-page").textContent).not.toMatch(/Focus|avant focus|Précédent/);
  });

  it("R4 — bandeau masqué quand aucun match n'est connu", async () => {
    mockMatches = [];

    await renderHome("2027-05-29T06:00:00Z");

    await screen.findByTestId("home-bloc-5v5");
    expect(screen.queryByTestId("home-focus-ticker")).not.toBeInTheDocument();
  });

  it("R5 — équipe suivie : prochain match (avec le jour) et prochaine activité en tête", async () => {
    mockSelectedTeam = {
      selectedTeam: { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
      setSelectedTeam: vi.fn(),
      toggleMuted: vi.fn(),
    };
    mockMatches = MATCHS_LOCAUX.map((m) =>
      m.id.startsWith("s") ? { ...m, status: "finished", scoreA: 3, scoreB: 1 } : m,
    );

    await renderHome("2027-05-29T09:00:00Z");

    const today = await screen.findByTestId("home-today");
    const titre = within(today).getByTestId("home-today-next-titre");
    const activite = within(today).getByTestId("home-today-activite");
    const dernier = within(today).getByTestId("home-today-last");
    expect(titre).toHaveTextContent("Prochain match · dimanche 08:00");
    expect(activite).toHaveTextContent(/Samedi · Repas/);
    expect(dernier).toHaveTextContent(/Paris/);
    // Ordre : prochain match, prochaine activité, puis dernier match.
    expect(titre.compareDocumentPosition(activite) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(activite.compareDocumentPosition(dernier) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(today).queryByTestId("home-today-alt")).not.toBeInTheDocument();
  });
});
