import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import FeuilleMatch from "../FeuilleMatch";
import LienFeuilleMatch from "../LienFeuilleMatch";
import { construireFeuilleMatch, MENTION_DOCUMENT } from "../../../../utils/feuilleMatch";
import {
  ANGERS,
  BUTS30,
  CHOLET,
  PENALITES30,
  but,
  effectifs30,
  entrees,
  idJoueur,
  live30,
  match30,
  validation30,
} from "../../../../utils/__tests__/feuilleMatch.fixture";

// Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.3 : rendu des deux versions.

const lignes = (el: HTMLElement) => within(el).getAllByRole("row").slice(1); // sans l'en-tête

describe("FeuilleMatch — version avant", () => {
  const modele = construireFeuilleMatch(entrees(), "avant");

  it("en-tête, version, effectifs triés avec case « Présent » et 3 lignes vierges", () => {
    render(<FeuilleMatch modele={modele} />);
    const feuille = screen.getByTestId("feuille-match");
    expect(feuille).toHaveAttribute("data-version", "avant");
    expect(feuille).toHaveClass("fm-feuille");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Feuille de match N°30");
    expect(screen.getByTestId("feuille-version")).toHaveTextContent("avant match");
    expect(screen.getByTestId("feuille-entete")).toHaveTextContent("Grande glace");
    expect(screen.getByTestId("feuille-entete")).toHaveTextContent("Brassage · Poule A");
    expect(screen.getByTestId("feuille-entete")).toHaveTextContent("27 min");
    expect(screen.queryByTestId("feuille-provisoire")).toBeNull();

    const e1 = screen.getByTestId("feuille-effectif-1");
    expect(within(e1).getByRole("columnheader", { name: "Présent" })).toBeInTheDocument();
    const rangs = lignes(e1);
    expect(rangs).toHaveLength(7);
    expect(rangs.slice(0, 4).map((r) => r.querySelector("td")?.textContent)).toEqual(["4", "9", "12", "17"]);
    expect(rangs[0]).toHaveTextContent("DURAND");
    expect(rangs.slice(4).every((r) => r.getAttribute("data-vierge") === "true")).toBe(true);
    expect(e1).toHaveTextContent("Paul LEROY");
  });

  it("buts (12) et pénalités (8) vierges par équipe, score vierge, signatures, observations, pied", () => {
    render(<FeuilleMatch modele={modele} />);
    for (const cote of [1, 2]) {
      expect(lignes(screen.getByTestId(`feuille-buts-vierges-${cote}`))).toHaveLength(12);
      expect(lignes(screen.getByTestId(`feuille-penalites-vierges-${cote}`))).toHaveLength(8);
    }
    const score = screen.getByTestId("feuille-score");
    expect(score).toHaveTextContent("Vainqueur aux tirs au but");
    expect(score.querySelectorAll(".fm-case-vierge")).toHaveLength(2);
    expect(screen.queryByTestId("feuille-score-valeur")).toBeNull();
    for (const zone of ["Arbitre", "Table de marque", "Coach Angers", "Coach Cholet"]) {
      expect(screen.getByText(zone)).toBeInTheDocument();
    }
    expect(screen.getByRole("region", { name: "Observations" })).toBeInTheDocument();
    expect(screen.getByTestId("feuille-pied")).toHaveTextContent(MENTION_DOCUMENT);
    expect(screen.getByTestId("feuille-pied")).toHaveTextContent(/Édité le 22\/05\/2027/);
  });

  it("équipe non connue : libellé de place en italique, 20 lignes vierges", () => {
    const m = construireFeuilleMatch(entrees({ match: match30({ equipe2: { nom: "1er Poule A", connue: false } }) }), "avant");
    render(<FeuilleMatch modele={m} />);
    const e2 = screen.getByTestId("feuille-effectif-2");
    expect(within(e2).getByRole("heading")).toHaveTextContent("1er Poule A");
    expect(within(e2).getByRole("heading")).toHaveClass("fm-non-connue");
    expect(lignes(e2)).toHaveLength(20);
    expect(within(e2).queryAllByTestId("feuille-joueur")).toHaveLength(0);
  });
});

