import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import type { PresentationGroupe } from "../../api/presentation";
import type { StructureTournoi } from "../../api/tournoi";
import {
  buildTournoiInfosGroupes,
  EDITION_COMPLETE,
  makeArticle,
  makeGroupe,
} from "../../../tests/fixtures/tournoiInfos.fixture";
import {
  structure2027,
  structureNonPubliee,
} from "../../utils/__tests__/infosFormule.fixture";

/**
 * Spec ux-infos-coherence-avec-formule R1 / R3 / CA1 (Arch D2-D3) : bloc « Programme »
 * généré depuis la structure, en tête de /tournoi/infos et du premier chapitre de la
 * présentation ; jetons de la structure résolus dans le texte.
 */

type Etat<T> = { data: T | undefined; isLoading: boolean; isError: boolean };

let mockPresentation: Etat<PresentationGroupe[]>;
let mockStructure: Etat<StructureTournoi>;

vi.mock("../../hooks/usePresentation", () => ({
  usePresentation: () => mockPresentation,
}));
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => mockStructure,
}));
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({ edition: EDITION_COMPLETE }),
}));
vi.mock("../../config/presentationStaticInfo", () => ({
  getPresentationStaticInfo: () => ({
    ville: "Rennes",
    lieu: "Le Blizz",
    clubNom: "RCHC",
    fraisCaution: "",
    formatMatch: "",
  }),
  getPresentationLieuUrl: () => "",
}));

let TournoiInfosPage: typeof import("../TournoiInfosPage").default;
let PresentationTournoiPage: typeof import("../PresentationTournoiPage").default;

beforeEach(async () => {
  vi.resetModules();
  mockPresentation = {
    data: buildTournoiInfosGroupes(),
    isLoading: false,
    isError: false,
  };
  mockStructure = { data: structure2027(), isLoading: false, isError: false };
  ({ default: TournoiInfosPage } = await import("../TournoiInfosPage"));
  ({ default: PresentationTournoiPage } =
    await import("../PresentationTournoiPage"));
});

function renderInfos(url = "/tournoi/infos") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/tournoi/infos" element={<TournoiInfosPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderPresentation() {
  return render(
    <MemoryRouter>
      <PresentationTournoiPage />
    </MemoryRouter>,
  );
}

