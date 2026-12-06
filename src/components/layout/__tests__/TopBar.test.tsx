import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import TopBar from "../TopBar";
import type { EditionEtape, ProfilRole } from "../../../api/types/inscription.types";
import type { Team } from "../../../api/team";
import {
  EQUIPES_14_LIGNES,
  EQUIPES_2026_LIGNES,
  EQUIPES_2027_LIGNES,
  EQUIPES_2027_ORDRE_ATTENDU,
} from "../../../utils/__tests__/fixtures/equipes2027.fixture";

type SelectedTeam = { id: string; name: string; logoUrl?: string; muted?: boolean };

let mockSelectedTeam: SelectedTeam | null = null;
const mockSetSelectedTeam = vi.fn();
const mockToggleMuted = vi.fn();
const mockNavigate = vi.fn();

const DEFAULT_TEAMS: Team[] = [
  { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" },
  { id: "paris", name: "Paris", logoUrl: "logo-paris" },
];
let mockTeams: Team[] = DEFAULT_TEAMS;
// Spec accueil-equipes-selon-formule : le sélecteur lit l'édition via useEditionCourante
// (borne nbPlacesMax). undefined = édition non chargée, pas de borne.
let mockEditionFormule: { nbPlacesMax: number } | undefined = undefined;

// Double de la structure publique 2026 (lot 2 de la spec planning) : sans lui, le hook exige un QueryClientProvider.
vi.mock("../../../hooks/useStructureTournoi", async () => {
  const { useStructureTournoi2026 } = await import("../../../utils/__tests__/structure2026.fixture");
  return { useStructureTournoi: useStructureTournoi2026 };
});

vi.mock("../../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({
    selectedTeam: mockSelectedTeam,
    setSelectedTeam: mockSetSelectedTeam,
    toggleMuted: mockToggleMuted,
  }),
}));

// TopBar appelle désormais useInscriptionSession() (ajouté lors de la feature
// rôle TABLE_DE_MARQUE + menus dynamiques). On le mocke ici car les tests
// TopBar ne couvrent que le sélecteur d'équipe, pas les menus d'inscription.
// mockEtape par défaut = 'CLOTUREE' (tournoi construit) pour préserver le
// comportement des tests existants du sélecteur, qui ne portent pas sur le
// masquage par étape (voir describe dédié plus bas).
// Spec cloture-2 : le sélecteur et les onglets publics suivent la publication
// du planning (mockPublie, vrai par défaut pour les tests du sélecteur).
let mockEtape: EditionEtape | null = "CLOTUREE";
let mockRole: ProfilRole | null = null;
let mockPublie = true;
vi.mock("../../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({
    role: mockRole,
    etape: mockEtape,
    edition: mockEtape ? { affichagePlanningPublic: mockPublie } : null,
    planningPublie:
      mockEtape === "TOURNOI_DEMARRE" || (mockEtape === "CLOTUREE" && mockPublie),
    hasDossierAccess: false,
    isLoading: false,
  }),
}));

// TopBar rend désormais <AuthButton /> (feature "Connexion transverse"), qui
// appelle useAuth() directement — mocké ici pour ne pas exiger AuthProvider
// dans un test qui ne couvre que le sélecteur d'équipe.
let mockAuthUser: { uid: string; email?: string; displayName?: string } | null = null;
vi.mock("../../../auth/AuthContext", () => ({
  useAuth: () => ({ user: mockAuthUser }),
}));

vi.mock("../../../hooks/useTeams", () => ({
  useTeams: () => ({ data: mockTeams, isLoading: false, isError: false }),
}));

vi.mock("../../../hooks/useEditionCourante", () => ({
  useEditionCourante: () => ({ data: mockEditionFormule }),
}));

vi.mock("react-router-dom", async (orig) => {
  const mod = await orig();
  return {
    ...(mod as any),
    useNavigate: () => mockNavigate,
  };
});

function renderTopBar() {
  return render(
    <MemoryRouter>
      <TopBar />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockSelectedTeam = null;
  mockAuthUser = null;
  mockEtape = "CLOTUREE";
  mockRole = null;
  mockPublie = true;
  mockTeams = DEFAULT_TEAMS;
  mockEditionFormule = undefined;
  mockSetSelectedTeam.mockClear();
  mockToggleMuted.mockClear();
  mockNavigate.mockClear();
});