describe("FeuilleMatch — version après", () => {
  it("validé : score, journal trié avec score cumulé, pénalités, validation, sans case Présent ni ligne vierge", () => {
    const m = construireFeuilleMatch(
      entrees({
        live: live30("VALIDE", { buts: BUTS30, penalites: PENALITES30 }),
        validation: validation30("VALIDE", { initiales: "JD", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: null }),
      }),
      "apres",
    );
    render(<FeuilleMatch modele={m} />);
    expect(screen.getByTestId("feuille-version")).toHaveTextContent("après match");
    expect(screen.queryByRole("columnheader", { name: "Présent" })).toBeNull();
    expect(document.querySelectorAll("[data-vierge]")).toHaveLength(0);

    const buts = screen.getAllByTestId("feuille-but");
    expect(buts.map((b) => b.querySelector("td")?.textContent)).toEqual(["05:00", "15:00", "20:00"]);
    expect(screen.getAllByTestId("feuille-but-score").map((c) => c.textContent)).toEqual(["1 – 0", "1 – 1", "2 – 1"]);
    expect(buts[2]).toHaveTextContent("9, 17");
    expect(screen.getByTestId("feuille-score-valeur")).toHaveTextContent("2 – 1");

    const penalites = screen.getAllByTestId("feuille-penalite");
    expect(penalites[0]).toHaveTextContent("07:30");
    expect(penalites[0]).toHaveTextContent("Mineure");
    expect(penalites[0]).toHaveTextContent("01:30");
    expect(penalites[1]).toHaveTextContent("Majeure");

    expect(screen.getByTestId("feuille-validation")).toHaveTextContent("Résultat validé par JD le 22/05/2027");
    expect(screen.queryByTestId("feuille-provisoire")).toBeNull();
    expect(screen.queryByTestId("feuille-vainqueur-tab")).toBeNull();
  });

  it("TERMINE : mention PROVISOIRE ; tirs au but affichés sous le score", () => {
    const egalite = [but(1, ANGERS, idJoueur(ANGERS, 9), 300), but(2, CHOLET, idJoueur(CHOLET, 5), 900)];
    const m = construireFeuilleMatch(
      entrees({
        live: live30("TERMINE", { buts: egalite }),
        validation: { ...validation30("TERMINE"), validation: { initiales: "X", valideAt: "", vainqueurTabEquipeId: CHOLET } },
      }),
      "apres",
    );
    render(<FeuilleMatch modele={m} />);
    expect(screen.getByTestId("feuille-provisoire")).toHaveTextContent("PROVISOIRE – résultat non validé");
    expect(screen.getByTestId("feuille-vainqueur-tab")).toHaveTextContent("Vainqueur aux tirs au but : Cholet");
    expect(screen.queryByTestId("feuille-validation")).toBeNull();
  });

  it("aucun but ni pénalité : mentions « Aucun but » et « Aucune pénalité »", () => {
    render(<FeuilleMatch modele={construireFeuilleMatch(entrees({ live: live30("VALIDE") }), "apres")} />);
    expect(screen.getByTestId("feuille-buts")).toHaveTextContent("Aucun but");
    expect(screen.getByTestId("feuille-penalites")).toHaveTextContent("Aucune pénalité");
  });

  it("résultat hérité : score de l'agenda et détail non disponible", () => {
    const m = construireFeuilleMatch(
      entrees({ match: match30({ resultatAcquis: true, score1: 3, score2: 1 }), live: live30("PLANIFIE") }),
      "apres",
    );
    render(<FeuilleMatch modele={m} />);
    expect(screen.getByTestId("feuille-score-valeur")).toHaveTextContent("3 – 1");
    expect(screen.getByTestId("feuille-buts")).toHaveTextContent("Détail des buts et pénalités non disponible");
  });

  it("joueur inconnu affiché en entier (colonne non tronquée en largeur fixe)", () => {
    const m = construireFeuilleMatch(
      entrees({ effectifs: effectifs30(), live: live30("TERMINE", { buts: [but(1, ANGERS, 123456, 60)] }) }),
      "apres",
    );
    render(<FeuilleMatch modele={m} />);
    const cellule = within(screen.getByTestId("feuille-but")).getByText("Joueur inconnu");
    expect(cellule.className).not.toContain("fm-court");
  });
});

describe("LienFeuilleMatch", () => {
  it("ouvre la feuille dans un nouvel onglet, masqué à l'impression", () => {
    render(<LienFeuilleMatch numMatch={30} version="avant" libelle="Imprimer la feuille (avant match)" />);
    const lien = screen.getByRole("link", { name: /Imprimer la feuille \(avant match\)/ });
    expect(lien).toHaveAttribute("href", "/table-de-marque/feuille/30?version=avant");
    expect(lien).toHaveAttribute("target", "_blank");
    expect(lien.getAttribute("rel")).toContain("noopener");
    expect(lien).toHaveClass("print:hidden");
    expect(lien).toHaveAttribute("data-testid", "lien-feuille-30-avant");
  });

  it("sans version : la page choisira", () => {
    render(<LienFeuilleMatch numMatch={31} libelle="Feuille de match" />);
    expect(screen.getByRole("link", { name: /Feuille de match/ })).toHaveAttribute("href", "/table-de-marque/feuille/31");
  });
});
