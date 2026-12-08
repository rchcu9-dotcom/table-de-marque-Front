import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TournamentTimelinePage from "../TournamentTimelinePage";
import type { Match } from "../../api/match";
import type { StructureTournoi } from "../../api/tournoi";
import { jour, structure } from "../../utils/__tests__/tournoi5v5.fixture";

import type { CreneauActivitePublic } from "../../api/tournoi";
import { creneauxLocaux, matchsLocaux, structureLocale } from "../../utils/__tests__/ficheEquipe.fixture";

let matches: Match[] | undefined = [];
let matchsEnChargement = false;
let mockStructure: StructureTournoi | undefined;
let creneaux: CreneauActivitePublic[] = [];
let equipeSuivie: { id: string; name: string } | null = null;

vi.mock("../../hooks/useMatches", () => ({
  useMatches: () => ({ data: matches, isLoading: matchsEnChargement, isError: false }),
}));

vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => ({ data: mockStructure, isLoading: false, isError: false }),
}));

vi.mock("../../hooks/useCreneauxActivitePublics", () => ({
  useCreneauxActivitePublics: () => ({ data: creneaux, isLoading: false, isError: false }),
}));

vi.mock("../../providers/SelectedTeamProvider", () => ({
  useSelectedTeam: () => ({ selectedTeam: equipeSuivie }),
}));

/** Formule locale 2027 (spec ux-dates-heures-multi-jours, §1). */
const STRUCTURE_LOCALE = structure({
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
});

const MATCHS_LOCAUX: Match[] = [
  { id: "s", date: "2027-05-29T07:00:00.000Z", teamA: "Champigny", teamB: "La Roche", status: "planned", scoreA: null, scoreB: null, jour: "J1" },
  { id: "d", date: "2027-05-30T06:00:00.000Z", teamA: "Rennes", teamB: "Paris", status: "planned", scoreA: null, scoreB: null, jour: "J2" },
];

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  mockStructure = undefined;
  creneaux = [];
  equipeSuivie = null;
  matchsEnChargement = false;
  matches = [
    {
      id: "1",
      date: "2026-05-23T09:00:00.000Z",
      teamA: "Rennes",
      teamB: "Dammarie",
      status: "planned",
      scoreA: null,
      scoreB: null,
      jour: "J1",
    },
  ];
});

afterEach(() => {
  vi.useRealTimers();
});

function renderPage(maintenant?: string) {
  if (maintenant) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(maintenant));
  }
  return render(
    <MemoryRouter>
      <TournamentTimelinePage />
    </MemoryRouter>,
  );
}

const onglets = () => screen.getAllByTestId(/^timeline-onglet-/).map((b) => b.textContent);
const ongletActif = () => screen.getAllByTestId(/^timeline-onglet-/).find((b) => b.getAttribute("aria-pressed") === "true");

describe("TournamentTimelinePage", () => {
  it("affiche le fil d'ariane Accueil > Planning > Timeline en direct", () => {
    renderPage();

    expect(screen.getByText("Accueil")).toBeInTheDocument();
    expect(screen.getByText("Planning")).toBeInTheDocument();
    expect(screen.getByText("Timeline en direct")).toBeInTheDocument();
  });

  it("affiche le match du jour actif", () => {
    renderPage();

    expect(screen.getByText("Rennes")).toBeInTheDocument();
    expect(screen.getByText("Dammarie")).toBeInTheDocument();
  });

  it("sans structure : onglets = codes jour des matchs, aucune date codée en dur", () => {
    renderPage();

    expect(onglets()).toEqual(["J1"]);
    expect(screen.queryByText(/23\/05|24\/05|25\/05/)).not.toBeInTheDocument();
  });
});

describe("TournamentTimelinePage — jours construits depuis la structure (spec ux-dates-heures-multi-jours)", () => {
  beforeEach(() => {
    mockStructure = STRUCTURE_LOCALE;
    matches = MATCHS_LOCAUX;
  });

  it("CA1 — formule locale : onglets « Sam. 29/05 » et « Dim. 30/05 »", () => {
    renderPage("2027-05-29T08:00:00Z");

    expect(onglets()).toEqual(["Sam. 29/05", "Dim. 30/05"]);
    expect(screen.queryByText(/Sam 23\/05|Dim 24\/05|Lun 25\/05/)).not.toBeInTheDocument();
  });

  it("CA1 — changer structure.jours change les onglets", () => {
    mockStructure = structure({
      jours: [
        jour("J1", 1, "2028-06-03", "Samedi"),
        jour("J2", 2, "2028-06-04", "Dimanche"),
        jour("J3", 3, "2028-06-05", "Lundi"),
      ],
    });
    renderPage("2028-06-03T08:00:00Z");

    expect(onglets()).toEqual(["Sam. 03/06", "Dim. 04/06", "Lun. 05/06"]);
  });

  it("R4 — le dimanche du tournoi, l'onglet dimanche est actif et ses matchs affichés", () => {
    renderPage("2027-05-30T08:00:00Z");

    expect(ongletActif()).toHaveTextContent("Dim. 30/05");
    expect(screen.getByText("Paris")).toBeInTheDocument();
    expect(screen.queryByText("La Roche")).not.toBeInTheDocument();
  });

  it("R4 — avant le tournoi (6 décembre) : premier jour", () => {
    renderPage("2026-12-06T10:00:00Z");

    expect(ongletActif()).toHaveTextContent("Sam. 29/05");
  });

  it("R4 — après le tournoi : dernier jour", () => {
    renderPage("2027-06-10T10:00:00Z");

    expect(ongletActif()).toHaveTextContent("Dim. 30/05");
  });

  it("un clic sur un onglet change de jour ; heures en HH:mm Paris, sans secondes", () => {
    renderPage("2027-05-30T08:00:00Z");

    fireEvent.click(screen.getByTestId("timeline-onglet-J1"));

    expect(ongletActif()).toHaveTextContent("Sam. 29/05");
    expect(screen.getByText("La Roche")).toBeInTheDocument();
    expect(screen.getByText("09:00")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d{2}:\d{2}:\d{2}/);
  });
});

