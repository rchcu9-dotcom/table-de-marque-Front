import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

vi.mock("../../../../api/tableDeMarquePreparation", () => ({
  fetchMatchPreparation: vi.fn(),
  mettreAJourPreparation: vi.fn(),
}));

import * as api from "../../../../api/tableDeMarquePreparation";
import PreparationPanel from "../PreparationPanel";
import { APPEL_ISO, makePrep, makeQueryClient, wrapper } from "./fixtures";

const fetchMock = api.fetchMatchPreparation as ReturnType<typeof vi.fn>;
const majMock = api.mettreAJourPreparation as ReturnType<typeof vi.fn>;

function renderPanel(qc = makeQueryClient(makePrep())) {
  render(<PreparationPanel numMatch={29} token="t" equipe1Nom="Rennes" equipe2Nom="Nantes" />, {
    wrapper: wrapper(qc),
  });
  return qc;
}

describe("PreparationPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("liste les 4 éléments avec le compteur 0/4", () => {
    renderPanel();

    const encart = screen.getByTestId("preparation-29");
    expect(within(encart).getByRole("heading", { name: "Préparation" })).toBeInTheDocument();
    expect(within(encart).getByText("Rennes appelée")).toBeInTheDocument();
    expect(within(encart).getByText("Nantes appelée")).toBeInTheDocument();
    expect(within(encart).getByText("Feuilles de match vérifiées")).toBeInTheDocument();
    expect(within(encart).getByText("Arbitres présents")).toBeInTheDocument();
    expect(screen.getByTestId("preparation-compteur")).toHaveTextContent("0/4");
    expect(screen.getAllByRole("button", { name: /Appeler/ })).toHaveLength(2);
  });

  it("compteur et cases reflètent l'état", () => {
    renderPanel(
      makeQueryClient(
        makePrep({
          equipe1: { connue: true, appeleeAt: APPEL_ISO },
          feuillesVerifiees: true,
        }),
      ),
    );

    expect(screen.getByTestId("preparation-compteur")).toHaveTextContent("2/4");
    expect(screen.getByRole("checkbox", { name: "Feuilles de match vérifiées" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Arbitres présents" })).not.toBeChecked();
    expect(screen.getByText("Appelée 10:42")).toBeInTheDocument();
  });

  it("équipe non connue : libellé explicite et pas de bouton « Appeler »", () => {
    renderPanel(makeQueryClient(makePrep({ equipe2: { connue: false, appeleeAt: null } })));

    expect(screen.getByText("Nantes (équipe non connue)")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Appeler/ })).toHaveLength(1);
    expect(screen.queryByTestId("appel-equipe-29-2")).not.toBeInTheDocument();
  });

  it("cocher « Feuilles » envoie feuillesVerifiees: true", async () => {
    majMock.mockResolvedValue(makePrep({ feuillesVerifiees: true }));
    renderPanel();

    fireEvent.click(screen.getByRole("checkbox", { name: "Feuilles de match vérifiées" }));

    await waitFor(() =>
      expect(majMock).toHaveBeenCalledWith(29, { feuillesVerifiees: true }, "t"),
    );
    await waitFor(() =>
      expect(screen.getByTestId("preparation-compteur")).toHaveTextContent("1/4"),
    );
  });

  it("décocher « Arbitres » envoie arbitresPresents: false", async () => {
    majMock.mockResolvedValue(makePrep());
    renderPanel(makeQueryClient(makePrep({ arbitresPresents: true })));

    fireEvent.click(screen.getByRole("checkbox", { name: "Arbitres présents" }));

    await waitFor(() =>
      expect(majMock).toHaveBeenCalledWith(29, { arbitresPresents: false }, "t"),
    );
  });

  it("affiche un chargement, puis l'encart", async () => {
    let resoudre: (p: ReturnType<typeof makePrep>) => void = () => {};
    fetchMock.mockReturnValue(new Promise((r) => (resoudre = r)));
    renderPanel(makeQueryClient());

    expect(screen.getByText("Chargement de la préparation…")).toBeInTheDocument();
    resoudre(makePrep());
    expect(await screen.findByTestId("preparation-29")).toBeInTheDocument();
  });

  it("message d'erreur si la préparation est indisponible", async () => {
    fetchMock.mockRejectedValue(new Error("500"));
    renderPanel(makeQueryClient());

    expect(await screen.findByText("Préparation indisponible.")).toBeInTheDocument();
  });
});
