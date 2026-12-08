import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Tabs from "../Tabs";
import type { EditionEtape, ProfilRole } from "../../../api/types/inscription.types";

// docs/specs/tdm-navigation-acces-operateur.md — onglet « Table de marque » de l'organisateur ;
// docs/specs/ux-nav-onglets-debordement-vers-plus.md — priority+ : onglets selon la place, le reste sous « Plus »,
// jamais de défilement horizontal.

let mockRole: ProfilRole | null = "ORGANISATEUR";
let mockEtape: EditionEtape | null = "TOURNOI_DEMARRE";
// Double de la structure publique 2026 (5v5, 3v3, challenge) : sans lui, le hook exige un QueryClientProvider.
vi.mock("../../../hooks/useStructureTournoi", async () => {
  const { useStructureTournoi2026 } = await import("../../../utils/__tests__/structure2026.fixture");
  return { useStructureTournoi: useStructureTournoi2026 };
});

vi.mock("../../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({ role: mockRole, etape: mockEtape, hasDossierAccess: false, isLoading: false }),
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (orig) => {
  const mod = await orig<typeof import("react-router-dom")>();
  return { ...mod, useNavigate: () => mockNavigate };
});

const LARGEUR_INITIALE = window.innerWidth;
const largeurFenetre = (w: number) =>
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });

function rendre(variant: "top" | "bottom", chemin = "/") {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Tabs variant={variant} />
    </MemoryRouter>,
  );
  return screen.getByTestId(variant === "top" ? "nav-haut" : "nav-bas");
}

const libelles = (nav: HTMLElement) => within(nav).getAllByRole("button").map((b) => b.getAttribute("aria-label"));
/** Entrées de « Plus » : `menuitem` dans le menu du haut, boutons simples dans la feuille du bas. */
const entreesPlus = (panneau: HTMLElement) =>
  Array.from(panneau.querySelectorAll<HTMLElement>("[data-testid^='menu-plus-item-']")).map((b) =>
    (b.textContent ?? "").trim(),
  );

beforeEach(() => {
  mockNavigate.mockReset();
  mockRole = "ORGANISATEUR";
  mockEtape = "TOURNOI_DEMARRE";
  largeurFenetre(1024);
});

afterEach(() => {
  largeurFenetre(LARGEUR_INITIALE);
});

describe("Tabs — accès à la table de marque", () => {
  it("organisateur, tournoi démarré (haut) : Inscription, Admin, Table de marque en derniers onglets, puis « Plus »", () => {
    const nav = rendre("top");
    expect(libelles(nav).slice(-4)).toEqual(["Inscription", "Admin", "Table de marque", "Plus"]);
  });

  it("organisateur, tournoi démarré (bas, 1024 px jsdom) : borne de 5 onglets, Table de marque passe dans « Plus »", () => {
    const nav = rendre("bottom");
    expect(libelles(nav)).toEqual(["Accueil", "Planning", "Tournoi 5v5", "Inscription", "Admin", "Plus"]);
  });

  it("libellé court « Table » dans la barre du bas, long en haut", () => {
    mockRole = "TABLE_DE_MARQUE";
    const bas = rendre("bottom");
    const onglet = within(bas).getByRole("button", { name: "Table de marque" });
    expect(onglet).toHaveTextContent("Table");
    expect(onglet).not.toHaveTextContent("Table de marque");
  });

  it("libellé long « Table de marque » dans la barre du haut", () => {
    const haut = rendre("top");
    expect(within(haut).getByRole("button", { name: "Table de marque" })).toHaveTextContent("Table de marque");
  });

  it("critère 2 : l'onglet mène à /table-de-marque", () => {
    mockRole = "TABLE_DE_MARQUE";
    const nav = rendre("bottom");
    fireEvent.click(within(nav).getByRole("button", { name: "Table de marque" }));
    expect(mockNavigate).toHaveBeenCalledWith("/table-de-marque");
  });

  it("onglet actif sur /table-de-marque (aria-current + classes actives)", () => {
    const nav = rendre("top", "/table-de-marque");
    const table = within(nav).getByRole("button", { name: "Table de marque" });
    expect(table).toHaveClass("bg-slate-800");
    expect(table).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("button", { name: "Admin" })).not.toHaveClass("bg-slate-800");
  });

  it("organisateur, inscriptions ouvertes : pas d'onglet Table de marque", () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";
    const nav = rendre("bottom");
    expect(within(nav).queryByRole("button", { name: "Table de marque" })).not.toBeInTheDocument();
    expect(libelles(nav).slice(-2)).toEqual(["Inscription", "Admin"]);
  });

  it.each<[ProfilRole | null, EditionEtape]>([
    ["RESPONSABLE_EQUIPE", "TOURNOI_DEMARRE"],
    ["RESPONSABLE_EQUIPE", "CLOTUREE"],
    [null, "TOURNOI_DEMARRE"],
  ])("critère 3 : %s en %s n'a pas d'onglet Table de marque", (role, etape) => {
    mockRole = role;
    mockEtape = etape;
    const nav = rendre("bottom");
    expect(within(nav).queryByRole("button", { name: "Table de marque" })).not.toBeInTheDocument();
  });
});

