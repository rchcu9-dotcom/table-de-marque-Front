import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import PlanningGanttChart from "../PlanningGanttChart";
import type { SimulationResult, ViolationPlanning } from "../../../api/planning";

function makeSimulation(overrides: Partial<SimulationResult> = {}): SimulationResult {
  return {
    id: "sim-1",
    editionId: 1,
    generatedAt: "2026-09-05T10:00:00.000Z",
    score: { penalty: 0, slack: 0 },
    violations: [],
    equipes: [
      { ref: "real:1", nom: "Les Aigles", fictive: false, equipeId: 1 },
      { ref: "real:2", nom: "Les Loups", fictive: false, equipeId: 2 },
    ],
    matches: [
      {
        numMatch: 1,
        jour: 1,
        matchCase: 1,
        equipe1Ref: "real:1",
        equipe1Nom: "Les Aigles",
        equipe2Ref: "real:2",
        equipe2Nom: "Les Loups",
        dateHeure: "2026-05-23T09:00:00.000Z",
        dureeMin: 27,
        is3v3: false,
        poule: "A",
        phase: "BRASSAGE",
      },
    ],
    activites: [
      {
        creneauId: 1,
        activiteId: 10,
        activiteLabel: "Repas",
        equipeRef: "real:1",
        equipeNom: "Les Aigles",
        debut: "2026-05-23T11:00:00.000Z",
        fin: "2026-05-23T11:40:00.000Z",
      },
    ],
    mode: { parametresParDefautUtilises: [], effectifComplete: false },
    ...overrides,
  };
}

describe("PlanningGanttChart", () => {
  it("affiche une ligne par équipe apparaissant dans les matchs ou activités", () => {
    render(<PlanningGanttChart simulation={makeSimulation()} />);
    expect(screen.getByText("Les Aigles")).toBeInTheDocument();
    expect(screen.getByText("Les Loups")).toBeInTheDocument();
  });

  it("différencie visuellement une équipe fictive (libellé et style italique)", () => {
    const simulation = makeSimulation({
      equipes: [{ ref: "fictive:1", nom: "Équipe 1", fictive: true, equipeId: null }],
      matches: [
        {
          numMatch: 1,
          jour: 1,
          matchCase: 1,
          equipe1Ref: "fictive:1",
          equipe1Nom: "Équipe 1",
          equipe2Ref: "fictive:2",
          equipe2Nom: "Équipe 2",
          dateHeure: "2026-05-23T09:00:00.000Z",
          dureeMin: 27,
          is3v3: false,
          poule: "A",
          phase: "BRASSAGE",
        },
      ],
      activites: [],
    });
    render(<PlanningGanttChart simulation={simulation} />);
    const label = screen.getByText("Équipe 1 (fictive)");
    expect(label).toBeInTheDocument();
    expect(label.getAttribute("font-style")).toBe("italic");
  });

  it("rend un graphique SVG accessible avec un rôle image", () => {
    render(<PlanningGanttChart simulation={makeSimulation()} />);
    expect(screen.getByRole("img", { name: "Gantt du planning simulé" })).toBeInTheDocument();
  });

  it("différencie visuellement un repas placeholder de qualification (libellé « à déterminer », jamais confondu avec une équipe fictive)", () => {
    const simulation = makeSimulation({
      equipes: [],
      matches: [],
      activites: [
        {
          creneauId: 1,
          activiteId: 10,
          activiteLabel: "Repas",
          equipeRef: "placeholder:poule-A-rang-1",
          equipeNom: "1er Poule A",
          debut: "2026-05-24T11:00:00.000Z",
          fin: "2026-05-24T11:40:00.000Z",
        },
      ],
    });
    render(<PlanningGanttChart simulation={simulation} />);

    const label = screen.getByText("1er Poule A (à déterminer)");
    expect(label).toBeInTheDocument();
    // Distinct du style "(fictive)" : jamais en italique, couleur différente.
    expect(label.getAttribute("font-style")).toBe("normal");
    expect(label.getAttribute("fill")).toBe("#fbbf24");
    expect(screen.queryByText("1er Poule A (fictive)")).not.toBeInTheDocument();
  });

  it("affiche le libellé placeholder (equipeNom) pour un repas sans match ce jour-là, jamais la ref technique brute", () => {
    const simulation = makeSimulation({
      equipes: [],
      matches: [],
      activites: [
        {
          creneauId: 1,
          activiteId: 10,
          activiteLabel: "Repas",
          equipeRef: "placeholder:poule-A-rang-1",
          equipeNom: "1er Poule A",
          debut: "2026-05-24T11:00:00.000Z",
          fin: "2026-05-24T11:40:00.000Z",
        },
      ],
    });
    render(<PlanningGanttChart simulation={simulation} />);

    expect(screen.queryByText(/placeholder:poule-A-rang-1/)).not.toBeInTheDocument();
  });

  it("reste générique pour une activité arbitraire du catalogue (au-delà de Repas/Challenge)", () => {
    const simulation = makeSimulation({
      matches: [],
      activites: [
        {
          creneauId: 1,
          activiteId: 99,
          activiteLabel: "Photo officielle",
          equipeRef: "real:1",
          equipeNom: "Les Aigles",
          debut: "2026-05-23T11:00:00.000Z",
          fin: "2026-05-23T11:40:00.000Z",
        },
      ],
    });
    render(<PlanningGanttChart simulation={simulation} />);

    expect(screen.getByText("Les Aigles")).toBeInTheDocument();
  });
});

