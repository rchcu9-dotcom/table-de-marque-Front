import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BadgeNature from "../BadgeNature";
import BadgesTournoi5v5 from "../BadgesTournoi5v5";
import CarteGroupeMatch from "../CarteGroupeMatch";
import CarteGroupePoule from "../CarteGroupePoule";
import SectionPhase from "../SectionPhase";
import { construireSections } from "../../../utils/tableau5v5";
import type { Partenaire } from "../../../api/partenaire";
import {
  classementsGraphe,
  G,
  groupe,
  matchsGraphe,
  PHASE_FINALES,
  PHASE_POULES,
  structureGraphe,
} from "../../../utils/__tests__/tournoi5v5.fixture";

// Spec tournoi-5v5-selon-formule-sportive §3.4 — composants d'affichage.

const sections = () => construireSections(structureGraphe(), matchsGraphe());
const sectionPoules = () => sections().find((s) => s.phaseId === PHASE_POULES)!;
const sectionFinales = (opts?: Parameters<typeof matchsGraphe>[0]) =>
  construireSections(structureGraphe(), matchsGraphe(opts)).find((s) => s.phaseId === PHASE_FINALES)!;

const partenaireA: Partenaire = {
  id: 1,
  nom: "Sponsor Alpha",
  logoUrl: "https://example.com/a.png",
  urlSite: null,
  type: "naming",
  namingGroup: "A",
  ordre: 1,
};

