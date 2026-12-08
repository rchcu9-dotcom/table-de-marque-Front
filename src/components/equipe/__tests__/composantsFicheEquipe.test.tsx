import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ParcoursPrevu from "../ParcoursPrevu";
import LigneActiviteEquipe from "../LigneActiviteEquipe";
import CarteGroupeEquipe from "../CarteGroupeEquipe";
import type { EtapeParcours, GroupeEquipe } from "../../../utils/ficheEquipe";
import { groupesDeLEquipe } from "../../../utils/ficheEquipe";
import { FE, WEASPORT, classementsLocaux, creneauxLocaux, matchsLocaux, structureLocale } from "../../../utils/__tests__/ficheEquipe.fixture";

// Spec ux-fiche-equipe-selon-formule — composants de la fiche équipe (Arch D2-D4).

function etape(partial: Partial<EtapeParcours>): EtapeParcours {
  return {
    rangMin: 1,
    rangMax: 2,
    rangs: [1, 2],
    libelleRangs: "1er–2e",
    destination: "Demi-finale",
    groupeIds: [41, 42],
    horaires: ["Dim. 11:02", "Dim. 11:35"],
    rangCourant: false,
    ...partial,
  };
}

describe("ParcoursPrevu", () => {
  it("aucune étape → rien n'est rendu", () => {
    const { container } = render(<ParcoursPrevu etapes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("une ligne par étape, horaires séparés par « / », étape courante en aria-current", () => {
    render(
      <ParcoursPrevu
        etapes={[
          etape({}),
          etape({ rangMin: 3, rangMax: 3, rangs: [3], libelleRangs: "3e", destination: "Match pour la 5e place", horaires: ["Dim. 12:28"], rangCourant: true }),
        ]}
      />,
    );
    const lignes = screen.getAllByTestId("team-parcours-etape");
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toHaveTextContent("1er–2e");
    expect(lignes[0]).toHaveTextContent("Demi-finale (Dim. 11:02 / Dim. 11:35)");
    expect(lignes[0]).not.toHaveAttribute("aria-current");
    expect(lignes[1]).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("Selon ton rang :")).toBeInTheDocument();
  });

  it("étape sans horaire : pas de parenthèses", () => {
    render(<ParcoursPrevu etapes={[etape({ horaires: [] })]} />);
    expect(screen.getByTestId("team-parcours-etape").textContent).not.toContain("(");
  });
});

describe("LigneActiviteEquipe", () => {
  const [challenge, repas] = creneauxLocaux();

  it("challenge : icône challenge décorative, libellé, plage horaire de Paris", () => {
    render(<LigneActiviteEquipe creneau={challenge} />);
    const ligne = screen.getByTestId("team-fil-activite");
    expect(ligne).toHaveTextContent("Challenge");
    expect(ligne).toHaveTextContent("10:10–10:50");
    const img = ligne.querySelector("img")!;
    expect(img.getAttribute("src")).toMatch(/challenge/);
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("aria-hidden", "true");
  });

  it("repas : icône d'activité générique", () => {
    render(<LigneActiviteEquipe creneau={repas} />);
    expect(screen.getByTestId("team-fil-activite").querySelector("img")!.getAttribute("src")).toMatch(/planning/);
    expect(screen.getByTestId("team-fil-activite")).toHaveTextContent("12:40–13:25");
  });

  it("horaire incertain : mention affichée", () => {
    render(<LigneActiviteEquipe creneau={{ ...repas, horaireIncertain: true }} />);
    expect(screen.getByTestId("horaire-incertain")).toHaveTextContent("Horaire susceptible de changer selon le classement");
  });

  it("horaire certain : pas de mention", () => {
    render(<LigneActiviteEquipe creneau={repas} />);
    expect(screen.queryByTestId("horaire-incertain")).not.toBeInTheDocument();
  });
});

describe("CarteGroupeEquipe", () => {
  const S = structureLocale();
  const [poule] = groupesDeLEquipe(S, matchsLocaux(), classementsLocaux(), "Champigny", [WEASPORT]);
  const renderMatch = (m: { id: string }) => <div key={m.id} data-testid={`match-${m.id}`} />;

  function rendre(item: GroupeEquipe, enChargement = false) {
    return render(
      <MemoryRouter>
        <CarteGroupeEquipe item={item} equipe="Champigny" classementEnChargement={enChargement} namingPartner={WEASPORT} renderMatch={renderMatch} />
      </MemoryRouter>,
    );
  }

  it("poule : titre, classement avec l'équipe en évidence, parcours, pas de liste de matchs", () => {
    rendre(poule);
    const carte = screen.getByTestId(`team-groupe-${FE.POULE_A}`);
    expect(within(carte).getByRole("heading")).toHaveTextContent("Brassage · Poule A (Weasport) — samedi et dimanche");
    expect(within(carte).getByTestId(`team-groupe-classement-${FE.POULE_A}`)).toBeInTheDocument();
    expect(within(carte).getByTestId("team-parcours")).toBeInTheDocument();
    expect(within(carte).queryByTestId("match-1")).not.toBeInTheDocument();
    expect(within(carte).getByText("Poule")).toBeInTheDocument();
  });

  it("poule en chargement sans classement : message", () => {
    rendre({ ...poule, classement: undefined }, true);
    expect(screen.getByText("Chargement du classement…")).toBeInTheDocument();
  });

  it("poule sans classement ni chargement : ni table ni message", () => {
    rendre({ ...poule, classement: undefined }, false);
    expect(screen.queryByText("Chargement du classement…")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("groupe à 2 places : places, badge de nature et matchs de l'équipe", () => {
    const [demi] = groupesDeLEquipe(S, matchsLocaux({ finalesCommencees: true }), classementsLocaux(), "Champigny", []);
    rendre(demi);
    const carte = screen.getByTestId(`team-groupe-${FE.DEMI_1}`);
    expect(within(carte).getByTestId("team-groupe-places")).toHaveTextContent("Places 1 à 4");
    expect(within(carte).getByText("Demi-finale")).toBeInTheDocument();
    expect(within(carte).getByTestId("match-11")).toBeInTheDocument();
    expect(within(carte).queryByRole("table")).not.toBeInTheDocument();
  });
});
