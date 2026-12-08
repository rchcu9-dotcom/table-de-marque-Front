import "@testing-library/jest-dom/vitest";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ProfilRole } from "../../api/types/inscription.types";
import type { StructureTournoi } from "../../api/tournoi";

/**
 * Spec ux-pages-et-liens-selon-formule — branchement des gardes dans le routeur :
 * R1 (`SiCompetition` sur /tournament/5v5, /tournament/3v3 et /challenge/*) et
 * R3 (`ReserveOrganisateur` sur les 4 pages prototypes /accueil-2*).
 */

let mockRole: ProfilRole | null = null;
let mockStructure: StructureTournoi | undefined;

vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({
    edition: null,
    etape: "TOURNOI_DEMARRE",
    etapeAccueil: "TOURNOI_DEMARRE",
    etapeAccueilEnAttente: false,
    planningPublie: true,
    planningPublieAccueil: true,
    profil: null,
    role: mockRole,
    aUneCandidature: false,
    hasDossierAccess: false,
    token: null,
    isLoading: false,
  }),
}));

vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));

vi.mock("../../components/layout/LayoutRoot", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div data-testid="layout-root">{children}</div>,
}));

const stub = (id: string) => ({ default: () => <div data-testid={id} /> });
vi.mock("../../pages/HomePage", () => stub("stub-home"));
vi.mock("../../pages/Accueil2Page", () => stub("stub-accueil-2"));
vi.mock("../../pages/Accueil2BroadcastPage", () => stub("stub-accueil-2-broadcast"));
vi.mock("../../pages/Accueil2PremiumPage", () => stub("stub-accueil-2-premium"));
vi.mock("../../pages/Accueil2KiosquePage", () => stub("stub-accueil-2-kiosque"));
vi.mock("../../pages/Tournament5v5Page", () => stub("stub-5v5"));
vi.mock("../../pages/ThreeVThreePage", () => stub("stub-3v3"));
vi.mock("../../pages/ChallengePage", () => stub("stub-challenge"));
vi.mock("../../pages/ChallengeFinaleCombiPage", () => stub("stub-challenge-finale-combine"));
vi.mock("../../pages/ChallengeFinaleAtelierGardienPage", () => stub("stub-challenge-finale-gardien"));
vi.mock("../../pages/ChallengeAtelierPage", () => stub("stub-challenge-atelier"));
vi.mock("../../pages/ChallengeEquipePage", () => stub("stub-challenge-equipe"));
vi.mock("../../pages/ChallengeDetailPage", () => stub("stub-challenge-detail"));

beforeAll(async () => {
  await import("../index");
}, 30_000);

async function renderAt(path: string) {
  const { default: AppRouter } = await import("../index");
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRouter />
    </MemoryRouter>,
  );
}

async function structureAvec(options: { challenge: boolean; avec3v3: boolean; avec5v5?: boolean }) {
  const { structure } = await import("../../utils/__tests__/tournoi5v5.fixture");
  const competitions: StructureTournoi["competitions"] = [];
  if (options.avec5v5 !== false) competitions.push({ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J1"] });
  if (options.avec3v3) competitions.push({ type: "3v3", dureeMatchMin: 30, dureeMatchFinaleMin: null, jours: ["J1"] });
  return structure({ challenge: options.challenge, competitions });
}

const ROUTES_CHALLENGE: Array<[string, string]> = [
  ["/challenge", "stub-challenge"],
  ["/challenge/finale-combine", "stub-challenge-finale-combine"],
  ["/challenge/finale-atelier-gardien", "stub-challenge-finale-gardien"],
  ["/challenge/atelier/vitesse", "stub-challenge-atelier"],
  ["/challenge/equipe/rennes", "stub-challenge-equipe"],
  ["/challenge/42", "stub-challenge-detail"],
];

describe("Routeur — garde SiCompetition (R1)", () => {
  beforeEach(() => {
    mockRole = null;
  });

  it.each(ROUTES_CHALLENGE)("CA2 : %s sans challenge → « Pas de challenge dans cette édition »", async (path, stubId) => {
    mockStructure = await structureAvec({ challenge: false, avec3v3: false });
    await renderAt(path);
    expect(screen.getByTestId("competition-absente")).toHaveTextContent("Pas de challenge dans cette édition");
    expect(screen.queryByTestId(stubId)).not.toBeInTheDocument();
  });

  it.each(ROUTES_CHALLENGE)("%s avec challenge → la page s'affiche", async (path, stubId) => {
    mockStructure = await structureAvec({ challenge: true, avec3v3: false });
    await renderAt(path);
    expect(screen.getByTestId(stubId)).toBeInTheDocument();
    expect(screen.queryByTestId("competition-absente")).not.toBeInTheDocument();
  });

  it("/tournament/3v3 sans 3v3 → « Pas de tournoi 3v3 dans cette édition »", async () => {
    mockStructure = await structureAvec({ challenge: true, avec3v3: false });
    await renderAt("/tournament/3v3");
    expect(screen.getByTestId("competition-absente")).toHaveTextContent("Pas de tournoi 3v3 dans cette édition");
    expect(screen.queryByTestId("stub-3v3")).not.toBeInTheDocument();
  });

  it("/tournament/3v3 avec 3v3 → la page s'affiche", async () => {
    mockStructure = await structureAvec({ challenge: true, avec3v3: true });
    await renderAt("/tournament/3v3");
    expect(screen.getByTestId("stub-3v3")).toBeInTheDocument();
  });

  it("/tournament/5v5 sans 5v5 → « Pas de tournoi 5v5 dans cette édition »", async () => {
    mockStructure = await structureAvec({ challenge: false, avec3v3: true, avec5v5: false });
    await renderAt("/tournament/5v5");
    expect(screen.getByTestId("competition-absente")).toHaveTextContent("Pas de tournoi 5v5 dans cette édition");
  });

  it("structure non chargée → les pages s'affichent (pas d'écran blanc)", async () => {
    mockStructure = undefined;
    await renderAt("/challenge");
    expect(screen.getByTestId("stub-challenge")).toBeInTheDocument();
  });
});

const PROTOTYPES: Array<[string, string]> = [
  ["/accueil-2", "stub-accueil-2"],
  ["/accueil-2-broadcast", "stub-accueil-2-broadcast"],
  ["/accueil-2-premium", "stub-accueil-2-premium"],
  ["/accueil-2-kiosque", "stub-accueil-2-kiosque"],
];

describe("Routeur — pages prototypes réservées à l'organisateur (R3, CA4)", () => {
  beforeEach(async () => {
    mockStructure = await structureAvec({ challenge: true, avec3v3: false });
  });

  it.each(PROTOTYPES)("visiteur non connecté sur %s → accueil", async (path, stubId) => {
    mockRole = null;
    await renderAt(path);
    expect(screen.getByTestId("stub-home")).toBeInTheDocument();
    expect(screen.queryByTestId(stubId)).not.toBeInTheDocument();
  });

  it.each(PROTOTYPES)("responsable d'équipe sur %s → accueil", async (path, stubId) => {
    mockRole = "RESPONSABLE_EQUIPE";
    await renderAt(path);
    expect(screen.getByTestId("stub-home")).toBeInTheDocument();
    expect(screen.queryByTestId(stubId)).not.toBeInTheDocument();
  });

  it.each(PROTOTYPES)("organisateur sur %s → la page s'affiche", async (path, stubId) => {
    mockRole = "ORGANISATEUR";
    await renderAt(path);
    expect(screen.getByTestId(stubId)).toBeInTheDocument();
  });
});
