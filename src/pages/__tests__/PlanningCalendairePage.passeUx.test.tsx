import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { CreneauActivitePublic } from "../../api/tournoi";
import PlanningCalendairePage from "../PlanningCalendairePage";
import { creneauxLocaux } from "../../utils/__tests__/ficheEquipe.fixture";
import { MENTION_HORAIRE_INCERTAIN } from "../../utils/planningItems";

/**
 * Passe UX 2026-12-06, lot A (spec ux-planning-calendaire-et-timeline R1, R3) sur la
 * formule locale 2027. Axe J1 = 08:00–20:00 (720 min sur 1500 px, ≈ 2,08 px/min) :
 * un match de 27 min fait ≈ 56 px, un Challenge de 40 min ≈ 83 px.
 */

let creneaux: CreneauActivitePublic[] = [];

vi.mock("../../hooks/useStructureTournoi", async () => {
  const { structureLocale: s } = await import("../../utils/__tests__/ficheEquipe.fixture");
  const data = s();
  return { useStructureTournoi: () => ({ data, isLoading: false, isError: false }) };
});

vi.mock("../../hooks/useMatches", async () => {
  const { matchsLocaux: m } = await import("../../utils/__tests__/ficheEquipe.fixture");
  const data = m();
  return { useMatchesFiltered: () => ({ data, isLoading: false, isError: false }) };
});

vi.mock("../../hooks/useCreneauxActivitePublics", () => ({
  useCreneauxActivitePublics: () => ({ data: creneaux, isLoading: false, isError: false }),
}));

function renderPage(maintenant = "2027-05-27T08:00:00Z") {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(maintenant));
  return render(
    <MemoryRouter>
      <PlanningCalendairePage />
    </MemoryRouter>,
  );
}

const barres = () => screen.getAllByTestId("barre-calendrier");
const barre = (infobulle: string) => barres().find((b) => b.querySelector("title")?.textContent === infobulle)!;
const texteBarre = (b: HTMLElement) => b.querySelector("text")?.textContent ?? null;

beforeEach(() => {
  creneaux = creneauxLocaux();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PlanningCalendairePage — passe UX 2026-12-06", () => {
  it("chaque barre porte une infobulle native <title> au format « … · HH:mm–HH:mm »", () => {
    renderPage();

    expect(barres().length).toBeGreaterThan(0);
    for (const b of barres()) {
      expect(b.querySelector("title")?.textContent).toMatch(/\d{2}:\d{2}–\d{2}:\d{2}/);
    }
    expect(barre("Challenge · 10:10–10:50")).toBeDefined();
  });

  it("R3 — libellé selon la largeur : complet s'il tient, sinon court", () => {
    renderPage();

    // 40 min ≈ 83 px : « Challenge » tient.
    expect(texteBarre(barre("Challenge · 10:10–10:50"))).toBe("Challenge");
    // 27 min ≈ 56 px : « vs Paris » (52 px) tient, « vs Rennes » (57,5 px) non → « 5v5 ».
    expect(texteBarre(barre("Match 5v5 · 11:00–11:27 · vs Paris"))).toBe("vs Paris");
    expect(texteBarre(barre("Match 5v5 · 09:00–09:27 · vs Rennes"))).toBe("5v5");
  });

  it("R3 — au toucher : un clic ouvre l'infobulle, un 2e clic la referme", () => {
    renderPage();
    const b = barre("Challenge · 10:10–10:50");

    fireEvent.click(b);
    expect(screen.getByText("10:10–10:50", { selector: "div" })).toBeInTheDocument();

    fireEvent.click(b);
    expect(screen.queryByText("10:10–10:50", { selector: "div" })).not.toBeInTheDocument();
  });

  it("R3 — un clic dans la grille hors barre referme l'infobulle ouverte", () => {
    renderPage();
    fireEvent.click(barre("Challenge · 10:10–10:50"));
    expect(screen.getByText("10:10–10:50", { selector: "div" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("calendrier-defilement"));
    expect(screen.queryByText("10:10–10:50", { selector: "div" })).not.toBeInTheDocument();
  });

  it("une infobulle ouverte au toucher ne change pas au survol d'une autre barre", () => {
    renderPage();
    fireEvent.click(barre("Challenge · 10:10–10:50"));
    fireEvent.mouseEnter(barre("Match 5v5 · 11:00–11:27 · vs Paris"));

    expect(screen.getByText("10:10–10:50", { selector: "div" })).toBeInTheDocument();
    expect(screen.queryByText("11:00–11:27", { selector: "div" })).not.toBeInTheDocument();
  });

  it("survol : infobulle affichée puis retirée à la sortie", () => {
    renderPage();
    const b = barre("Match 5v5 · 11:00–11:27 · vs Paris");
    fireEvent.mouseEnter(b);
    expect(screen.getByText("11:00–11:27", { selector: "div" })).toBeInTheDocument();
    fireEvent.mouseLeave(b);
    expect(screen.queryByText("11:00–11:27", { selector: "div" })).not.toBeInTheDocument();
  });

  it("créneau à horaire incertain : barre marquée (data-incertain, contour pointillé) et mention dans l'infobulle", () => {
    creneaux = creneauxLocaux().map((c) => (c.id === 202 ? { ...c, horaireIncertain: true } : c));
    renderPage("2027-05-30T05:00:00Z");

    const incertaines = barres().filter((b) => b.getAttribute("data-incertain") === "true");
    expect(incertaines).toHaveLength(1);
    expect(incertaines[0].querySelector("title")?.textContent).toBe(
      `Repas · 11:20–12:05 · ${MENTION_HORAIRE_INCERTAIN}`,
    );
    expect(incertaines[0].querySelector("rect")).toHaveAttribute("stroke-dasharray", "3,2");
    expect(barres().filter((b) => !b.hasAttribute("data-incertain")).length).toBeGreaterThan(0);
  });

  it("R2 — teinte 5v5 commune (#059669) sur les barres de match", () => {
    renderPage();
    const rect = within(barre("Match 5v5 · 11:00–11:27 · vs Paris")).getByText(
      (_, el) => el?.tagName.toLowerCase() === "rect",
    );
    expect(rect).toHaveAttribute("fill", "#059669");
  });

  it("R1 — défilement initial : premier événement du jour − 15 min (09:00 → 08:45)", () => {
    renderPage();
    // (525 − 480) / 720 × 1500 = 93,75 px
    expect(screen.getByTestId("calendrier-defilement").scrollLeft).toBeCloseTo(93.75, 1);
  });

  it("R1 — pas de repositionnement au simple rerendu ; repositionné au changement de jour", () => {
    renderPage();
    const zone = screen.getByTestId("calendrier-defilement");
    zone.scrollLeft = 500;
    fireEvent.click(barre("Challenge · 10:10–10:50"));
    expect(zone.scrollLeft).toBe(500);

    fireEvent.click(screen.getByRole("button", { name: "Dimanche" }));
    // Dimanche : premier événement 08:00 → 07:45, borné au début de l'axe (08:00) → 0.
    expect(zone.scrollLeft).toBe(0);
  });
});
