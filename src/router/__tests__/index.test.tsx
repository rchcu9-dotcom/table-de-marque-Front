import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { EditionEtape } from "../../api/types/inscription.types";

let mockEtape: EditionEtape | null = null;
let mockEnAttente = false;
let mockACandidature = false;
let mockPublieAccueil = false;

vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({
    edition: null,
    etape: mockEtape,
    etapeAccueil: mockEtape,
    etapeAccueilEnAttente: mockEnAttente,
    planningPublie: mockPublieAccueil,
    planningPublieAccueil: mockPublieAccueil,
    profil: null,
    role: null,
    aUneCandidature: mockACandidature,
    hasDossierAccess: false,
    token: null,
    isLoading: false,
  }),
}));

vi.mock("../../components/layout/LayoutRoot", () => ({
  // Spec ux-nav-onglets-debordement-vers-plus R5 : LayoutRoot n'accepte plus de `topBarContent`.
  default: ({ children }: { children: React.ReactNode }) => <div data-testid="layout-root">{children}</div>,
}));

vi.mock("../../pages/MatchListPage", () => ({
  default: (props: Record<string, unknown>) => (
    <div data-testid="stub-match-list-page" data-props={Object.keys(props).sort().join(",")} />
  ),
}));

vi.mock("../../pages/HomePage", () => ({
  default: () => <div data-testid="stub-home-page" />,
}));

vi.mock("../../pages/PresentationTournoiPage", () => ({
  default: () => <div data-testid="stub-presentation-page" />,
}));

vi.mock("../../pages/TournoiInfosPage", () => ({
  default: () => <div data-testid="stub-tournoi-infos-page" />,
}));

vi.mock("../../pages/InscriptionPage", () => ({
  default: () => <div data-testid="stub-inscription-page" />,
}));

// Le premier import du routeur charge toutes les pages : sous la charge de la suite complète, il
// dépassait le délai de 5 s du premier test. On le paie une fois ici, avec un délai adapté.
beforeAll(async () => {
  await import("../index");
}, 30_000);

async function renderRouterAt(path: string) {
  const { default: AppRouter } = await import("../index");
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRouter />
    </MemoryRouter>,
  );
}

describe("AppRouter — route '/' conditionnelle par phase d'édition", () => {
  beforeEach(() => {
    mockEnAttente = false;
    mockACandidature = false;
    mockPublieAccueil = false;
    sessionStorage.clear();
  });

  it("affiche PresentationTournoiPage quand l'étape est INSCRIPTIONS_OUVERTES", async () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-presentation-page")).toBeInTheDocument();
    expect(screen.queryByTestId("stub-home-page")).not.toBeInTheDocument();
  });

  // Spec cloture-2, C13 : en CLOTUREE, l'accueil bascule à la publication du planning.
  it("affiche PresentationTournoiPage en CLOTUREE tant que le planning n'est pas publié", async () => {
    mockEtape = "CLOTUREE";
    mockPublieAccueil = false;

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-presentation-page")).toBeInTheDocument();
    expect(screen.queryByTestId("stub-home-page")).not.toBeInTheDocument();
  });

  it("affiche HomePage en CLOTUREE une fois le planning publié", async () => {
    mockEtape = "CLOTUREE";
    mockPublieAccueil = true;

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-home-page")).toBeInTheDocument();
    expect(screen.queryByTestId("stub-presentation-page")).not.toBeInTheDocument();
  });

  it("affiche HomePage quand l'étape est TOURNOI_DEMARRE", async () => {
    mockEtape = "TOURNOI_DEMARRE";

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-home-page")).toBeInTheDocument();
  });

  it.each<EditionEtape>(["CREEE", "CREATION_NOUVEAU_TOURNOI"])(
    "affiche HomePage pendant la préparation de la saison suivante (%s)",
    async (etape) => {
      mockEtape = etape;

      await renderRouterAt("/");

      expect(screen.getByTestId("stub-home-page")).toBeInTheDocument();
    },
  );

  it("n'affiche aucun des deux accueils tant que l'étape est en attente", async () => {
    mockEtape = null;
    mockEnAttente = true;

    await renderRouterAt("/");

    expect(screen.getByTestId("accueil-chargement")).toBeInTheDocument();
    expect(screen.queryByTestId("stub-home-page")).not.toBeInTheDocument();
    expect(screen.queryByTestId("stub-presentation-page")).not.toBeInTheDocument();
  });

  it("affiche HomePage quand il n'y a aucune édition courante ou que le chargement a échoué", async () => {
    mockEtape = null;
    mockEnAttente = false;

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-home-page")).toBeInTheDocument();
  });
});