describe("PlanningGanttChart — heure de début au survol", () => {
  const match = makeSimulation().matches[0];
  const repas = makeSimulation().activites[0];
  // Heures locales (sans « Z ») : le graphique raisonne dans le fuseau du navigateur.
  const sim = () =>
    makeSimulation({
      matches: [{ ...match, numMatch: 7, jour: 1, patinoire: 1, dateHeure: "2027-05-29T09:05:00" }],
      surfacages: [
        { numMatch: 8, jour: 1, patinoire: 1, debut: "2027-05-29T09:32:00", dureeMin: 20, motif: "BLOC" },
      ],
      activites: [{ ...repas, creneauId: 3, debut: "2027-05-29T11:20:00", fin: "2027-05-29T12:00:00" }],
    });

  it("match : l'infobulle de la ligne Glace et des deux lignes équipe indique l'heure de début", () => {
    const { container } = render(<PlanningGanttChart simulation={sim()} />);
    const titres = Array.from(container.querySelectorAll("rect[data-cle='m:7'] title")).map((t) => t.textContent);
    expect(titres).toEqual([
      "Match n°7 : Les Aigles – Les Loups\nDébut : 09:05",
      "Match vs Les Loups\nDébut : 09:05",
      "Match vs Les Aigles\nDébut : 09:05",
    ]);
  });

  it("activité : l'infobulle indique l'heure de début", () => {
    const { container } = render(<PlanningGanttChart simulation={sim()} />);
    expect(container.querySelector("rect[data-cle='a:3:real:1'] title")?.textContent).toBe("Repas\nDébut : 11:20");
  });

  it("surfaçage : infobulle inchangée, et le nom accessible « Ajuster … » ne contient pas l'heure", () => {
    const { container } = render(<PlanningGanttChart simulation={sim()} onAjuster={() => {}} />);
    const titres = Array.from(container.querySelectorAll("title")).map((t) => t.textContent);
    expect(titres).toContain("Surfaçage");
    expect(screen.getByRole("button", { name: "Ajuster Repas — Les Aigles" })).toBeInTheDocument();
  });

  it("match commencé après minuit : heure réelle (00:10), pas 24:10", () => {
    const { container } = render(
      <PlanningGanttChart
        simulation={makeSimulation({
          matches: [
            { ...match, numMatch: 1, jour: 1, patinoire: 1, dateHeure: "2027-05-29T22:00:00" },
            { ...match, numMatch: 2, jour: 1, patinoire: 1, dateHeure: "2027-05-30T00:10:00" },
          ],
          activites: [],
        })}
      />,
    );
    expect(container.querySelector("rect[data-cle='m:2'] title")?.textContent).toContain("Début : 00:10");
  });
});

