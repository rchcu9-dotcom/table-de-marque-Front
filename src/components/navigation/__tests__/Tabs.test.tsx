import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Tabs from "../Tabs";
import type { EditionEtape, ProfilRole } from "../../../api/types/inscription.types";

// docs/specs/tdm-navigation-acces-operateur.md — onglet « Table de marque » de l'organisateur
// et barre du bas défilable (Arch A3).

let mockRole: ProfilRole | null = "ORGANISATEUR";
let mockEtape: EditionEtape | null = "TOURNOI_DEMARRE";
// Double de la structure publique 2026 (lot 2 de la spec planning) : sans lui, le hook exige un QueryClientProvider.
vi.mock("../../../hooks/useStructureTournoi", async () => {
  const { useStructureTournoi2026 } = await import("../../../utils/__tests__/structure2026.fixture");
  return { useStructureTournoi: useStructureTournoi2026 };
});

vi.mock("../../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({ role: mockRole, etape: mockEtape, hasDossierAccess: false, isLoading: false }),
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (orig) => {
  const mod = await orig<typeof import("react-router-dom")>();
  return { ...mod, useNavigate: () => mockNavigate };
});

function rendre(variant: "top" | "bottom", chemin = "/") {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Tabs variant={variant} />
    </MemoryRouter>,
  );
  return screen.getByRole("navigation");
}

const libelles = (nav: HTMLElement) => within(nav).getAllByRole("button").map((b) => b.getAttribute("aria-label"));

describe("Tabs — accès à la table de marque", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockRole = "ORGANISATEUR";
    mockEtape = "TOURNOI_DEMARRE";
  });

  it.each(["top", "bottom"] as const)("organisateur, tournoi démarré (%s) : Inscription, Admin, Table de marque en dernier", (variant) => {
    const nav = rendre(variant);
    expect(libelles(nav).slice(-3)).toEqual(["Inscription", "Admin", "Table de marque"]);
  });

  it("libellé court « Table » dans la barre du bas, long en haut", () => {
    const bas = rendre("bottom");
    expect(within(bas).getByRole("button", { name: "Table de marque" })).toHaveTextContent("Table");
    expect(within(bas).getByRole("button", { name: "Table de marque" })).not.toHaveTextContent("Table de marque");
  });

  it("critère 2 : l'onglet mène à /table-de-marque", () => {
    const nav = rendre("bottom");
    fireEvent.click(within(nav).getByRole("button", { name: "Table de marque" }));
    expect(mockNavigate).toHaveBeenCalledWith("/table-de-marque");
  });

  it("onglet actif sur /table-de-marque", () => {
    const nav = rendre("top", "/table-de-marque");
    expect(within(nav).getByRole("button", { name: "Table de marque" })).toHaveClass("bg-slate-800");
    expect(within(nav).getByRole("button", { name: "Admin" })).not.toHaveClass("bg-slate-800");
  });

  it("barre du bas : défilement horizontal interne, démarrage à gauche, boutons non compressés", () => {
    const nav = rendre("bottom");
    expect(nav).toHaveClass("overflow-x-auto", "justify-between");
    expect(nav).not.toHaveClass("justify-around");
    for (const b of within(nav).getAllByRole("button")) expect(b).toHaveClass("shrink-0", "w-12");
  });

  it("barre du haut : inchangée (pas de défilement propre, pas de shrink-0)", () => {
    const nav = rendre("top");
    expect(nav).toHaveClass("justify-start");
    expect(nav).not.toHaveClass("overflow-x-auto");
    for (const b of within(nav).getAllByRole("button")) expect(b).not.toHaveClass("shrink-0");
  });

  it("organisateur, inscriptions ouvertes : pas d'onglet Table de marque", () => {
    mockEtape = "INSCRIPTIONS_OUVERTES";
    const nav = rendre("bottom");
    expect(within(nav).queryByRole("button", { name: "Table de marque" })).not.toBeInTheDocument();
    expect(libelles(nav).slice(-2)).toEqual(["Inscription", "Admin"]);
  });

  it.each<[ProfilRole | null, EditionEtape]>([
    ["RESPONSABLE_EQUIPE", "TOURNOI_DEMARRE"],
    ["RESPONSABLE_EQUIPE", "CLOTUREE"],
    [null, "TOURNOI_DEMARRE"],
  ])("critère 3 : %s en %s n'a pas d'onglet Table de marque", (role, etape) => {
    mockRole = role;
    mockEtape = etape;
    const nav = rendre("bottom");
    expect(within(nav).queryByRole("button", { name: "Table de marque" })).not.toBeInTheDocument();
  });
});