describe("AppRouter — référent avec candidature : arrivée sur son statut", () => {
  beforeEach(() => {
    mockEnAttente = false;
    mockACandidature = true;
    sessionStorage.clear();
  });

  it.each<EditionEtape | null>(["INSCRIPTIONS_OUVERTES", "CLOTUREE", "CREATION_NOUVEAU_TOURNOI", null])(
    "redirige l'accueil vers /inscription (%s)",
    async (etape) => {
      mockEtape = etape;

      await renderRouterAt("/");

      expect(await screen.findByTestId("stub-inscription-page")).toBeInTheDocument();
      expect(screen.queryByTestId("stub-presentation-page")).not.toBeInTheDocument();
      expect(screen.queryByTestId("stub-home-page")).not.toBeInTheDocument();
    },
  );

  it("ne redirige qu'une fois par session : il peut ensuite revenir sur l'accueil", async () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";

    const premier = await renderRouterAt("/");
    expect(await screen.findByTestId("stub-inscription-page")).toBeInTheDocument();
    premier.unmount();

    await renderRouterAt("/");
    expect(screen.getByTestId("stub-presentation-page")).toBeInTheDocument();
  });

  it("laisse l'accueil (matchs en direct) une fois le tournoi démarré", async () => {
    mockEtape = "TOURNOI_DEMARRE";

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-home-page")).toBeInTheDocument();
    expect(screen.queryByTestId("stub-inscription-page")).not.toBeInTheDocument();
  });

  it("ne redirige pas sans candidature", async () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";
    mockACandidature = false;

    await renderRouterAt("/");

    expect(screen.getByTestId("stub-presentation-page")).toBeInTheDocument();
  });
});

describe("AppRouter — route publique /tournoi/infos (CA7)", () => {
  const ETAPES: Array<EditionEtape | null> = [
    "CREEE",
    "CREATION_NOUVEAU_TOURNOI",
    "INSCRIPTIONS_OUVERTES",
    "CLOTUREE",
    "TOURNOI_DEMARRE",
    null,
  ];

  it.each(ETAPES)("affiche la page récapitulative dans LayoutRoot quelle que soit l'étape (%s)", async (etape) => {
    mockEtape = etape;

    await renderRouterAt("/tournoi/infos");

    expect(screen.getByTestId("layout-root")).toContainElement(screen.getByTestId("stub-tournoi-infos-page"));
    expect(screen.queryByTestId("stub-home-page")).not.toBeInTheDocument();
    expect(screen.queryByTestId("stub-presentation-page")).not.toBeInTheDocument();
  });

  it("conserve les paramètres de requête (?lang=en)", async () => {
    mockEtape = "TOURNOI_DEMARRE";

    await renderRouterAt("/tournoi/infos?lang=en");

    expect(screen.getByTestId("stub-tournoi-infos-page")).toBeInTheDocument();
  });
});

// Spec ux-liste-matchs-mobile R2 / Arch D3 : la recherche de /matches vit dans la page, plus dans la TopBar.
describe("AppRouter — /matches sans recherche dans la TopBar", () => {
  it.each(["/matches", "/matches?jour=J2&q=rennes"])("%s : pas de topBarContent, page sans prop de recherche", async (url) => {
    mockEtape = "TOURNOI_DEMARRE";

    await renderRouterAt(url);

    const page = screen.getByTestId("stub-match-list-page");
    expect(screen.getByTestId("layout-root")).toContainElement(page);
    expect(screen.queryByTestId("topbar-content")).not.toBeInTheDocument();
    expect(page.getAttribute("data-props")).toBe("");
  });
});
