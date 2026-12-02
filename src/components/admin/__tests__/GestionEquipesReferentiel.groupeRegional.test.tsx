import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EquipeRef } from "../../../api/types/inscription.types";
import GestionEquipesReferentiel from "../GestionEquipesReferentiel";
import { construireModification } from "../../../pages/inscription/equipeModification";

// Spec planning-affectation-equipes-aux-poules §2.3 : groupe régional du référentiel.

const mockFetchToutes = vi.fn();
const mockModifier = vi.fn();
vi.mock("../../../api/inscription", () => ({
  fetchEquipesReferentielToutes: (...args: unknown[]) => mockFetchToutes(...args),
  modifierEquipeReferentiel: (...args: unknown[]) => mockModifier(...args),
  activerEquipeReferentiel: vi.fn(),
  desactiverEquipeReferentiel: vi.fn(),
  createEquipeDemande: vi.fn(),
}));

const MEUDON: EquipeRef = { id: 1, nom: "Meudon", nomComplet: null, active: true, nbCandidatures: 2, groupeRegional: "Île-de-France" };
const NEUILLY: EquipeRef = { id: 2, nom: "Neuilly", nomComplet: null, active: true, nbCandidatures: 0, groupeRegional: "Île-de-France" };
const BREST: EquipeRef = { id: 3, nom: "Brest", nomComplet: null, active: true, nbCandidatures: 0, groupeRegional: "Bretagne" };
const RENNES: EquipeRef = { id: 4, nom: "Rennes", nomComplet: null, active: true, nbCandidatures: 0 };

function renderEcran() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <GestionEquipesReferentiel token="tok" />
    </QueryClientProvider>,
  );
}

async function ouvrirEdition(nom: string) {
  fireEvent.click(await screen.findByRole("button", { name: `Modifier ${nom}` }));
}
const champ = () => screen.getByLabelText("Groupe régional (optionnel)");

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchToutes.mockResolvedValue([MEUDON, NEUILLY, BREST, RENNES]);
});

describe("construireModification — groupe régional", () => {
  it("n'envoie le groupe régional que s'il change, normalisé ; vide → null", () => {
    expect(construireModification(RENNES, "Rennes", "", " Bretagne ")).toEqual({ groupeRegional: "Bretagne" });
    expect(construireModification(BREST, "Brest", "", "Bretagne")).toBeNull();
    expect(construireModification(BREST, "Brest", "", "  ")).toEqual({ groupeRegional: null });
    expect(construireModification(BREST, "Brest", "", "Pays  de   Loire")).toEqual({ groupeRegional: "Pays de Loire" });
  });

  it("sans 4e argument : le groupe régional n'est jamais envoyé (compatibilité)", () => {
    expect(construireModification(BREST, "Brest", "")).toBeNull();
  });
});

describe("GestionEquipesReferentiel — groupe régional", () => {
  it("affiche le groupe régional en badge sur la ligne", async () => {
    renderEcran();
    const ligne = (await screen.findByRole("button", { name: "Modifier Brest" })).closest("li") as HTMLElement;
    expect(within(ligne).getByText("Bretagne")).toBeInTheDocument();
  });

  it("champ prérempli, limité à 40 caractères, avec les valeurs existantes en suggestion (sans doublon)", async () => {
    renderEcran();
    await ouvrirEdition("Meudon");
    expect(champ()).toHaveValue("Île-de-France");
    expect(champ()).toHaveAttribute("maxLength", "40");
    const datalist = document.getElementById(champ().getAttribute("list")!)!;
    const options = Array.from(datalist.querySelectorAll("option")).map((o) => o.getAttribute("value"));
    expect(options).toEqual(["Bretagne", "Île-de-France"]);
  });

  it("enregistre le groupe régional seul, même sur une équipe au nom court verrouillé", async () => {
    mockModifier.mockResolvedValue({ ...MEUDON, groupeRegional: "Paris" });
    renderEcran();
    await ouvrirEdition("Meudon");
    fireEvent.change(champ(), { target: { value: " Paris " } });
    fireEvent.click(screen.getByRole("button", { name: /Enregistre/ }));
    await waitFor(() => expect(mockModifier).toHaveBeenCalledWith(1, { groupeRegional: "Paris" }, "tok"));
  });

  it("vider le champ envoie groupeRegional: null", async () => {
    mockModifier.mockResolvedValue({ ...BREST, groupeRegional: null });
    renderEcran();
    await ouvrirEdition("Brest");
    fireEvent.change(champ(), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Enregistre/ }));
    await waitFor(() => expect(mockModifier).toHaveBeenCalledWith(3, { groupeRegional: null }, "tok"));
  });
});