/**
 * Passe UX 2026-12-06, lot A5 (spec ux-planning-calendaire-et-timeline R4) : la timeline
 * montre aussi les créneaux d'activité, filtre de type partagé avec /planning, phase
 * affichée seulement à son changement. Formule locale : ficheEquipe.fixture.
 */
describe("TournamentTimelinePage — activités, badges et phases (passe UX 2026-12-06)", () => {
  const AVANT = "2027-05-27T08:00:00Z";
  const cartes = () => screen.queryAllByTestId("carte-activite");
  const libellesCartes = () => cartes().map((c) => c.textContent ?? "");
  const badge = (nom: string) => within(screen.getByTestId("badges-type-planning")).getByRole("button", { name: nom });
  const heures = () =>
    screen.getAllByText(/^\d{2}:\d{2}$/).filter((e) => e.tagName === "SPAN").map((e) => e.textContent);

  beforeEach(() => {
    mockStructure = structureLocale();
    matches = matchsLocaux();
    creneaux = creneauxLocaux();
  });

  it("CA3 — samedi : Challenge et Repas apparaissent, intercalés par heure entre les matchs", () => {
    renderPage(AVANT);

    expect(libellesCartes()).toHaveLength(3);
    expect(libellesCartes()[0]).toContain("Challenge");
    // Matchs 09:00, 10:00, 11:00, 14:00 ; Challenge 10:10, Repas Rennes 12:00, Repas Champigny 12:40.
    expect(heures()).toEqual(["09:00", "10:00", "10:10", "11:00", "12:00", "12:40", "14:00"]);
    // Le repas du dimanche n'est pas sur l'onglet samedi.
    expect(screen.queryByText("11:20–12:05")).not.toBeInTheDocument();
  });

  it("dans un même créneau, les matchs passent avant les activités", () => {
    creneaux = [{ ...creneauxLocaux()[0], debut: "2027-05-29T07:00:00+00:00", fin: "2027-05-29T07:40:00+00:00" }];
    renderPage(AVANT);

    const carte = cartes()[0];
    // Premier « Rennes » = match Champigny–Rennes de 09:00 (Paris), même créneau que l'activité.
    const match = screen.getAllByText("Rennes", { selector: "span" })[0];
    expect(cartes()).toHaveLength(1);
    const creneau = carte.closest(".mb-6") as HTMLElement;
    expect(within(creneau).getByText("09:00")).toBeInTheDocument();
    expect(creneau.contains(match)).toBe(true);
    expect(match.compareDocumentPosition(carte) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("filtre de type : badges 5v5 / Challenge / Repas tous actifs par défaut, un clic masque le type", () => {
    renderPage(AVANT);

    for (const nom of ["5v5", "Challenge", "Repas"]) expect(badge(nom)).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(badge("Repas"));
    expect(badge("Repas")).toHaveAttribute("aria-pressed", "false");
    expect(libellesCartes()).toHaveLength(1);
    expect(libellesCartes()[0]).toContain("Challenge");

    fireEvent.click(badge("5v5"));
    expect(screen.queryByText("Lyon")).not.toBeInTheDocument();
    expect(libellesCartes()).toHaveLength(1);
  });

  it("R4 — samedi (brassage seul) : une seule étiquette de phase « Brassage »", () => {
    renderPage(AVANT);

    expect(screen.getAllByTestId("timeline-phase").map((e) => e.textContent)).toEqual(["Brassage"]);
  });

  it("R4 — dimanche : « Brassage » puis « Phases finales », chacune une fois", () => {
    renderPage("2027-05-30T05:00:00Z");

    expect(screen.getAllByTestId("timeline-phase").map((e) => e.textContent)).toEqual(["Brassage", "Phases finales"]);
  });

  it("équipe suivie : seules ses activités restent, tous les matchs restent affichés", () => {
    equipeSuivie = { id: "Champigny", name: "Champigny" };
    renderPage(AVANT);

    expect(libellesCartes()).toHaveLength(2);
    expect(libellesCartes().every((t) => t.includes("Champigny"))).toBe(true);
    expect(screen.getByText("Lyon")).toBeInTheDocument();
  });

  it("jour sans élément : « Aucun élément ce jour-là. »", () => {
    matches = [];
    creneaux = [];
    renderPage(AVANT);

    expect(screen.getByTestId("timeline-vide")).toHaveTextContent("Aucun élément ce jour-là.");
  });

  it("matchs en chargement : « Chargement du planning… »", () => {
    matches = undefined;
    matchsEnChargement = true;
    creneaux = [];
    renderPage(AVANT);

    expect(screen.getByTestId("timeline-vide")).toHaveTextContent("Chargement du planning…");
  });

  it("badge du type de match : teinte commune 5v5 (bg-emerald-600)", () => {
    renderPage(AVANT);

    const pastilles = screen.getAllByText("5v5", { selector: "span" });
    expect(pastilles.length).toBeGreaterThan(0);
    expect(pastilles.every((p) => p.className.includes("bg-emerald-600"))).toBe(true);
  });
});