describe("Tabs — onglet actif (Arch D6)", () => {
  it.each([
    ["/", "Accueil"],
    ["/planning", "Planning"],
    ["/planning/calendaire", "Planning"],
    ["/admin/planning/simulation", "Admin"],
    ["/table-de-marque/match/12", "Table de marque"],
  ])("%s → seul « %s » est actif", (chemin, attendu) => {
    const nav = rendre("top", chemin);
    const actifs = within(nav)
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-current") === "page")
      .map((b) => b.getAttribute("aria-label"));
    expect(actifs).toEqual([attendu]);
  });

  it("« Accueil » n'est pas actif sur une autre page (égalité stricte pour /)", () => {
    const nav = rendre("top", "/matches");
    expect(within(nav).getByRole("button", { name: "Accueil" })).not.toHaveAttribute("aria-current");
  });
});

describe("Tabs — barre du bas (R4, Arch D4)", () => {
  it("jamais de défilement horizontal ; onglets de 64 px non compressés", () => {
    const nav = rendre("bottom");
    expect(nav).not.toHaveClass("overflow-x-auto");
    expect(nav).toHaveClass("overflow-hidden", "justify-between");
    for (const b of within(nav).getAllByRole("button")) expect(b).toHaveClass("shrink-0", "w-16");
  });

  it("CA3 : organisateur, tournoi construit, 360 px → 4 onglets + « Plus » ; Admin et Table de marque dans « Plus »", () => {
    largeurFenetre(360);
    const nav = rendre("bottom");
    expect(libelles(nav)).toEqual(["Accueil", "Planning", "Tournoi 5v5", "Inscription", "Plus"]);

    fireEvent.click(screen.getByTestId("nav-bas-plus"));
    const feuille = screen.getByTestId("feuille-plus");
    expect(feuille).toHaveAttribute("role", "dialog");
    expect(feuille).toHaveAttribute("aria-modal", "true");
    // R3 : débordants en tête, dans l'ordre, puis les entrées secondaires.
    expect(entreesPlus(feuille)).toEqual(["Admin", "Table de marque", "Live", "Challenge", "Tournoi 3v3"]);
    expect(within(feuille).getByTestId("menu-plus-separateur")).toBeInTheDocument();
  });

  it("390 px : 4 onglets + « Plus » (N = floor((largeur - 64) / 64))", () => {
    largeurFenetre(390);
    expect(libelles(rendre("bottom"))).toHaveLength(5);
  });

  it("visiteur, inscriptions ouvertes : tout tient, rien à mettre dans « Plus » → pas d'onglet « Plus »", () => {
    largeurFenetre(360);
    mockRole = null;
    mockEtape = "INSCRIPTIONS_OUVERTES";
    const nav = rendre("bottom");
    expect(libelles(nav)).toEqual(["Accueil", "Inscription"]);
    expect(screen.queryByTestId("nav-bas-plus")).not.toBeInTheDocument();
  });

  it("CA5 : page active dans « Plus » → onglet « Plus » actif, libellé court de la page", () => {
    largeurFenetre(360);
    rendre("bottom", "/live");
    const plus = screen.getByTestId("nav-bas-plus");
    expect(plus).toHaveAttribute("data-actif", "true");
    expect(plus).toHaveAttribute("aria-label", "Plus, page actuelle : Live");
    expect(plus).toHaveClass("bg-slate-800");
    expect(screen.getByTestId("nav-plus-sous-titre")).toHaveTextContent("Live");
  });

  it("CA5 : un débordant actif (Admin à 360 px) allume aussi « Plus »", () => {
    largeurFenetre(360);
    rendre("bottom", "/admin");
    expect(screen.getByTestId("nav-bas-plus")).toHaveAttribute("aria-label", "Plus, page actuelle : Admin");
    fireEvent.click(screen.getByTestId("nav-bas-plus"));
    expect(screen.getByTestId("menu-plus-item-admin")).toHaveAttribute("aria-current", "page");
  });

  it("feuille : choisir une entrée navigue et ferme ; Échap et clic sur le fond ferment", () => {
    largeurFenetre(360);
    rendre("bottom");
    const plus = screen.getByTestId("nav-bas-plus");

    fireEvent.click(plus);
    expect(plus).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("feuille-plus")).not.toBeInTheDocument();

    fireEvent.click(plus);
    fireEvent.mouseDown(screen.getByTestId("feuille-plus-fond"));
    expect(screen.queryByTestId("feuille-plus")).not.toBeInTheDocument();

    fireEvent.click(plus);
    fireEvent.click(screen.getByTestId("menu-plus-item-challenge"));
    expect(mockNavigate).toHaveBeenCalledWith("/challenge");
    expect(screen.queryByTestId("feuille-plus")).not.toBeInTheDocument();
  });

  it("la feuille est rendue hors de la barre (portail dans body), masquée à partir de md", () => {
    largeurFenetre(360);
    const nav = rendre("bottom");
    fireEvent.click(screen.getByTestId("nav-bas-plus"));
    const feuille = screen.getByTestId("feuille-plus");
    expect(nav).not.toContainElement(feuille);
    expect(feuille.parentElement?.className).toContain("md:hidden");
  });
});

