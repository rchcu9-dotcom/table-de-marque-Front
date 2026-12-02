import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import ParametresSportifsPage from "../ParametresSportifsPage";
import { ServerError } from "../../api/errors";
import { MESSAGE_FORMULE_FIGEE } from "../../utils/editionRegles";

const mockUseInscriptionSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  EDITION_QUERY_KEY: ["inscription", "edition-courante"],
  useInscriptionSession: () => mockUseInscriptionSession(),
}));
vi.mock("../../hooks/useEditionEnPreparation", () => ({
  EDITION_EN_PREPARATION_QUERY_KEY: ["inscription", "edition-en-preparation"],
  useEditionEnPreparation: () => ({ data: null }),
}));
vi.mock("../../api/parametresSportifs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/parametresSportifs")>()),
  fetchParametresSportifs: vi.fn(),
  fetchEditionJours: vi.fn(),
  fetchActivitesCatalogue: vi.fn(),
  fetchCreneauxActivite: vi.fn(),
  apercuGrilleCreneaux: vi.fn(),
  genererGrilleCreneaux: vi.fn(),
}));
import * as api from "../../api/parametresSportifs";
const mocked = api as unknown as Record<string, ReturnType<typeof vi.fn>>;

const local = (h: number, m: number) => new Date(2027, 4, 14, h, m).toISOString();

function session(etape: string) {
  mockUseInscriptionSession.mockReturnValue({ role: "ORGANISATEUR", token: "tok", edition: { id: 1, etape }, isLoading: false });
}

let qc: QueryClient;
function renderPage() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={["/admin/parametres-sportifs"]}>
      <QueryClientProvider client={qc}>
        <ParametresSportifsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("ParametresSportifsPage — grilles de créneaux", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked.fetchParametresSportifs.mockResolvedValue({ editionId: 1, nbPlacesMax: 12 });
    mocked.fetchEditionJours.mockResolvedValue([
      { id: 5, editionId: 1, numeroJour: 1, date: "2027-05-14T00:00:00.000Z", heureDebut: local(8, 0), heureFin: local(21, 0), typeJournee: "5V5" },
    ]);
    mocked.fetchActivitesCatalogue.mockResolvedValue([
      { id: 10, editionId: 1, label: "Repas", dureeParEquipeMin: 40, capaciteParallele: 3 },
    ]);
    mocked.fetchCreneauxActivite.mockResolvedValue([]);
    mocked.apercuGrilleCreneaux.mockResolvedValue({
      activiteId: 10,
      jourId: 5,
      date: "2027-05-14",
      parametres: { capacite: 3, decalageMin: 0, dureeMin: 40, plages: [] },
      creneaux: [{ index: 0, plage: 0, groupe: 0, place: 0, debut: local(12, 0), fin: local(12, 40), horsJournee: false, chevauche: [] }],
      nbHorsJournee: 0,
      nbChevauchements: 0,
      nbLibresRemplaces: 0,
      nbConfirmesConserves: 0,
    });
  });

  it("le panneau apparaît au-dessus des créneaux, avec nbPlacesMax de l'édition pré-rempli", async () => {
    session("INSCRIPTIONS_OUVERTES");
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Générer une grille — Repas, jour 1" }));
    expect(screen.getByLabelText("Nombre de créneaux")).toHaveValue(12);
    const titres = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titres.indexOf("Grilles de créneaux")).toBeLessThan(titres.indexOf("Créneaux d'activité"));
  });

  it("critère 4 : formule figée → aucune action « Générer une grille »", async () => {
    session("TOURNOI_DEMARRE");
    renderPage();
    expect(await screen.findByRole("table", { name: "Grilles de créneaux" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Générer une grille/ })).not.toBeInTheDocument();
  });

  it("critère 4 : 409 à la génération → message de verrou et édition relue", async () => {
    session("INSCRIPTIONS_OUVERTES");
    mocked.genererGrilleCreneaux.mockRejectedValue(new ServerError(409, MESSAGE_FORMULE_FIGEE));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Générer une grille — Repas, jour 1" }));
    const form = screen.getByRole("region", { name: /Générer une grille — / });
    fireEvent.click(within(form).getByRole("button", { name: "Aperçu" }));
    fireEvent.click(await within(form).findByRole("button", { name: "Créer 1 créneau(x)" }));
    const invalidation = vi.spyOn(qc, "invalidateQueries");
    await waitFor(() => expect(screen.getAllByText(MESSAGE_FORMULE_FIGEE).length).toBeGreaterThan(0));
    await waitFor(() =>
      expect(invalidation).toHaveBeenCalledWith({ queryKey: ["inscription", "edition-courante"] }),
    );
  });
});
