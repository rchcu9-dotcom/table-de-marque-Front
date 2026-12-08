import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TableClassementGroupe from "../TableClassementGroupe";
import { classementsGraphe, ligne } from "../../../utils/__tests__/tournoi5v5.fixture";
import { classementsFormuleLocale } from "../../../utils/__tests__/formuleLocale.fixture";

// Spec ux-fiche-equipe-selon-formule — Arch D6 : table partagée page 5v5 / fiche équipe.
const rendre = (props: Partial<Parameters<typeof TableClassementGroupe>[0]> = {}) =>
  render(
    <MemoryRouter>
      <TableClassementGroupe classement={classementsGraphe()[1]} {...props} />
    </MemoryRouter>,
  );

describe("TableClassementGroupe", () => {
  it("testid par défaut, une ligne par équipe, en-têtes Pts V N P Diff.", () => {
    rendre();
    const table = screen.getByTestId("groupe-classement-12");
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    for (const h of ["#", "Équipe", "Pts", "V", "N", "P", "Diff."]) {
      expect(within(table).getByRole("columnheader", { name: h })).toBeInTheDocument();
    }
  });

  it("équipe réelle : lien vers sa fiche ; place en attente : texte, rang « – », sans lien", () => {
    rendre();
    expect(screen.getByRole("link", { name: /Paris/ })).toHaveAttribute("href", "/teams/Paris");
    const attente = screen.getByText("3e Groupe 2").closest("tr")!;
    expect(within(attente).queryByRole("link")).not.toBeInTheDocument();
    expect(attente).toHaveTextContent("–");
    expect(attente.className).toContain("italic");
  });

  it("equipeFocus : seule la ligne de l'équipe (casse ignorée) est en aria-current", () => {
    rendre({ equipeFocus: "  lyon " });
    const courantes = screen.getAllByRole("row").filter((r) => r.getAttribute("aria-current") === "true");
    expect(courantes).toHaveLength(1);
    expect(courantes[0]).toHaveTextContent("Lyon");
  });

  it("sans equipeFocus : aucune ligne en aria-current", () => {
    rendre();
    expect(screen.getAllByRole("row").some((r) => r.hasAttribute("aria-current"))).toBe(false);
  });

  it("classement avec matchs joués : rangs du back, pas de mention (ux-page-tournoi-5v5-ergonomie R4)", () => {
    rendre();
    expect(screen.queryByTestId("classement-vierge-mention")).not.toBeInTheDocument();
    expect(screen.getByText("Paris").closest("tr")!.firstElementChild).toHaveTextContent("1");
    expect(screen.getByText("Lyon").closest("tr")!.firstElementChild).toHaveTextContent("2");
  });

  it("highlightTeams : ligne clignotante ; testId personnalisé", () => {
    rendre({ highlightTeams: new Set(["Paris"]), testId: "ma-table" });
    expect(screen.getByTestId("ma-table")).toBeInTheDocument();
    expect(screen.getByText("Paris").closest("tr")!.className).toContain("animate-pulse");
  });
});

describe("TableClassementGroupe — classement vierge (ux-page-tournoi-5v5-ergonomie R4, CA4)", () => {
  const rangs = () =>
    screen
      .getAllByRole("row")
      .slice(1)
      .map((r) => r.firstElementChild!.textContent);
  const noms = () =>
    screen
      .getAllByRole("row")
      .slice(1)
      // Dernier span de la cellule = nom (le logo de repli affiche des initiales).
      .map((r) => Array.from(r.children[1].querySelectorAll("span")).pop()!.textContent);

  it("avant tout match : « – » partout, aucun « 1 », ordre alphabétique, mention", () => {
    const [pouleB] = classementsFormuleLocale().slice(1);
    rendre({ classement: pouleB });
    expect(rangs()).toEqual(Array(6).fill("–"));
    expect(rangs().filter((r) => r === "1")).toHaveLength(0);
    expect(noms()).toEqual(["Champigny", "La Roche-sur-Yon", "Les Comètes de Meudon-la-Forêt", "Lyon", "Meudon", "Paris"]);
    expect(screen.getByTestId("classement-vierge-mention")).toHaveTextContent("Classement après le premier match");
    // La mention est dans le conteneur testé (pas une ligne du tableau).
    expect(within(screen.getByTestId(`groupe-classement-${pouleB.groupeId}`)).getByTestId("classement-vierge-mention")).toBeInTheDocument();
  });

  it("places en attente gardées en fin de tableau", () => {
    rendre({
      classement: {
        groupeId: 99,
        complet: false,
        equipes: [
          ligne(1, "Zèbres", 0, { joues: 0 }),
          ligne(1, "1er Poule A", 0, { joues: 0, enAttente: true, equipeId: null }),
          ligne(1, "Albatros", 0, { joues: 0 }),
        ],
      },
    });
    expect(noms()).toEqual(["Albatros", "Zèbres", "1er Poule A"]);
    expect(rangs()).toEqual(["–", "–", "–"]);
  });

  it("prop vierge explicite : force ou désactive la règle", () => {
    const { unmount } = rendre({ vierge: true });
    expect(rangs()).toEqual(["–", "–", "–"]);
    expect(noms()).toEqual(["Lyon", "Paris", "3e Groupe 2"]);
    expect(screen.getByTestId("classement-vierge-mention")).toBeInTheDocument();
    unmount();
    rendre({ classement: classementsFormuleLocale()[0], vierge: false });
    expect(rangs()).toEqual(Array(6).fill("1"));
    expect(screen.queryByTestId("classement-vierge-mention")).not.toBeInTheDocument();
  });

  it("après le premier match joué : rangs du back et ordre du back", () => {
    rendre({ classement: classementsFormuleLocale({ samediJoue: true })[0] });
    expect(rangs()).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(noms()).toEqual(["Rennes", "Nantes", "Brest", "Lorient", "Vannes", "Quimper"]);
    expect(screen.queryByTestId("classement-vierge-mention")).not.toBeInTheDocument();
  });

  it("le surlignage de l'équipe de la fiche reste actif en classement vierge", () => {
    rendre({ classement: classementsFormuleLocale()[0], equipeFocus: "brest" });
    const courante = screen.getAllByRole("row").find((r) => r.getAttribute("aria-current") === "true")!;
    expect(courante).toHaveTextContent("Brest");
    expect(courante.firstElementChild).toHaveTextContent("–");
  });
});