describe("TopBar — sélecteur d'équipe", () => {
  it("affiche le bouton texte « Suivre une équipe » sans logo quand aucune équipe n'est sélectionnée", () => {
    renderTopBar();

    const btn = screen.getByRole("button", { name: "Suivre une équipe" });
    expect(btn).toBeInTheDocument();
    expect(btn.tagName).toBe("BUTTON");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(btn).toHaveAttribute("title", "Suivre une équipe");
  });

  it("ouvre le sélecteur d'équipe au clic sur « Suivre une équipe »", () => {
    renderTopBar();

    fireEvent.click(screen.getByRole("button", { name: "Suivre une équipe" }));

    expect(screen.getByText("Quelle équipe suivre ?")).toBeInTheDocument();
  });

  it("affiche le logo de l'équipe et masque la mention « Suivre une équipe » quand une équipe est sélectionnée", () => {
    mockSelectedTeam = { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" };
    renderTopBar();

    expect(screen.queryByText("Suivre une équipe")).not.toBeInTheDocument();
    const img = screen.getByRole("img", { name: "Rennes" });
    expect(img).toHaveAttribute("src", "logo-rennes");
    expect(screen.getByTitle("Ne plus suivre : Rennes")).toBeInTheDocument();
  });

  it("affiche les initiales quand l'équipe sélectionnée n'a pas de logo", () => {
    mockSelectedTeam = { id: "paris", name: "Paris" };
    renderTopBar();

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("PA")).toBeInTheDocument();
  });

  it("annule la sélection (et le filtre) au clic sur le logo de l'équipe sélectionnée", () => {
    mockSelectedTeam = { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" };
    renderTopBar();

    fireEvent.click(screen.getByTitle("Ne plus suivre : Rennes"));

    expect(mockSetSelectedTeam).toHaveBeenCalledWith(null);
  });

  it("conserve le toggle muted au double-clic sur le logo de l'équipe sélectionnée", () => {
    mockSelectedTeam = { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" };
    renderTopBar();

    fireEvent.doubleClick(screen.getByTitle("Ne plus suivre : Rennes"));

    expect(mockToggleMuted).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedTeam).not.toHaveBeenCalled();
  });

  it("applique le filtre grayscale sur le logo quand l'équipe est en mode muted", () => {
    mockSelectedTeam = { id: "rennes", name: "Rennes", logoUrl: "logo-rennes", muted: true };
    renderTopBar();

    const img = screen.getByRole("img", { name: "Rennes" });
    expect(img.className).toContain("grayscale");
  });
});

describe("TopBar — masquage du bouton Suivre une équipe avant clôture", () => {
  it("masque le bouton quand la session n'est pas résolue (etape = null)", () => {
    mockEtape = null;
    renderTopBar();

    expect(screen.queryByRole("button", { name: "Suivre une équipe" })).not.toBeInTheDocument();
  });

  it("masque le bouton quand etape = CREEE", () => {
    mockEtape = "CREEE";
    renderTopBar();

    expect(screen.queryByRole("button", { name: "Suivre une équipe" })).not.toBeInTheDocument();
  });

  it("masque le bouton quand etape = INSCRIPTIONS_OUVERTES, y compris pour l'ORGANISATEUR", () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    expect(screen.queryByRole("button", { name: "Suivre une équipe" })).not.toBeInTheDocument();
  });

  it("affiche le bouton quand etape = CLOTUREE et planning publié", () => {
    mockEtape = "CLOTUREE";
    renderTopBar();

    expect(screen.getByRole("button", { name: "Suivre une équipe" })).toBeInTheDocument();
  });

  // Spec cloture-2, CA1 : avant publication, le visiteur ne voit pas le tournoi.
  it.each([null, "ORGANISATEUR"] as const)(
    "masque le bouton et les onglets du tournoi quand etape = CLOTUREE non publiée (rôle %s)",
    (role) => {
      mockEtape = "CLOTUREE";
      mockPublie = false;
      mockRole = role;
      renderTopBar();

      expect(screen.queryByRole("button", { name: "Suivre une équipe" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Planning" })).not.toBeInTheDocument();
      expect(screen.queryByText("Planning")).not.toBeInTheDocument();
    },
  );

  it("affiche le bouton en TOURNOI_DEMARRE même si le drapeau est faux", () => {
    mockEtape = "TOURNOI_DEMARRE";
    mockPublie = false;
    renderTopBar();

    expect(screen.getByRole("button", { name: "Suivre une équipe" })).toBeInTheDocument();
  });

  it("affiche le bouton quand etape = TOURNOI_DEMARRE", () => {
    mockEtape = "TOURNOI_DEMARRE";
    renderTopBar();

    expect(screen.getByRole("button", { name: "Suivre une équipe" })).toBeInTheDocument();
  });

  it("ne laisse pas le dropdown ouvert résiduel s'afficher quand etape bascule vers un état masqué", () => {
    mockEtape = "CLOTUREE";
    const { rerender } = renderTopBar();

    fireEvent.click(screen.getByRole("button", { name: "Suivre une équipe" }));
    expect(screen.getByText("Quelle équipe suivre ?")).toBeInTheDocument();

    mockEtape = "INSCRIPTIONS_OUVERTES";
    rerender(
      <MemoryRouter>
        <TopBar />
      </MemoryRouter>,
    );

    expect(screen.queryByText("Quelle équipe suivre ?")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suivre une équipe" })).not.toBeInTheDocument();
  });
});

describe("TopBar — composition barre visible / hamburger", () => {
  const HAMBURGER_LABEL = "Ouvrir le menu";

  /** Libellés (aria-label) des boutons de la barre visible (Tabs variant top). */
  function visibleBarLabels(): string[] {
    const bar = screen.getAllByRole("navigation")[0];
    return within(bar)
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? "");
  }

  /** Ouvre le hamburger et renvoie les libellés de ses items (dernier <nav>). */
  function hamburgerLabels(): string[] {
    fireEvent.click(screen.getAllByRole("button", { name: HAMBURGER_LABEL })[0]);
    const navs = screen.getAllByRole("navigation");
    const menu = navs[navs.length - 1];
    return within(menu)
      .getAllByRole("button")
      .map((b) => b.textContent ?? "");
  }

  it("tournoi construit : le hamburger contient exactement Live, Challenge, Tournoi 3v3", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    const menu = hamburgerLabels();
    expect(menu.map((l) => l.trim())).toEqual([
      expect.stringContaining("Live"),
      expect.stringContaining("Challenge"),
      expect.stringContaining("Tournoi 3v3"),
    ]);
  });

  it("tournoi construit : la barre visible porte Accueil, Planning, Tournoi 5v5, Inscription, Admin, Table de marque", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    // docs/specs/tdm-navigation-acces-operateur.md §2.1 : Table de marque, en dernier.
    expect(visibleBarLabels()).toEqual([
      "Accueil",
      "Planning",
      "Tournoi 5v5",
      "Inscription",
      "Admin",
      "Table de marque",
    ]);
  });

  it("organisateur, inscriptions ouvertes : pas de Table de marque dans la barre", () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    expect(visibleBarLabels()).not.toContain("Table de marque");
  });

  it.each<[ProfilRole | null, EditionEtape]>([
    [null, "CLOTUREE"],
    ["ORGANISATEUR", "CLOTUREE"],
    ["ORGANISATEUR", "TOURNOI_DEMARRE"],
    ["TABLE_DE_MARQUE", "CLOTUREE"],
    ["RESPONSABLE_EQUIPE", "CREEE"],
  ])("aucun recoupement barre visible / hamburger (rôle=%s, étape=%s)", (role, etape) => {
    mockRole = role;
    mockEtape = etape;
    renderTopBar();

    const bar = visibleBarLabels();
    if (screen.queryAllByRole("button", { name: HAMBURGER_LABEL }).length === 0) return;
    const menu = hamburgerLabels();
    for (const label of menu) {
      expect(bar.some((b) => label.includes(b))).toBe(false);
    }
  });

  it("« Inscription » n'apparaît qu'une seule fois, dans la barre visible, une fois le menu ouvert", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    fireEvent.click(screen.getAllByRole("button", { name: HAMBURGER_LABEL })[0]);

    expect(screen.getAllByText("Inscription")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Inscription" })).toHaveLength(1);
  });

  it.each<[ProfilRole | null, EditionEtape]>([
    ["ORGANISATEUR", "INSCRIPTIONS_OUVERTES"],
    ["TABLE_DE_MARQUE", "INSCRIPTIONS_OUVERTES"],
    ["RESPONSABLE_EQUIPE", "INSCRIPTIONS_OUVERTES"],
    [null, "CREEE"],
  ])("phase d'inscription (rôle=%s, étape=%s) : liste vide, aucun bouton hamburger", (role, etape) => {
    mockRole = role;
    mockEtape = etape;
    renderTopBar();

    expect(screen.queryByRole("button", { name: HAMBURGER_LABEL })).not.toBeInTheDocument();
    expect(screen.queryByText("Plus")).not.toBeInTheDocument();
  });

  it("les deux boutons hamburger (mobile et desktop) portent le libellé « Plus »", () => {
    mockEtape = "CLOTUREE";
    renderTopBar();

    const buttons = screen.getAllByRole("button", { name: HAMBURGER_LABEL });
    expect(buttons).toHaveLength(2);
    buttons.forEach((b) => expect(b).toHaveTextContent("Plus"));
  });

  it("ferme le menu résiduel quand la liste devient vide", () => {
    mockEtape = "CLOTUREE";
    const { rerender } = renderTopBar();
    fireEvent.click(screen.getAllByRole("button", { name: HAMBURGER_LABEL })[0]);
    expect(screen.getAllByRole("navigation")).toHaveLength(2);

    mockEtape = "INSCRIPTIONS_OUVERTES";
    rerender(
      <MemoryRouter>
        <TopBar />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole("navigation")).toHaveLength(1);
  });
});