describe("BadgeNature", () => {
  it("affiche le libellé", () => {
    render(<BadgeNature nature="FINALE" libelle="Finale" />);
    expect(screen.getByTestId("badge-nature")).toHaveTextContent("Finale");
  });
  it("libellé vide (legacy) : rien n'est rendu", () => {
    const { container } = render(<BadgeNature nature={null} libelle="" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("BadgesTournoi5v5 (A9, CA5, CA6)", () => {
  const jours2 = [
    { code: "J1", libelle: "Samedi" },
    { code: "J2", libelle: "Dimanche" },
  ];
  const phases = [
    { phaseId: 1, nom: "Phase de poules" },
    { phaseId: 2, nom: "Tableau final" },
  ];

  it("un badge par jour, avec les libellés de l'édition (2 jours)", () => {
    render(
      <BadgesTournoi5v5 jours={jours2} jourSelectionne="J2" onSelectJour={vi.fn()} phases={phases} phaseSelectionnee={null} onSelectPhase={vi.fn()} />,
    );
    const zone = screen.getByTestId("badges-jours");
    expect(within(zone).getAllByRole("button").map((b) => b.textContent)).toEqual(["Samedi", "Dimanche"]);
    expect(within(zone).getByRole("button", { name: "Dimanche" })).toHaveAttribute("aria-pressed", "true");
    expect(within(zone).getByRole("button", { name: "Samedi" })).toHaveAttribute("aria-pressed", "false");
  });

  it("4 jours → 4 badges", () => {
    const jours4 = [...jours2, { code: "J3", libelle: "Lundi" }, { code: "J4", libelle: "Mardi" }];
    render(<BadgesTournoi5v5 jours={jours4} jourSelectionne={null} onSelectJour={vi.fn()} phases={[]} phaseSelectionnee={null} onSelectPhase={vi.fn()} />);
    expect(within(screen.getByTestId("badges-jours")).getAllByRole("button")).toHaveLength(4);
  });

  it("badges de phase : « Toutes » + noms de l'admin ; clics remontés", () => {
    const onSelectPhase = vi.fn();
    const onSelectJour = vi.fn();
    render(
      <BadgesTournoi5v5 jours={jours2} jourSelectionne={null} onSelectJour={onSelectJour} phases={phases} phaseSelectionnee={2} onSelectPhase={onSelectPhase} />,
    );
    const zone = screen.getByTestId("badges-phases");
    expect(within(zone).getAllByRole("button").map((b) => b.textContent)).toEqual(["Toutes", "Phase de poules", "Tableau final"]);
    expect(within(zone).getByRole("button", { name: "Tableau final" })).toHaveAttribute("aria-pressed", "true");
    expect(within(zone).getByRole("button", { name: "Toutes" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(within(zone).getByRole("button", { name: "Toutes" }));
    expect(onSelectPhase).toHaveBeenLastCalledWith(null);
    fireEvent.click(within(zone).getByRole("button", { name: "Phase de poules" }));
    expect(onSelectPhase).toHaveBeenLastCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "Samedi" }));
    expect(onSelectJour).toHaveBeenCalledWith("J1");
  });

  it("une seule phase : pas de badges de phase ; aucun jour : pas de zone jours", () => {
    render(<BadgesTournoi5v5 jours={[]} jourSelectionne={null} onSelectJour={vi.fn()} phases={[phases[0]]} phaseSelectionnee={null} onSelectPhase={vi.fn()} />);
    expect(screen.queryByTestId("badges-phases")).not.toBeInTheDocument();
    expect(screen.queryByTestId("badges-jours")).not.toBeInTheDocument();
  });
});

describe("BadgesTournoi5v5 — libellés (ux-page-tournoi-5v5-ergonomie R5)", () => {
  const jours2 = [
    { code: "J1", libelle: "Samedi" },
    { code: "J2", libelle: "Dimanche" },
  ];
  const phases = [
    { phaseId: 1, nom: "Brassage" },
    { phaseId: 2, nom: "Finales" },
  ];

  it("rangées libellées « Jour : » et « Phase : », groupes ARIA nommés", () => {
    render(<BadgesTournoi5v5 jours={jours2} jourSelectionne="J1" onSelectJour={vi.fn()} phases={phases} phaseSelectionnee={null} onSelectPhase={vi.fn()} />);
    const jour = screen.getByRole("group", { name: "Jour" });
    const phase = screen.getByRole("group", { name: "Phase" });
    expect(jour).toBe(screen.getByTestId("badges-jours"));
    expect(phase).toBe(screen.getByTestId("badges-phases"));
    expect(jour.textContent).toBe("Jour :SamediDimanche");
    expect(phase.textContent).toBe("Phase :ToutesBrassageFinales");
  });

  it("le libellé ne fait pas partie des boutons ni de leurs noms accessibles", () => {
    render(<BadgesTournoi5v5 jours={jours2} jourSelectionne="J1" onSelectJour={vi.fn()} phases={phases} phaseSelectionnee={null} onSelectPhase={vi.fn()} />);
    expect(within(screen.getByTestId("badges-jours")).getAllByRole("button").map((b) => b.textContent)).toEqual(["Samedi", "Dimanche"]);
    expect(screen.getByText("Jour :")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Phase :")).toHaveAttribute("aria-hidden", "true");
  });

  it("rangée phase masquée (une seule phase) : pas de libellé « Phase : »", () => {
    render(<BadgesTournoi5v5 jours={jours2} jourSelectionne="J1" onSelectJour={vi.fn()} phases={[phases[0]]} phaseSelectionnee={null} onSelectPhase={vi.fn()} />);
    expect(screen.getByText("Jour :")).toBeInTheDocument();
    expect(screen.queryByText("Phase :")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Phase" })).not.toBeInTheDocument();
  });
});

describe("CarteGroupePoule", () => {
  const carte = () => sectionPoules().groupes[1]; // Groupe 2 (code B), une ligne en attente

  it("titre = nom de l'admin, badge « Poule », tableau # · Équipe · Pts · V · N · P · Diff.", () => {
    render(
      <MemoryRouter>
        <CarteGroupePoule carte={carte()} classement={classementsGraphe()[1]} />
      </MemoryRouter>,
    );
    const el = screen.getByTestId(`groupe-${G.POULE_2}`);
    expect(within(el).getByRole("heading", { name: "Groupe 2" })).toBeInTheDocument();
    expect(within(el).getByTestId("badge-nature")).toHaveTextContent("Poule");
    const entetes = within(el).getAllByRole("columnheader").map((th) => th.textContent);
    expect(entetes).toEqual(["#", "Équipe", "Pts", "V", "N", "P", "Diff."]);
    expect(within(el).getByRole("link", { name: /Paris/ })).toHaveAttribute("href", "/teams/Paris");
  });

  it("ligne en attente : italique, rang « – », pas de lien", () => {
    render(
      <MemoryRouter>
        <CarteGroupePoule carte={carte()} classement={classementsGraphe()[1]} />
      </MemoryRouter>,
    );
    const cellule = screen.getByText("3e Groupe 2");
    expect(cellule.closest("tr")).toHaveClass("italic");
    expect(within(cellule.closest("tr")!).getByText("–")).toBeInTheDocument();
    expect(within(cellule.closest("tr")!).queryByRole("link")).not.toBeInTheDocument();
  });

  it("chargement sans classement : message ; sans classement chargé : matchs seuls", () => {
    const { rerender } = render(
      <MemoryRouter>
        <CarteGroupePoule carte={carte()} classementEnChargement />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Chargement du classement/)).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <CarteGroupePoule carte={carte()} />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/Chargement du classement/)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`groupe-classement-${G.POULE_2}`)).not.toBeInTheDocument();
    expect(screen.getByText("Paris")).toBeInTheDocument();
  });

  it("équipe en direct mise en évidence ; naming partner affiché", () => {
    render(
      <MemoryRouter>
        <CarteGroupePoule
          carte={carte()}
          classement={classementsGraphe()[1]}
          highlightTeams={new Set(["Paris"])}
          namingPartner={partenaireA}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /Paris/ }).closest("tr")).toHaveClass("animate-pulse");
    expect(screen.getByAltText("Sponsor Alpha")).toBeInTheDocument();
  });

  it("poule de classement (CA4) : badge et places disputées", () => {
    const c = {
      ...carte(),
      groupe: groupe({ id: 99, nom: "Carré 5-8", nature: "POULE_CLASSEMENT", formule: "CHAMPIONNAT", placeMin: 5, placeMax: 8 }),
      badge: "Poule de classement",
      libellePlaces: "Places 5 à 8",
    };
    render(
      <MemoryRouter>
        <CarteGroupePoule carte={c} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("badge-nature")).toHaveTextContent("Poule de classement");
    expect(screen.getByTestId("groupe-places")).toHaveTextContent("Places 5 à 8");
  });

  it("ronde suisse (CA2) : badge « Ronde suisse » et tableau", () => {
    const c = { ...carte(), badge: "Ronde suisse" };
    render(
      <MemoryRouter>
        <CarteGroupePoule carte={c} classement={classementsGraphe()[1]} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("badge-nature")).toHaveTextContent("Ronde suisse");
    expect(screen.getByTestId(`groupe-classement-${G.POULE_2}`)).toBeInTheDocument();
  });
});

describe("CarteGroupeMatch (CA7)", () => {
  it("demi non résolue : libellés d'attente, badge « Demi-finale », places 1 à 4", () => {
    const carte = sectionFinales().groupes.find((c) => c.groupe.id === G.DEMI_1)!;
    render(<CarteGroupeMatch carte={carte} />);
    const el = screen.getByTestId(`groupe-${G.DEMI_1}`);
    expect(within(el).getByText("1er Groupe 1")).toBeInTheDocument();
    expect(within(el).getByText("1er Groupe 3")).toBeInTheDocument();
    expect(within(el).getByTestId("badge-nature")).toHaveTextContent("Demi-finale");
    expect(within(el).getByTestId("groupe-places")).toHaveTextContent("Places 1 à 4");
  });

  it("demi résolue : équipes réelles", () => {
    const carte = sectionFinales({ resolus: true }).groupes.find((c) => c.groupe.id === G.DEMI_1)!;
    render(<CarteGroupeMatch carte={carte} />);
    expect(screen.getByText("Rennes")).toBeInTheDocument();
    expect(screen.getByText("Metz")).toBeInTheDocument();
    expect(screen.queryByText("1er Groupe 1")).not.toBeInTheDocument();
  });

  it("finale terminée : vainqueur en vert, score affiché ; clic sur le match", () => {
    const onSelect = vi.fn();
    const carte = sectionFinales({ finaleTerminee: true }).groupes.find((c) => c.groupe.id === G.FINALE)!;
    render(<CarteGroupeMatch carte={carte} onSelectMatch={onSelect} />);
    expect(screen.getByText("Rennes")).toHaveClass("text-emerald-300");
    expect(screen.getByText("Paris")).not.toHaveClass("text-emerald-300");
    expect(screen.getByTestId("badge-nature")).toHaveTextContent("Finale");
    expect(screen.getByTestId("groupe-places")).toHaveTextContent("Match pour la 1re place");
    fireEvent.click(screen.getByTestId("groupe-match-15"));
    expect(onSelect).toHaveBeenCalledWith("15");
  });

  it("places inconnues : rien n'est affiché", () => {
    const carte = { ...sectionFinales().groupes[0], libellePlaces: null };
    render(<CarteGroupeMatch carte={carte} />);
    expect(screen.queryByTestId("groupe-places")).not.toBeInTheDocument();
  });
});

describe("SectionPhase", () => {
  it("titre de la phase, cartes poule avec classement et naming partner par code", () => {
    render(
      <MemoryRouter>
        <SectionPhase section={sectionPoules()} classements={classementsGraphe()} namingPartners={[partenaireA]} />
      </MemoryRouter>,
    );
    const el = screen.getByTestId(`phase-${PHASE_POULES}`);
    expect(within(el).getByRole("heading", { level: 2 })).toHaveTextContent("Phase de poules — Samedi");
    expect(within(el).getAllByTestId(/^groupe-1\d$/)).toHaveLength(4);
    expect(within(el).getByTestId(`groupe-classement-${G.POULE_1}`)).toBeInTheDocument();
    // Groupe 1 = code A → partenaire du naming group A ; les autres n'en ont pas.
    expect(within(screen.getByTestId(`groupe-${G.POULE_1}`)).getByAltText("Sponsor Alpha")).toBeInTheDocument();
    expect(within(screen.getByTestId(`groupe-${G.POULE_2}`)).queryByAltText("Sponsor Alpha")).not.toBeInTheDocument();
  });

  it("phase finale : cartes match (pas de tableau), aucun naming partner", () => {
    render(
      <MemoryRouter>
        <SectionPhase section={sectionFinales()} classements={classementsGraphe()} namingPartners={[partenaireA]} />
      </MemoryRouter>,
    );
    const el = screen.getByTestId(`phase-${PHASE_FINALES}`);
    expect(within(el).getAllByTestId("badge-nature").map((b) => b.textContent)).toEqual([
      "Demi-finale",
      "Demi-finale",
      "Match de classement",
      "Petite finale",
      "Finale",
    ]);
    expect(within(el).queryByRole("table")).not.toBeInTheDocument();
    expect(within(el).queryByAltText("Sponsor Alpha")).not.toBeInTheDocument();
  });

  it("mise en évidence live limitée au groupe du match en direct", () => {
    render(
      <MemoryRouter>
        <SectionPhase
          section={sectionPoules()}
          classements={classementsGraphe()}
          namingPartners={[]}
          highlightTeams={new Set(["Rennes", "Paris"])}
          highlightGroupeId={G.POULE_2}
        />
      </MemoryRouter>,
    );
    const g2 = screen.getByTestId(`groupe-classement-${G.POULE_2}`);
    const g1 = screen.getByTestId(`groupe-classement-${G.POULE_1}`);
    expect(within(g2).getByRole("link", { name: /Paris/ }).closest("tr")).toHaveClass("animate-pulse");
    expect(within(g1).getByRole("link", { name: /Rennes/ }).closest("tr")).not.toHaveClass("animate-pulse");
  });
});
