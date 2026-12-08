import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SiCompetition from "../SiCompetition";
import type { StructureTournoi } from "../../../api/tournoi";
import { structure, structureGraphe } from "../../../utils/__tests__/tournoi5v5.fixture";
import { structure2026Complete } from "../../../utils/__tests__/structure2026.fixture";

/** Spec ux-pages-et-liens-selon-formule R1 (Arch A2) : garde de route générique. */

let mockResultat: { data: StructureTournoi | undefined; isLoading: boolean; isError: boolean };

vi.mock("../../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => mockResultat,
}));

function renderGarde(type: "5v5" | "3v3" | "challenge") {
  return render(
    <MemoryRouter>
      <SiCompetition type={type}>
        <div data-testid="page-protegee">Contenu</div>
      </SiCompetition>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockResultat = { data: undefined, isLoading: false, isError: false };
});

describe("SiCompetition", () => {
  it("structure en chargement → enfants rendus (pas d'écran blanc)", () => {
    mockResultat = { data: undefined, isLoading: true, isError: false };
    renderGarde("3v3");
    expect(screen.getByTestId("page-protegee")).toBeInTheDocument();
    expect(screen.queryByTestId("competition-absente")).not.toBeInTheDocument();
  });

  it("erreur de chargement → enfants rendus", () => {
    mockResultat = { data: undefined, isLoading: false, isError: true };
    renderGarde("challenge");
    expect(screen.getByTestId("page-protegee")).toBeInTheDocument();
  });

  it.each(["5v5", "3v3", "challenge"] as const)("contenu %s présent → enfants rendus", (type) => {
    mockResultat = { data: structure2026Complete(), isLoading: false, isError: false };
    renderGarde(type);
    expect(screen.getByTestId("page-protegee")).toBeInTheDocument();
    expect(screen.queryByTestId("competition-absente")).not.toBeInTheDocument();
  });

  it("3v3 absent → « Pas de tournoi 3v3 dans cette édition » + lien planning", () => {
    mockResultat = { data: structureGraphe(), isLoading: false, isError: false };
    renderGarde("3v3");
    const etat = screen.getByTestId("competition-absente");
    expect(etat).toHaveTextContent("Pas de tournoi 3v3 dans cette édition");
    expect(screen.getByRole("link", { name: "Voir le planning" })).toHaveAttribute("href", "/planning");
    expect(screen.queryByTestId("page-protegee")).not.toBeInTheDocument();
  });

  it("5v5 absent → « Pas de tournoi 5v5 dans cette édition »", () => {
    mockResultat = { data: structure({ competitions: [] }), isLoading: false, isError: false };
    renderGarde("5v5");
    expect(screen.getByTestId("competition-absente")).toHaveTextContent("Pas de tournoi 5v5 dans cette édition");
  });

  it("CA2 : challenge absent → « Pas de challenge dans cette édition »", () => {
    mockResultat = { data: structureGraphe(), isLoading: false, isError: false };
    renderGarde("challenge");
    const etat = screen.getByTestId("competition-absente");
    expect(etat).toHaveTextContent("Pas de challenge dans cette édition");
    expect(etat).not.toHaveTextContent(/tournoi challenge/i);
    expect(screen.queryByTestId("page-protegee")).not.toBeInTheDocument();
  });

  it("affiche l'icône du contenu absent", () => {
    mockResultat = { data: structureGraphe(), isLoading: false, isError: false };
    renderGarde("challenge");
    expect(screen.getByTestId("competition-absente").querySelector("img")).not.toBeNull();
  });
});