describe("Tabs — barre du haut, menu « Plus » (R3, Arch D5)", () => {
  it("CA4 (sans mesure jsdom) : tous les principaux visibles, « Plus » = Live, Challenge, Tournoi 3v3", () => {
    rendre("top");
    fireEvent.click(screen.getByTestId("nav-plus"));
    const menu = screen.getByTestId("menu-plus");
    expect(within(menu).getAllByRole("menuitem").map((b) => b.textContent?.trim())).toEqual([
      "Live",
      "Challenge",
      "Tournoi 3v3",
    ]);
    expect(within(menu).queryByTestId("menu-plus-separateur")).not.toBeInTheDocument();
  });

  it("CA5 : sur /live, « Plus » est actif avec le libellé de la page en sous-titre", () => {
    rendre("top", "/live");
    const plus = screen.getByTestId("nav-plus");
    expect(plus).toHaveAttribute("data-actif", "true");
    expect(plus).toHaveClass("bg-slate-800", "border-slate-700");
    expect(plus).toHaveTextContent("Plus");
    expect(within(plus).getByTestId("nav-plus-sous-titre")).toHaveTextContent("Live");
    fireEvent.click(plus);
    expect(screen.getByTestId("menu-plus-item-live")).toHaveAttribute("aria-current", "page");
  });

  it("« Plus » inactif quand la page courante est dans la barre", () => {
    rendre("top", "/planning");
    const plus = screen.getByTestId("nav-plus");
    expect(plus).not.toHaveAttribute("data-actif");
    expect(screen.queryByTestId("nav-plus-sous-titre")).not.toBeInTheDocument();
  });

  it("menu : Échap et clic extérieur ferment ; un clic sur « Plus » ouvert le referme", () => {
    rendre("top");
    const plus = screen.getByTestId("nav-plus");

    fireEvent.click(plus);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("menu-plus")).not.toBeInTheDocument();

    fireEvent.click(plus);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("menu-plus")).not.toBeInTheDocument();

    fireEvent.click(plus);
    fireEvent.mouseDown(plus); // le déclencheur n'est pas un « clic extérieur »
    expect(screen.getByTestId("menu-plus")).toBeInTheDocument();
    fireEvent.click(plus);
    expect(screen.queryByTestId("menu-plus")).not.toBeInTheDocument();
  });

  it("menu : un clic à l'intérieur ne le ferme pas ; choisir une entrée navigue et ferme", () => {
    rendre("top");
    fireEvent.click(screen.getByTestId("nav-plus"));
    fireEvent.mouseDown(screen.getByTestId("menu-plus"));
    expect(screen.getByTestId("menu-plus")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("menu-plus-item-threevthree"));
    expect(mockNavigate).toHaveBeenCalledWith("/tournament/3v3");
    expect(screen.queryByTestId("menu-plus")).not.toBeInTheDocument();
  });

  it("barre du haut masquée sous md, sans défilement propre", () => {
    const nav = rendre("top");
    expect(nav).toHaveClass("hidden", "md:flex", "min-w-0", "flex-1", "overflow-hidden");
    expect(nav).not.toHaveClass("overflow-x-auto");
  });
});

