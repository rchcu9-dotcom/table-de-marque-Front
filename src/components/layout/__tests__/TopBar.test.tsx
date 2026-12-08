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
// Spec ux-pages-et-liens-selon-formule R4 : nom / année de l'édition (absents par défaut).
let mockEditionNom: { nom?: string; annee?: number } = {};
vi.mock("../../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({
    role: mockRole,
    etape: mockEtape,
    edition: mockEtape ? { affichagePlanningPublic: mockPublie, ...mockEditionNom } : null,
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
  mockEditionNom = {};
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

// Spec ux-nav-onglets-debordement-vers-plus (Arch D1, D5, D8) : « Plus » vit dans la barre d'onglets ;
// plus de hamburger « Ouvrir le menu » dans la TopBar. jsdom ne calcule pas la mise en page : sans mesure,
// tous les onglets principaux sont visibles et « Plus » ne porte que les entrées secondaires.
describe("TopBar — onglets et « Plus » (spec ux-nav-onglets-debordement-vers-plus)", () => {
  /** Libellés (aria-label) des boutons de la barre du haut. */
  function libellesBarre(): string[] {
    return within(screen.getByTestId("nav-haut"))
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? "");
  }

  /** Ouvre « Plus » et renvoie les libellés de ses entrées. */
  function libellesPlus(): string[] {
    fireEvent.click(screen.getByTestId("nav-plus"));
    return within(screen.getByTestId("menu-plus"))
      .getAllByRole("menuitem")
      .map((b) => (b.textContent ?? "").trim());
  }

  it("plus aucun bouton « Ouvrir le menu » (hamburger mobile et desktop supprimés)", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    expect(screen.queryByRole("button", { name: "Ouvrir le menu" })).not.toBeInTheDocument();
    expect(screen.getAllByTestId("nav-plus")).toHaveLength(1);
  });

  it("tournoi construit : la barre porte Accueil, Planning, Tournoi 5v5, Inscription, Admin, Table de marque, puis « Plus »", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    // docs/specs/tdm-navigation-acces-operateur.md §2.1 : Table de marque, dernier onglet principal.
    expect(libellesBarre()).toEqual([
      "Accueil",
      "Planning",
      "Tournoi 5v5",
      "Inscription",
      "Admin",
      "Table de marque",
      "Plus",
    ]);
  });

  it("CA4 : tout tient → « Plus » ne contient que Live, Challenge, Tournoi 3v3, sans séparateur", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    expect(libellesPlus()).toEqual(["Live", "Challenge", "Tournoi 3v3"]);
    expect(screen.queryByTestId("menu-plus-separateur")).not.toBeInTheDocument();
  });

  it("le bouton « Plus » annonce un menu et son état ouvert", () => {
    mockEtape = "CLOTUREE";
    renderTopBar();

    const plus = screen.getByTestId("nav-plus");
    expect(plus).toHaveAttribute("aria-haspopup", "menu");
    expect(plus).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(plus);
    expect(screen.getByTestId("nav-plus")).toHaveAttribute("aria-expanded", "true");
  });

  it("organisateur, inscriptions ouvertes : pas de Table de marque dans la barre", () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    expect(libellesBarre()).not.toContain("Table de marque");
  });

  it.each<[ProfilRole | null, EditionEtape]>([
    [null, "CLOTUREE"],
    ["ORGANISATEUR", "CLOTUREE"],
    ["ORGANISATEUR", "TOURNOI_DEMARRE"],
    ["TABLE_DE_MARQUE", "CLOTUREE"],
    ["RESPONSABLE_EQUIPE", "CREEE"],
  ])("aucun recoupement barre / « Plus » (rôle=%s, étape=%s)", (role, etape) => {
    mockRole = role;
    mockEtape = etape;
    renderTopBar();

    const barre = libellesBarre().filter((l) => l !== "Plus");
    if (!screen.queryByTestId("nav-plus")) return;
    for (const label of libellesPlus()) expect(barre).not.toContain(label);
  });

  it("« Inscription » n'apparaît qu'une seule fois, menu « Plus » ouvert", () => {
    mockEtape = "CLOTUREE";
    mockRole = "ORGANISATEUR";
    renderTopBar();

    fireEvent.click(screen.getByTestId("nav-plus"));

    expect(screen.getAllByRole("button", { name: "Inscription" })).toHaveLength(1);
  });

  it.each<[ProfilRole | null, EditionEtape]>([
    ["ORGANISATEUR", "INSCRIPTIONS_OUVERTES"],
    ["TABLE_DE_MARQUE", "INSCRIPTIONS_OUVERTES"],
    ["RESPONSABLE_EQUIPE", "INSCRIPTIONS_OUVERTES"],
    [null, "CREEE"],
  ])("phase d'inscription (rôle=%s, étape=%s) : rien à mettre dans « Plus », pas de bouton", (role, etape) => {
    mockRole = role;
    mockEtape = etape;
    renderTopBar();

    expect(screen.queryByTestId("nav-plus")).not.toBeInTheDocument();
    // La rangée de mesure (portail aria-hidden) mesure toujours un « Plus » : on ne regarde que la barre.
    expect(within(screen.getByTestId("nav-haut")).queryByText("Plus")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Plus/ })).not.toBeInTheDocument();
  });

  it("choisir une entrée de « Plus » navigue et ferme le menu", () => {
    mockEtape = "CLOTUREE";
    renderTopBar();

    fireEvent.click(screen.getByTestId("nav-plus"));
    fireEvent.click(screen.getByTestId("menu-plus-item-live"));

    expect(mockNavigate).toHaveBeenCalledWith("/live");
    expect(screen.queryByTestId("menu-plus")).not.toBeInTheDocument();
  });

  it("ferme le menu résiduel quand la liste devient vide", () => {
    mockEtape = "CLOTUREE";
    const { rerender } = renderTopBar();
    fireEvent.click(screen.getByTestId("nav-plus"));
    expect(screen.getByTestId("menu-plus")).toBeInTheDocument();

    mockEtape = "INSCRIPTIONS_OUVERTES";
    rerender(
      <MemoryRouter>
        <TopBar />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId("menu-plus")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-plus")).not.toBeInTheDocument();
  });

  it("R5 : la TopBar n'accepte plus de contenu injecté (aucun champ de recherche)", () => {
    mockEtape = "TOURNOI_DEMARRE";
    renderTopBar();

    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
});

describe("TopBar — titre (R7, Arch D8)", () => {
  it("sous 480 px : nom sans « Tournoi » ; au-delà : nom complet ; title = nom complet", () => {
    mockEditionNom = { nom: "Tournoi RCHC U11 2027", annee: 2027 };
    renderTopBar();

    const titre = screen.getByTestId("topbar-titre");
    expect(titre).toHaveAttribute("title", "Tournoi RCHC U11 2027");
    const court = screen.getByTestId("topbar-titre-court");
    expect(court).toHaveTextContent(/^RCHC U11 2027$/);
    expect(court.className).toContain("min-[480px]:hidden");
    const long = within(titre).getByText("Tournoi RCHC U11 2027");
    expect(long.className).toContain("max-[479px]:hidden");
  });

  it("R4 (spec ux-pages-et-liens-selon-formule) : édition non chargée → « Tournoi RCHC », jamais d'année en dur", () => {
    renderTopBar();

    const titre = screen.getByTestId("topbar-titre");
    expect(titre).toHaveAttribute("title", "Tournoi RCHC");
    expect(screen.getByTestId("topbar-titre-court")).toHaveTextContent(/^RCHC$/);
    expect(titre.textContent).not.toMatch(/2026/);
  });

  it("R4 : édition sans nom mais avec année → titre court « RCHC U11 {année} »", () => {
    mockEditionNom = { annee: 2027 };
    renderTopBar();

    expect(screen.getByTestId("topbar-titre")).toHaveAttribute("title", "Tournoi RCHC");
    expect(screen.getByTestId("topbar-titre-court")).toHaveTextContent(/^RCHC U11 2027$/);
  });

  it("à partir de md, le titre cède la place aux onglets (flex-none, largeur bornée)", () => {
    renderTopBar();

    const bloc = screen.getByTestId("topbar-titre").parentElement as HTMLElement;
    expect(bloc.className).toContain("md:flex-none");
    expect(bloc.className).toMatch(/md:max-w-/);
    expect(screen.getByTestId("nav-haut").className).toContain("flex-1");
    expect(screen.getByTestId("nav-haut").className).toContain("min-w-0");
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

// Spec ux-etats-vides-et-microcopie — R6 / CA3 (Arch D6). jsdom ne calcule pas la mise en page :
// on vérifie ici le contrat (classes Tailwind, accessibilité) ; la tenue sur une ligne à 390 px
// est vérifiée par l'E2E mock `ux-entete-mobile.spec.ts`.
describe("TopBar — sélecteur d'équipe en mobile (R6, CA3)", () => {
  it("le bouton garde son nom accessible « Suivre une équipe » et porte une icône décorative", () => {
    renderTopBar();

    const btn = screen.getByRole("button", { name: "Suivre une équipe" });
    expect(btn).toHaveAttribute("aria-label", "Suivre une équipe");
    const svg = btn.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("sous 480 px, le texte passe en sr-only et le bouton devient un rond de 40 px", () => {
    renderTopBar();

    const btn = screen.getByTestId("topbar-suivre-equipe");
    const texte = within(btn).getByText("Suivre une équipe");
    expect(texte.className).toContain("max-[479px]:sr-only");
    expect(btn.className).toContain("whitespace-nowrap");
    expect(btn.className).toContain("max-[479px]:h-10");
    expect(btn.className).toContain("max-[479px]:w-10");
  });

  // Spec ux-nav-onglets-debordement-vers-plus R4 : en mobile, « Plus » est le dernier onglet de la barre
  // du bas ; la TopBar n'en a plus (la barre d'onglets du haut, « Plus » compris, est masquée sous md).
  it("en mobile, pas de « Plus » dans la TopBar : la barre d'onglets du haut est masquée sous md", () => {
    renderTopBar();

    const barre = screen.getByTestId("nav-haut");
    expect(barre.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(barre.className).toContain("md:flex");
    expect(barre).toContainElement(screen.getByTestId("nav-plus"));
  });

  it("seul le titre se tronque : bloc titre min-w-0 flex-1, titre truncate", () => {
    renderTopBar();

    const titre = screen.getByTestId("topbar-titre");
    expect(titre.className).toContain("truncate");
    expect(titre.className).toContain("min-w-0");
    const bloc = titre.parentElement as HTMLElement;
    expect(bloc.className).toContain("min-w-0");
    expect(bloc.className).toContain("flex-1");
  });

  it("avec une équipe suivie, le bouton logo rond reste en place (pas de texte)", () => {
    mockSelectedTeam = { id: "rennes", name: "Rennes", logoUrl: "logo-rennes" };
    renderTopBar();

    expect(screen.queryByTestId("topbar-suivre-equipe")).not.toBeInTheDocument();
    expect(screen.getByTitle("Ne plus suivre : Rennes").className).toContain("h-10 w-10");
  });
});