describe("/tournoi/infos — bloc Programme (R1)", () => {
  it("CA1 : jours et horaires tirés de la structure", () => {
    renderInfos();
    const bloc = screen.getByTestId("programme-tournoi");
    expect(
      within(bloc).getByRole("heading", { level: 2, name: "Programme" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("programme-jours")).toHaveTextContent(
      "Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00",
    );
    expect(bloc).toHaveAccessibleName("Programme");
  });

  it("lignes compétitions, phases, activités, matchs garantis", () => {
    renderInfos();
    expect(
      screen.getByTestId("programme-ligne-competition-5v5"),
    ).toHaveTextContent("Matchs de 13 min (finales 15 min) — samedi, dimanche");
    expect(screen.getByTestId("programme-ligne-phases")).toHaveTextContent(
      "Brassage : samedi · Phases finales : dimanche",
    );
    expect(screen.getByTestId("programme-ligne-activites")).toHaveTextContent(
      "Challenge : samedi",
    );
    expect(
      screen.getByTestId("programme-ligne-matchs-par-equipe"),
    ).toHaveTextContent("6 à 7 matchs garantis");
  });

  it("placé entre l'en-tête et le premier chapitre", () => {
    const { container } = renderInfos();
    const page = screen.getByTestId("tournoi-infos-page");
    const enfants = Array.from(page.children);
    const iBloc = enfants.indexOf(screen.getByTestId("programme-tournoi"));
    expect(iBloc).toBe(1);
    expect(enfants[0].tagName).toBe("HEADER");
    expect(
      container.querySelector(".programme-tournoi--document"),
    ).not.toBeNull();
  });

  it("version anglaise via ?lang=en", () => {
    renderInfos("/tournoi/infos?lang=en");
    expect(
      screen.getByRole("heading", { level: 2, name: "Schedule" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("programme-jours")).toHaveTextContent(
      "Saturday 29 May 09:00–21:35 · Sunday 30 May 08:00–17:00",
    );
  });

  it("bascule de langue : le programme suit", () => {
    renderInfos();
    fireEvent.click(screen.getByTestId("presentation-language-en"));
    expect(screen.getByTestId("programme-jours")).toHaveTextContent(
      "Saturday 29 May",
    );
  });

  it("planning non publié : jours seuls", () => {
    mockStructure = {
      data: structureNonPubliee(),
      isLoading: false,
      isError: false,
    };
    renderInfos();
    expect(screen.getByTestId("programme-jours")).toBeInTheDocument();
    expect(screen.queryByTestId(/^programme-ligne-/)).not.toBeInTheDocument();
  });

  it("structure en chargement, en erreur ou sans jour : pas de bloc, le reste de la page inchangé", () => {
    for (const etat of [
      { data: undefined, isLoading: true, isError: false },
      { data: undefined, isLoading: false, isError: true },
      { data: structure2027({ jours: [] }), isLoading: false, isError: false },
    ]) {
      mockStructure = etat;
      const { unmount } = renderInfos();
      expect(screen.queryByTestId("programme-tournoi")).not.toBeInTheDocument();
      expect(
        screen.getAllByRole("heading", { level: 2 }).length,
      ).toBeGreaterThan(0);
      unmount();
    }
  });

  it("affiché même si les articles sont en erreur", () => {
    mockPresentation = { data: undefined, isLoading: false, isError: true };
    renderInfos();
    expect(screen.getByTestId("tournoi-infos-error")).toBeInTheDocument();
    expect(screen.getByTestId("programme-tournoi")).toBeInTheDocument();
  });

  it("R3 : jetons de la structure résolus dans le texte des articles", () => {
    mockPresentation = {
      data: [
        makeGroupe("Présentation", [
          makeArticle({
            titre: "Horaires",
            description:
              "Le {{jour1.date}} de {{jour1.heureDebut}} à {{jour1.heureFin}} ; {{nbMatchsMin}} à {{nbMatchsMax}} matchs par équipe.",
          }),
        ]),
      ],
      isLoading: false,
      isError: false,
    };
    renderInfos();
    expect(
      screen.getByText(
        "Le samedi 29 mai de 09:00 à 21:35 ; 6 à 7 matchs par équipe.",
      ),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("{{");
  });

  it("R3 : jeton sans valeur (structure absente) laissé brut, sans planter", () => {
    mockStructure = { data: undefined, isLoading: false, isError: true };
    mockPresentation = {
      data: [
        makeGroupe("Présentation", [
          makeArticle({
            titre: "Horaires",
            description: "Fin à {{jour1.heureFin}}.",
          }),
        ]),
      ],
      isLoading: false,
      isError: false,
    };
    renderInfos();
    expect(screen.getByText("Fin à {{jour1.heureFin}}.")).toBeInTheDocument();
  });
});

describe("Présentation plein écran — bloc Programme (R1)", () => {
  it("affiché une seule fois, dans le premier chapitre", () => {
    renderPresentation();
    const blocs = screen.getAllByTestId("programme-tournoi");
    expect(blocs).toHaveLength(1);
    const premier = screen.getByTestId(
      `presentation-chapter-${mockPresentation.data![0].nom}`,
    );
    expect(premier).toContainElement(blocs[0]);
    expect(blocs[0]).toHaveClass("programme-tournoi--presentation");
    expect(screen.getByTestId("programme-jours")).toHaveTextContent(
      "Samedi 29 mai 09:00–21:35 · Dimanche 30 mai 08:00–17:00",
    );
  });

  it("suit la langue choisie", () => {
    renderPresentation();
    fireEvent.click(screen.getByTestId("presentation-language-en"));
    expect(screen.getByTestId("programme-jours")).toHaveTextContent(
      "Saturday 29 May 09:00–21:35",
    );
  });

  it("sans structure : aucun bloc, chapitres inchangés", () => {
    mockStructure = { data: undefined, isLoading: false, isError: true };
    renderPresentation();
    expect(screen.queryByTestId("programme-tournoi")).not.toBeInTheDocument();
    expect(screen.getByTestId("presentation-page")).toBeInTheDocument();
  });

  it("R3 : jetons de la structure résolus dans les sous-thèmes", () => {
    mockPresentation = {
      data: [
        makeGroupe("Présentation", [
          makeArticle({
            titre: "Horaires",
            description: "Fin du samedi à {{jour1.heureFin}}.",
          }),
        ]),
      ],
      isLoading: false,
      isError: false,
    };
    renderPresentation();
    expect(
      screen.getAllByText(/Fin du samedi à 21:35\./).length,
    ).toBeGreaterThan(0);
  });
});