describe("PlanningGanttChart — sélecteur de jour", () => {
  const match = makeSimulation().matches[0];
  const repas = makeSimulation().activites[0];
  // Heures locales (sans « Z ») : le graphique raisonne dans le fuseau du navigateur.
  const deuxJours = () =>
    makeSimulation({
      matches: [
        { ...match, numMatch: 1, jour: 1, patinoire: 1, dateHeure: "2027-05-29T09:00:00" },
        { ...match, numMatch: 2, jour: 2, patinoire: 1, dateHeure: "2027-05-30T08:00:00" },
      ],
      surfacages: [
        { numMatch: 3, jour: 2, patinoire: 1, debut: "2027-05-30T08:27:00", dureeMin: 20, motif: "BLOC" },
      ],
      activites: [
        { ...repas, creneauId: 1, debut: "2027-05-29T11:20:00", fin: "2027-05-29T12:00:00" },
        { ...repas, creneauId: 2, debut: "2027-05-30T11:20:00", fin: "2027-05-30T12:00:00" },
      ],
    });
  const titres = (container: HTMLElement) =>
    Array.from(container.querySelectorAll("title")).map((t) => t.textContent);

  it("affiche un bouton par jour et seulement le J1 au départ", () => {
    const { container } = render(<PlanningGanttChart simulation={deuxJours()} />);
    expect(screen.getByRole("button", { name: /J1/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /J2/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Glace J1 · P1")).toBeInTheDocument();
    expect(screen.queryByText("Glace J2 · P1")).not.toBeInTheDocument();
    // Un seul repas (celui du J1) : plus de superposition des deux jours.
    expect(titres(container).filter((t) => t?.startsWith("Repas\n"))).toHaveLength(1);
    expect(titres(container)).not.toContain("Surfaçage");
  });

  it("bascule sur le J2 : glace, matchs, surfaçage et repas du J2 uniquement", () => {
    const { container } = render(<PlanningGanttChart simulation={deuxJours()} />);
    fireEvent.click(screen.getByRole("button", { name: /J2/ }));
    expect(screen.getByRole("button", { name: /J2/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Glace J2 · P1")).toBeInTheDocument();
    expect(screen.queryByText("Glace J1 · P1")).not.toBeInTheDocument();
    expect(titres(container)).toContain("Match n°2 : Les Aigles – Les Loups\nDébut : 08:00");
    expect(titres(container).some((t) => t?.startsWith("Match n°1 "))).toBe(false);
    expect(titres(container)).toContain("Surfaçage");
    expect(titres(container).filter((t) => t?.startsWith("Repas\n"))).toHaveLength(1);
  });

  it("adapte l'axe horaire aux barres du jour affiché", () => {
    render(<PlanningGanttChart simulation={deuxJours()} />);
    // J1 : de 09:00 (1er match) à 12:00 (fin du repas).
    expect(screen.getByText("09:00")).toBeInTheDocument();
    expect(screen.queryByText("08:00")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /J2/ }));
    expect(screen.getByText("08:00")).toBeInTheDocument();
  });

  it("un match commencé après minuit reste au bout de l'axe du jour (24:xx), pas à 00:xx", () => {
    render(
      <PlanningGanttChart
        simulation={makeSimulation({
          matches: [
            { ...match, numMatch: 1, jour: 1, patinoire: 1, dateHeure: "2027-05-29T22:00:00" },
            { ...match, numMatch: 2, jour: 1, patinoire: 1, dateHeure: "2027-05-30T00:10:00" },
          ],
          activites: [],
        })}
      />,
    );
    expect(screen.getByText("25:00")).toBeInTheDocument();
    expect(screen.queryByText("00:00")).not.toBeInTheDocument();
    // Un seul jour : pas de sélecteur.
    expect(screen.queryByRole("group", { name: "Jour affiché" })).not.toBeInTheDocument();
  });
});

describe("PlanningGanttChart — lignes « Glace » (spec planning-ordonnancement-patinoire-et-surfacage)", () => {
  const match = makeSimulation().matches[0];

  it("une ligne par jour et par patinoire, en tête, avec les matchs numérotés et les surfaçages", () => {
    const { container } = render(
      <PlanningGanttChart
        simulation={makeSimulation({
          matches: [
            { ...match, numMatch: 1, patinoire: 1 },
            { ...match, numMatch: 2, patinoire: 2, dateHeure: "2026-05-23T09:00:00.000Z" },
          ],
          surfacages: [
            { numMatch: 3, jour: 1, patinoire: 1, debut: "2026-05-23T09:27:00.000Z", dureeMin: 20, motif: "BLOC" },
          ],
        })}
      />,
    );
    expect(screen.getByText("Glace J1 · P1")).toBeInTheDocument();
    expect(screen.getByText("Glace J1 · P2")).toBeInTheDocument();
    const libelles = Array.from(container.querySelectorAll("text[text-anchor='end']")).map((t) => t.textContent);
    expect(libelles.slice(0, 2)).toEqual(["Glace J1 · P1", "Glace J1 · P2"]);
    const titres = Array.from(container.querySelectorAll("title")).map((t) => t.textContent);
    expect(titres).toContain("Surfaçage");
    expect(titres.some((t) => t?.startsWith("Match n°1 : Les Aigles – Les Loups\nDébut : "))).toBe(true);
    expect(container.querySelectorAll("rect[fill='#64748b']")).toHaveLength(1);
  });

  it("simulation sans patinoire ni surfaçages (back plus ancien) : aucune ligne « Glace »", () => {
    render(<PlanningGanttChart simulation={makeSimulation()} />);
    expect(screen.queryByText(/^Glace /)).not.toBeInTheDocument();
  });
});

// ─── Spec planning-violations-3 (S10, S11, critères 4 et 5) ───────────────────

describe("PlanningGanttChart — violations reliées aux barres", () => {
  const match = makeSimulation().matches[0];
  const repas = makeSimulation().activites[0];
  const vide = { jour: 1, equipe: null, exigeMin: null, constateMin: null, manqueMin: null };

  const M1 = { kind: "match" as const, numMatch: 1, debut: "2027-05-29T09:00:00", fin: "2027-05-29T09:27:00", patinoire: 1 };
  const M2 = { kind: "match" as const, numMatch: 2, debut: "2027-05-30T08:00:00", fin: "2027-05-30T08:27:00", patinoire: 1 };
  const REPAS_J1 = {
    kind: "activite" as const,
    activiteId: 10,
    label: "Repas",
    creneauId: 1,
    equipeRef: "real:1",
    debut: "2027-05-29T09:20:00",
    fin: "2027-05-29T10:00:00",
  };
  const REPAS_J2 = {
    kind: "activite" as const,
    activiteId: 10,
    label: "Repas",
    creneauId: 2,
    equipeRef: "real:1",
    debut: "2027-05-30T11:20:00",
    fin: "2027-05-30T12:00:00",
  };
  const SURF_J2 = { kind: "surfacage" as const, jour: 2, patinoire: 1, debut: "2027-05-30T08:20:00", fin: "2027-05-30T08:40:00" };

  /** 1 avertissement le J1 (délai repas → match 1), 2 bloquantes le J2. */
  const DELAI_J1: ViolationPlanning = {
    ...vide,
    id: "DELAI:real:1:m:1+a:1:real:1",
    type: "DELAI",
    gravite: "avertissement",
    equipe: { ref: "real:1", nom: "Les Aigles" },
    elements: [M1, REPAS_J1],
    message: "Les Aigles — J1 : délai trop court",
  };
  const PATINOIRE_J2: ViolationPlanning = {
    ...vide,
    id: "PATINOIRE:-:m:2+s:2:1",
    type: "PATINOIRE",
    gravite: "bloquante",
    jour: 2,
    elements: [M2, SURF_J2],
    message: "Jour 2, patinoire 1 : match n°2 chevauche surfaçage de 08:20 (7 min)",
  };
  const CHEV_J2_SANS_JOUR: ViolationPlanning = {
    ...vide,
    id: "CHEVAUCHEMENT:real:2:a:2:real:1",
    type: "CHEVAUCHEMENT",
    gravite: "bloquante",
    jour: null,
    equipe: { ref: "real:1", nom: "Les Aigles" },
    elements: [REPAS_J2],
    message: "Les Aigles : repas J2",
  };

  const simulation = (violationsDetail?: ViolationPlanning[]) =>
    makeSimulation({
      matches: [
        { ...match, numMatch: 1, jour: 1, patinoire: 1, dateHeure: "2027-05-29T09:00:00" },
        { ...match, numMatch: 2, jour: 2, patinoire: 1, dateHeure: "2027-05-30T08:00:00" },
      ],
      surfacages: [{ numMatch: 3, jour: 2, patinoire: 1, debut: "2027-05-30T08:20:00", dureeMin: 20, motif: "BLOC" }],
      activites: [
        { ...repas, creneauId: 1, debut: "2027-05-29T09:20:00", fin: "2027-05-29T10:00:00" },
        { ...repas, creneauId: 2, debut: "2027-05-30T11:20:00", fin: "2027-05-30T12:00:00" },
      ],
      violations: violationsDetail?.map((v) => v.message) ?? [],
      violationsDetail,
    });
  const TOUTES = [DELAI_J1, PATINOIRE_J2, CHEV_J2_SANS_JOUR];
  const cles = (els: NodeListOf<Element>) => Array.from(els).map((e) => e.getAttribute("data-cle"));

  let scrollIntoView: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: scrollIntoView, configurable: true, writable: true });
  });
  afterEach(() => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("marqueur ambre sur les barres d'un avertissement : les 3 barres du match (glace + 2 équipes) et le repas", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation(TOUTES)} />);
    const marquees = container.querySelectorAll("rect[data-violation]");
    expect(cles(marquees).sort()).toEqual(["a:1:real:1", "m:1", "m:1", "m:1"]);
    marquees.forEach((r) => expect(r).toHaveAttribute("data-violation", "avertissement"));
    const pastilles = container.querySelectorAll("circle[data-marqueur]");
    expect(pastilles).toHaveLength(4);
    pastilles.forEach((c) => expect(c).toHaveAttribute("fill", "#f59e0b"));
  });

  it("marqueur rouge sur les barres d'une violation bloquante (J2)", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation(TOUTES)} />);
    fireEvent.click(screen.getByRole("button", { name: /J2/ }));
    const marquees = container.querySelectorAll("rect[data-violation='bloquante']");
    expect(cles(marquees).sort()).toEqual(["a:2:real:1", "m:2", "m:2", "m:2", "s:2:1:" + new Date("2027-05-30T08:20:00").toISOString()]);
    container
      .querySelectorAll("circle[data-marqueur]")
      .forEach((c) => expect(c).toHaveAttribute("fill", "#ef4444"));
  });

  it("une barre concernée par une bloquante et un avertissement porte le marqueur rouge", () => {
    const bloquanteSurM1: ViolationPlanning = {
      ...vide,
      id: "HORS",
      type: "CHEVAUCHEMENT",
      gravite: "bloquante",
      elements: [M1],
      message: "bloquante sur m1",
    };
    const { container } = render(<PlanningGanttChart simulation={simulation([DELAI_J1, bloquanteSurM1])} />);
    container.querySelectorAll("rect[data-cle='m:1']").forEach((r) => expect(r).toHaveAttribute("data-violation", "bloquante"));
    expect(container.querySelector("rect[data-cle='a:1:real:1']")).toHaveAttribute("data-violation", "avertissement");
  });

  it("infobulle : libellé de la barre puis une ligne « ⚠ message » par violation", () => {
    const autre: ViolationPlanning = { ...DELAI_J1, id: "autre", message: "Seconde violation" };
    const { container } = render(<PlanningGanttChart simulation={simulation([DELAI_J1, autre])} />);
    const repasJ1 = container.querySelector("rect[data-cle='a:1:real:1']")!;
    expect(repasJ1.querySelector("title")?.textContent).toBe(
      "Repas\nDébut : 09:20\n⚠ Les Aigles — J1 : délai trop court\n⚠ Seconde violation",
    );
  });

  it("sans violationsDetail (back plus ancien) : aucun marqueur, infobulles inchangées", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation(undefined)} />);
    expect(container.querySelectorAll("[data-violation]")).toHaveLength(0);
    expect(container.querySelectorAll("circle[data-marqueur]")).toHaveLength(0);
    expect(container.querySelector("rect[data-cle='a:1:real:1'] title")?.textContent).toBe("Repas\nDébut : 09:20");
  });

  it("sélection : bascule sur le jour de la violation et surligne exactement ses barres, le reste atténué", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation(TOUTES)} selection={PATINOIRE_J2} />);
    expect(screen.getByRole("button", { name: /J2/ })).toHaveAttribute("aria-pressed", "true");
    const surlignees = container.querySelectorAll("rect[data-surbrillance='true']");
    // Match 2 : barre de glace et barres des deux équipes ; surfaçage : glace.
    expect(cles(surlignees).sort()).toEqual(["m:2", "m:2", "m:2", "s:2:1:" + new Date("2027-05-30T08:20:00").toISOString()]);
    surlignees.forEach((r) => {
      expect(r).toHaveAttribute("stroke", "#fff");
      expect(r).toHaveAttribute("stroke-width", "3");
    });
    const autres = Array.from(container.querySelectorAll("rect[data-cle]")).filter(
      (r) => !r.hasAttribute("data-surbrillance"),
    );
    expect(autres.length).toBeGreaterThan(0);
    autres.forEach((r) => expect(r).toHaveAttribute("opacity", "0.3"));
  });

  it("sans sélection : ni surbrillance ni atténuation", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation(TOUTES)} />);
    expect(container.querySelectorAll("[data-surbrillance]")).toHaveLength(0);
    container.querySelectorAll("rect[data-cle]").forEach((r) => expect(r).toHaveAttribute("opacity", "1"));
  });

  it("jour null : jour déduit du premier élément (repas du J2)", () => {
    render(<PlanningGanttChart simulation={simulation(TOUTES)} selection={CHEV_J2_SANS_JOUR} />);
    expect(screen.getByRole("button", { name: /J2/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("le sélecteur de jour reste libre après une sélection ; une nouvelle sélection rebascule", () => {
    const sim = simulation(TOUTES);
    const { rerender } = render(<PlanningGanttChart simulation={sim} selection={PATINOIRE_J2} />);
    fireEvent.click(screen.getByRole("button", { name: /J1/ }));
    expect(screen.getByRole("button", { name: /J1/ })).toHaveAttribute("aria-pressed", "true");

    rerender(<PlanningGanttChart simulation={sim} selection={PATINOIRE_J2} />);
    expect(screen.getByRole("button", { name: /J1/ })).toHaveAttribute("aria-pressed", "true");

    rerender(<PlanningGanttChart simulation={sim} selection={CHEV_J2_SANS_JOUR} />);
    expect(screen.getByRole("button", { name: /J2/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("désélection : plus de surbrillance, le jour affiché est conservé", () => {
    const sim = simulation(TOUTES);
    const { container, rerender } = render(<PlanningGanttChart simulation={sim} selection={PATINOIRE_J2} />);
    rerender(<PlanningGanttChart simulation={sim} selection={null} />);
    expect(container.querySelectorAll("[data-surbrillance]")).toHaveLength(0);
    expect(screen.getByRole("button", { name: /J2/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("défile jusqu'à la ligne de l'équipe de la violation", () => {
    render(<PlanningGanttChart simulation={simulation(TOUTES)} selection={DELAI_J1} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
    expect((scrollIntoView.mock.contexts[0] as Element).getAttribute("data-ligne")).toBe("real:1");
  });

  it("sans équipe : défile jusqu'à la première ligne portant une barre concernée (glace)", () => {
    render(<PlanningGanttChart simulation={simulation(TOUTES)} selection={PATINOIRE_J2} />);
    expect((scrollIntoView.mock.contexts[0] as Element).getAttribute("data-ligne")).toBe("glace:2:1");
  });

  it("scrollIntoView absent (jsdom) : aucune erreur", () => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    expect(() =>
      render(<PlanningGanttChart simulation={simulation(TOUTES)} selection={DELAI_J1} />),
    ).not.toThrow();
  });
});

// ─── Spec planning-violations-4 (J14) : barres ajustables ─────────────────────

describe("PlanningGanttChart — ajustement depuis une barre", () => {
  const match = makeSimulation().matches[0];
  const simulation = () =>
    makeSimulation({
      matches: [{ ...match, numMatch: 7, patinoire: 1 }],
      surfacages: [{ numMatch: 8, jour: 1, patinoire: 1, debut: "2026-05-23T09:27:00.000Z", dureeMin: 20, motif: "BLOC" }],
    });

  it("sans onAjuster : barres inertes (rendu de la feature 3)", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation()} />);
    expect(container.querySelectorAll("[data-ajustable]")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /^Ajuster / })).not.toBeInTheDocument();
  });

  it("avec onAjuster : match (glace + 2 équipes) et activité ajustables, jamais le surfaçage", () => {
    const { container } = render(<PlanningGanttChart simulation={simulation()} onAjuster={vi.fn()} />);
    const ajustables = Array.from(container.querySelectorAll("rect[data-ajustable='true']"));
    expect(ajustables.map((r) => r.getAttribute("data-cle")).sort()).toEqual(["a:1:real:1", "m:7", "m:7", "m:7"]);
    ajustables.forEach((r) => {
      expect(r).toHaveAttribute("role", "button");
      expect(r).toHaveAttribute("tabindex", "0");
    });
    const surfacage = container.querySelector("rect[data-cle^='s:']")!;
    expect(surfacage).not.toHaveAttribute("role");
    expect(surfacage).not.toHaveAttribute("data-ajustable");
  });

  it("noms accessibles « Ajuster Match n°7 — A / B » et « Ajuster Repas — équipe »", () => {
    render(<PlanningGanttChart simulation={simulation()} onAjuster={vi.fn()} />);
    expect(screen.getAllByRole("button", { name: "Ajuster Match n°7 — Les Aigles / Les Loups" })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Ajuster Repas — Les Aigles" })).toBeInTheDocument();
  });

  it("clic sur une barre de match ou d'activité : onAjuster(cible)", () => {
    const onAjuster = vi.fn();
    render(<PlanningGanttChart simulation={simulation()} onAjuster={onAjuster} />);

    fireEvent.click(screen.getAllByRole("button", { name: /Ajuster Match n°7/ })[1]);
    fireEvent.click(screen.getByRole("button", { name: "Ajuster Repas — Les Aigles" }));

    expect(onAjuster.mock.calls).toEqual([
      [{ kind: "match", numMatch: 7 }],
      [{ kind: "activite", creneauId: 1, equipeRef: "real:1" }],
    ]);
  });

  it("clavier : Entrée et Espace ouvrent l'ajustement, les autres touches non", () => {
    const onAjuster = vi.fn();
    render(<PlanningGanttChart simulation={simulation()} onAjuster={onAjuster} />);
    const repas = screen.getByRole("button", { name: "Ajuster Repas — Les Aigles" });

    fireEvent.keyDown(repas, { key: "Enter" });
    fireEvent.keyDown(repas, { key: " " });
    fireEvent.keyDown(repas, { key: "a" });

    expect(onAjuster).toHaveBeenCalledTimes(2);
  });

  it("une barre ajustable garde marqueur et surbrillance de la feature 3", () => {
    const violation = {
      id: "HORS:-:m:7:debut",
      type: "HORS_HORAIRES" as const,
      gravite: "avertissement" as const,
      jour: 1,
      equipe: null,
      elements: [{ kind: "match" as const, numMatch: 7, debut: match.dateHeure, fin: match.dateHeure, patinoire: 1 }],
      exigeMin: null,
      constateMin: null,
      manqueMin: 10,
      message: "hors horaires",
    };
    const { container } = render(
      <PlanningGanttChart
        simulation={{ ...simulation(), violations: ["hors horaires"], violationsDetail: [violation] }}
        selection={violation}
        onAjuster={vi.fn()}
      />,
    );
    const barres = container.querySelectorAll("rect[data-cle='m:7']");
    barres.forEach((r) => {
      expect(r).toHaveAttribute("data-ajustable", "true");
      expect(r).toHaveAttribute("data-violation", "avertissement");
      expect(r).toHaveAttribute("data-surbrillance", "true");
    });
  });
});