describe("Tabs — icônes (R6)", () => {
  it.each(["top", "bottom"] as const)("%s : chaque onglet a une icône image, plus de repli « 2 lettres »", (variant) => {
    largeurFenetre(1024);
    const nav = rendre(variant);
    for (const bouton of within(nav).getAllByRole("button").filter((b) => !b.dataset.testid?.includes("plus"))) {
      const icone = within(bouton).getByTestId("onglet-icone");
      expect(icone.style.backgroundImage).toMatch(/^url\(/);
      expect(icone).toHaveAttribute("aria-hidden", "true");
      // Ancien repli : les deux premières lettres (« In », « Ad », « Ta ») dans la case d'icône.
      expect(icone).toBeEmptyDOMElement();
      if (variant === "top") expect(bouton.textContent?.trim()).toBe(bouton.getAttribute("aria-label"));
    }
  });

  it("les entrées de « Plus » ont aussi une icône", () => {
    rendre("top");
    fireEvent.click(screen.getByTestId("nav-plus"));
    for (const entree of within(screen.getByTestId("menu-plus")).getAllByRole("menuitem")) {
      expect(within(entree).getByTestId("onglet-icone").style.backgroundImage).toMatch(/^url\(/);
    }
  });
});

describe("Tabs — rangée de mesure (Arch D3)", () => {
  it("hors de la barre, dans body, invisible, aria-hidden, pas un <nav>, sans focus", () => {
    const nav = rendre("top");
    const mesure = screen.getByTestId("nav-mesure");
    expect(nav).not.toContainElement(mesure);
    expect(mesure.parentElement).toBe(document.body);
    expect(mesure.tagName).not.toBe("NAV");
    expect(mesure).toHaveAttribute("aria-hidden", "true");
    expect(mesure).toHaveClass("invisible", "fixed", "pointer-events-none", "w-max");
    const ids = Array.from(mesure.querySelectorAll("[data-onglet-id]")).map((e) => e.getAttribute("data-onglet-id"));
    expect(ids).toEqual(["home", "planning", "tournament", "inscription", "admin", "table-de-marque"]);
    expect(mesure.querySelectorAll("[data-onglet-plus]")).toHaveLength(1);
    for (const b of Array.from(mesure.querySelectorAll("button"))) expect(b).toHaveAttribute("tabindex", "-1");
    // Les boutons de mesure n'ont pas de testid : pas de doublon avec la barre.
    expect(screen.getAllByTestId("nav-onglet-home")).toHaveLength(1);
  });

  it("le « Plus » de mesure porte le libellé le plus long en sous-titre (réservation stable)", () => {
    rendre("top");
    const plus = screen.getByTestId("nav-mesure").querySelector("[data-onglet-plus]") as HTMLElement;
    expect(plus).toHaveTextContent("Table de marque");
  });
});

// Mise en page simulée : jsdom ne calcule ni largeurs ni retours à la ligne.
describe("Tabs — débordement mesuré de la barre du haut (R2, R3, CA1, CA4, CA5)", () => {
  let largeurNav = 400;
  const LARGEUR_ONGLET = 100;
  const LARGEUR_PLUS = 80;

  beforeEach(() => {
    largeurNav = 400;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const w = this.dataset.ongletId ? LARGEUR_ONGLET : this.hasAttribute("data-onglet-plus") ? LARGEUR_PLUS : 0;
      return { width: w, height: 40, x: 0, y: 0, top: 0, left: 0, right: w, bottom: 40, toJSON: () => ({}) } as DOMRect;
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset?.testid === "nav-haut" ? largeurNav : 0;
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as unknown as { clientWidth?: number }).clientWidth;
  });

  it("400 px : 3 onglets + « Plus » ; débordants en tête du menu, dans l'ordre, puis séparateur et secondaires", () => {
    const nav = rendre("top");
    // 400 - 80 (Plus) - 4 (gap) = 316 : 100 + 4 + 100 + 4 + 100 = 308 ≤ 316 < 412.
    expect(libelles(nav)).toEqual(["Accueil", "Planning", "Tournoi 5v5", "Plus"]);

    fireEvent.click(screen.getByTestId("nav-plus"));
    const menu = screen.getByTestId("menu-plus");
    expect(entreesPlus(menu)).toEqual(["Inscription", "Admin", "Table de marque", "Live", "Challenge", "Tournoi 3v3"]);
    const enfants = Array.from(menu.querySelector("nav")!.children).map((e) => e.getAttribute("data-testid"));
    expect(enfants.indexOf("menu-plus-separateur")).toBe(3);
  });

  it("CA5 : page courante parmi les débordants → « Plus » actif", () => {
    rendre("top", "/admin");
    expect(screen.queryByRole("button", { name: "Admin" })).not.toBeInTheDocument();
    expect(screen.getByTestId("nav-plus")).toHaveAttribute("aria-label", "Plus, page actuelle : Admin");
  });

  it("recalcul au redimensionnement : plus large → plus d'onglets ; tout tient → « Plus » ne garde que les secondaires", () => {
    const nav = rendre("top");
    expect(libelles(nav)).toHaveLength(4);

    largeurNav = 2000;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(libelles(nav)).toEqual(["Accueil", "Planning", "Tournoi 5v5", "Inscription", "Admin", "Table de marque", "Plus"]);

    largeurNav = 150;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    // 150 - 80 - 4 = 66 < 100 : aucun onglet, « Plus » porte tout — y compris la page courante (« / »).
    expect(libelles(nav)).toEqual(["Plus, page actuelle : Accueil"]);
  });

  it("sans secondaire et tout tient : pas de « Plus »", () => {
    mockRole = null;
    mockEtape = "INSCRIPTIONS_OUVERTES"; // Accueil, Inscription ; rien de publié
    const nav = rendre("top");
    expect(libelles(nav)).toEqual(["Accueil", "Inscription"]);
    expect(screen.queryByTestId("nav-plus")).not.toBeInTheDocument();
  });

  it("sans secondaire mais trop étroit : « Plus » apparaît avec les débordants seuls", () => {
    mockRole = null;
    mockEtape = "INSCRIPTIONS_OUVERTES";
    largeurNav = 190; // 100 + 4 + 100 = 204 > 190 → 190 - 80 - 4 = 106 : 1 onglet
    const nav = rendre("top");
    expect(libelles(nav)).toEqual(["Accueil", "Plus"]);
    fireEvent.click(screen.getByTestId("nav-plus"));
    expect(entreesPlus(screen.getByTestId("menu-plus"))).toEqual(["Inscription"]);
  });
});
