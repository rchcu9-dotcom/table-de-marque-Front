import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import FiltresMatchs from "../FiltresMatchs";
import { FILTRES_VIDES, type FiltresMatchs as Filtres, type GroupeOptions } from "../../../utils/filtresMatchs";

/** Spec ux-liste-matchs-mobile — R2, R3 (composant de filtres, Arch D5). */
const JOURS = [
  { valeur: "J1", libelle: "Samedi" },
  { valeur: "J2", libelle: "Dimanche" },
];
const GROUPES: GroupeOptions[] = [
  {
    libelle: "Phase de poules",
    options: [
      { valeur: "phase:1", libelle: "Toute la phase Phase de poules" },
      { valeur: "groupe:11", libelle: "Poule A" },
      { valeur: "groupe:12", libelle: "Poule B" },
    ],
  },
  { libelle: "Phase finale", options: [{ valeur: "groupe:21", libelle: "Finale" }] },
];
const EQUIPES = [
  { valeur: "brest", libelle: "Brest" },
  { valeur: "rennes", libelle: "Rennes" },
];

function rendre(p: { filtres?: Partial<Filtres>; jours?: typeof JOURS; groupes?: GroupeOptions[]; total?: number } = {}) {
  const onChange = vi.fn();
  const onReset = vi.fn();
  render(
    <FiltresMatchs
      filtres={{ ...FILTRES_VIDES, ...p.filtres }}
      jours={p.jours ?? JOURS}
      groupes={p.groupes ?? GROUPES}
      equipes={EQUIPES}
      total={p.total ?? 14}
      onChange={onChange}
      onReset={onReset}
    />,
  );
  return { onChange, onReset };
}

describe("FiltresMatchs", () => {
  it("rend recherche, trois selects libellés (accessibles) et compteur", () => {
    rendre();
    expect(within(screen.getByTestId("recherche-matchs")).getByRole("searchbox")).toHaveAttribute(
      "placeholder",
      "Équipe, numéro ou jour",
    );
    expect(screen.getByRole("combobox", { name: "Jour" })).toBe(screen.getByTestId("filtre-jour"));
    expect(screen.getByRole("combobox", { name: "Phase ou groupe" })).toBe(screen.getByTestId("filtre-groupe"));
    expect(screen.getByRole("combobox", { name: "Équipe" })).toBe(screen.getByTestId("filtre-equipe"));
    expect(screen.getByTestId("compteur-matchs")).toHaveTextContent("14 matchs");
  });

  it.each([0, 1])("compteur au singulier pour %i", (total) => {
    rendre({ total });
    expect(screen.getByTestId("compteur-matchs")).toHaveTextContent(new RegExp(`^${total} match$`));
  });

  it("grille 1 colonne sur mobile, 3 à partir de sm", () => {
    rendre();
    const grille = screen.getByTestId("filtre-jour").closest(".grid");
    expect(grille).toHaveClass("grid-cols-1", "sm:grid-cols-3");
  });

  it("options : « Tous les jours », optgroups par phase, « Les équipes »", () => {
    rendre();
    expect(within(screen.getByTestId("filtre-jour")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Tous les jours",
      "Samedi",
      "Dimanche",
    ]);
    const groupe = screen.getByTestId("filtre-groupe");
    const optgroups = Array.from(groupe.querySelectorAll("optgroup"));
    expect(optgroups.map((g) => g.label)).toEqual(["Phase de poules", "Phase finale"]);
    expect(Array.from(optgroups[0].querySelectorAll("option")).map((o) => o.textContent)).toEqual([
      "Toute la phase Phase de poules",
      "Poule A",
      "Poule B",
    ]);
    expect(within(groupe).getAllByRole("option")[0]).toHaveTextContent("Toutes les phases");
    expect(within(screen.getByTestId("filtre-equipe")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Les équipes",
      "Brest",
      "Rennes",
    ]);
  });

  it("groupe d'options legacy (libellé null) : options à plat, sans optgroup", () => {
    rendre({ groupes: [{ libelle: null, options: [{ valeur: "poule:poule a", libelle: "Poule A" }] }] });
    const groupe = screen.getByTestId("filtre-groupe");
    expect(groupe.querySelectorAll("optgroup")).toHaveLength(0);
    expect(within(groupe).getByRole("option", { name: "Poule A" })).toHaveValue("poule:poule a");
  });

  it("sans jours ni groupes : seuls la recherche et le filtre équipe", () => {
    rendre({ jours: [], groupes: [] });
    expect(screen.queryByTestId("filtre-jour")).not.toBeInTheDocument();
    expect(screen.queryByTestId("filtre-groupe")).not.toBeInTheDocument();
    expect(screen.getByTestId("filtre-equipe")).toBeInTheDocument();
  });

  it("onChange : patch de la seule clé modifiée, valeur vide → null", () => {
    const { onChange } = rendre({ filtres: { jour: "J1" } });
    fireEvent.change(screen.getByTestId("filtre-jour"), { target: { value: "J2" } });
    expect(onChange).toHaveBeenLastCalledWith({ jour: "J2" });
    fireEvent.change(screen.getByTestId("filtre-jour"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ jour: null });
    fireEvent.change(screen.getByTestId("filtre-groupe"), { target: { value: "groupe:21" } });
    expect(onChange).toHaveBeenLastCalledWith({ groupe: "groupe:21" });
    fireEvent.change(screen.getByTestId("filtre-equipe"), { target: { value: "rennes" } });
    expect(onChange).toHaveBeenLastCalledWith({ equipe: "rennes" });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dim" } });
    expect(onChange).toHaveBeenLastCalledWith({ q: "dim" });
  });

  it("valeurs sélectionnées reflétées", () => {
    rendre({ filtres: { jour: "J2", groupe: "groupe:12", equipe: "brest", q: "x" } });
    expect(screen.getByTestId("filtre-jour")).toHaveValue("J2");
    expect(screen.getByTestId("filtre-groupe")).toHaveValue("groupe:12");
    expect(screen.getByTestId("filtre-equipe")).toHaveValue("brest");
    expect(screen.getByRole("searchbox")).toHaveValue("x");
  });

  it("« Effacer les filtres » : absent sans filtre, présent sinon, appelle onReset", () => {
    rendre({ filtres: { q: "   " } });
    expect(screen.queryByTestId("filtres-reset")).not.toBeInTheDocument();
  });

  it.each<Partial<Filtres>>([{ q: "rennes" }, { jour: "J1" }, { groupe: "groupe:11" }, { equipe: "brest" }])(
    "bouton d'effacement visible avec %o",
    (filtres) => {
      const { onReset } = rendre({ filtres });
      fireEvent.click(screen.getByTestId("filtres-reset"));
      expect(screen.getByTestId("filtres-reset")).toHaveTextContent("Effacer les filtres");
      expect(onReset).toHaveBeenCalledTimes(1);
    },
  );
});