describe("TopBar — bouton de connexion (AuthButton)", () => {
  it("affiche le bouton « Se connecter » quand aucun utilisateur n'est authentifié", () => {
    renderTopBar();

    expect(screen.getByRole("button", { name: "Se connecter" })).toBeInTheDocument();
  });

  it("affiche le bouton « Accéder à mon profil » quand un utilisateur est authentifié", () => {
    mockAuthUser = { uid: "u1", displayName: "Wayne Gretzky" };
    renderTopBar();

    expect(
      screen.getByRole("button", { name: "Accéder à mon profil" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Se connecter" })).not.toBeInTheDocument();
  });
});

describe("TopBar — sélecteur borné par la formule du tournoi (accueil-equipes-selon-formule)", () => {
  function ouvrirSelecteur() {
    fireEvent.click(screen.getByRole("button", { name: "Suivre une équipe" }));
    const titre = screen.getByText("Quelle équipe suivre ?");
    const grille = titre.nextElementSibling as HTMLElement;
    // Le premier bouton (« ? ») annule la sélection : ce n'est pas une équipe.
    return within(grille)
      .getAllByRole("button")
      .filter((b) => b.getAttribute("title") !== "Aucune sélection");
  }

  it("CA2 — 20 lignes /equipes et nbPlacesMax = 12 : 12 entrées distinctes, poule A puis B", () => {
    mockTeams = EQUIPES_2027_LIGNES;
    mockEditionFormule = { nbPlacesMax: 12 };
    renderTopBar();

    const entrees = ouvrirSelecteur();
    const noms = entrees.map((b) => b.getAttribute("title"));
    expect(noms).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    expect(new Set(noms).size).toBe(12);
  });

  it("CA3 — édition 2026 (16 équipes, nbPlacesMax = 16) : 16 entrées", () => {
    mockTeams = EQUIPES_2026_LIGNES;
    mockEditionFormule = { nbPlacesMax: 16 };
    renderTopBar();

    expect(ouvrirSelecteur()).toHaveLength(16);
  });

  it("CA4 — édition non chargée : toutes les équipes dédoublonnées, plus de borne à 16", () => {
    mockTeams = [
      ...EQUIPES_14_LIGNES,
      ...["X1", "X2", "X3"].map((n) => ({ id: n, name: n })),
    ];
    mockEditionFormule = undefined;
    renderTopBar();

    expect(ouvrirSelecteur()).toHaveLength(17);
  });

  it("CA5 — 14 équipes distinctes et nbPlacesMax = 12 : 12 entrées", () => {
    mockTeams = EQUIPES_14_LIGNES;
    mockEditionFormule = { nbPlacesMax: 12 };
    renderTopBar();

    expect(ouvrirSelecteur()).toHaveLength(12);
  });

  it("sélectionner une équipe en double garde la ligne de la poule J1", () => {
    mockTeams = EQUIPES_2027_LIGNES;
    mockEditionFormule = { nbPlacesMax: 12 };
    renderTopBar();

    const champigny = ouvrirSelecteur().find((b) => b.getAttribute("title") === "Champigny")!;
    fireEvent.click(champigny);

    expect(mockSetSelectedTeam).toHaveBeenCalledWith({
      id: "Champigny",
      name: "Champigny",
      logoUrl: "http://localhost:5173/assets/logos/champigny.png",
      muted: false,
    });
  });
});
