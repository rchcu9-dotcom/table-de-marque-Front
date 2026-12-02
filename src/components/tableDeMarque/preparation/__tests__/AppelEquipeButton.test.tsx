import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../../api/tableDeMarquePreparation", () => ({
  fetchMatchPreparation: vi.fn(),
  mettreAJourPreparation: vi.fn(),
}));

import * as api from "../../../../api/tableDeMarquePreparation";
import AppelEquipeButton from "../AppelEquipeButton";
import { matchPreparationQueryKey } from "../../../../hooks/useMatchPreparation";
import { APPEL_ISO, makePrep, makeQueryClient, wrapper } from "./fixtures";

const fetchMock = api.fetchMatchPreparation as ReturnType<typeof vi.fn>;
const majMock = api.mettreAJourPreparation as ReturnType<typeof vi.fn>;

describe("AppelEquipeButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("n'affiche rien si l'équipe n'est pas connue (critère 2)", () => {
    const qc = makeQueryClient(makePrep({ equipe2: { connue: false, appeleeAt: null } }));
    const { container } = render(<AppelEquipeButton numMatch={29} cote={2} token="t" />, {
      wrapper: wrapper(qc),
    });

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("n'affiche rien tant que la préparation n'est pas chargée", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const qc = makeQueryClient();
    const { container } = render(<AppelEquipeButton numMatch={29} cote={1} token="t" />, {
      wrapper: wrapper(qc),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it("charge la préparation avec le token (route privée)", async () => {
    fetchMock.mockResolvedValue(makePrep());
    const qc = makeQueryClient();
    render(<AppelEquipeButton numMatch={29} cote={1} token="jeton" />, { wrapper: wrapper(qc) });

    expect(await screen.findByRole("button", { name: /Appeler/ })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(29, "jeton");
  });

  it("aucun chargement sans token", () => {
    const qc = makeQueryClient();
    render(<AppelEquipeButton numMatch={29} cote={1} token="" />, { wrapper: wrapper(qc) });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("« Appeler » envoie equipe1Appelee: true et affiche l'heure renvoyée", async () => {
    const qc = makeQueryClient(makePrep());
    majMock.mockResolvedValue(makePrep({ equipe1: { connue: true, appeleeAt: APPEL_ISO } }));
    render(<AppelEquipeButton numMatch={29} cote={1} token="t" equipeNom="Rennes" />, {
      wrapper: wrapper(qc),
    });

    const bouton = screen.getByRole("button", { name: "Appeler l'équipe Rennes au vestiaire" });
    expect(screen.getByTestId("appel-equipe-29-1")).toHaveAttribute("data-etat", "a-appeler");
    fireEvent.click(bouton);

    await waitFor(() =>
      expect(majMock).toHaveBeenCalledWith(29, { equipe1Appelee: true }, "t"),
    );
    expect(await screen.findByText("Appelée 10:42")).toBeInTheDocument();
    expect(screen.getByTestId("appel-equipe-29-1")).toHaveAttribute("data-etat", "appelee");
    // La réponse alimente le cache, sans attendre le SSE.
    expect(qc.getQueryData(matchPreparationQueryKey(29))).toMatchObject({
      equipe1: { appeleeAt: APPEL_ISO },
    });
  });

  it("côté 2 : envoie equipe2Appelee", async () => {
    const qc = makeQueryClient(makePrep());
    majMock.mockResolvedValue(makePrep());
    render(<AppelEquipeButton numMatch={29} cote={2} token="t" />, { wrapper: wrapper(qc) });

    fireEvent.click(screen.getByRole("button", { name: /Appeler/ }));

    await waitFor(() =>
      expect(majMock).toHaveBeenCalledWith(29, { equipe2Appelee: true }, "t"),
    );
  });

  it("une équipe appelée affiche l'heure et « Annuler », qui envoie false", async () => {
    const qc = makeQueryClient(makePrep({ equipe1: { connue: true, appeleeAt: APPEL_ISO } }));
    majMock.mockResolvedValue(makePrep());
    render(<AppelEquipeButton numMatch={29} cote={1} token="t" equipeNom="Rennes" />, {
      wrapper: wrapper(qc),
    });

    expect(screen.getByText("Appelée 10:42")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Appeler/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annuler l'appel de l'équipe Rennes" }));

    await waitFor(() =>
      expect(majMock).toHaveBeenCalledWith(29, { equipe1Appelee: false }, "t"),
    );
    expect(await screen.findByRole("button", { name: /Appeler/ })).toBeInTheDocument();
  });

  it("affiche « Échec » si le serveur refuse", async () => {
    const qc = makeQueryClient(makePrep());
    majMock.mockRejectedValue(new Error("409"));
    render(<AppelEquipeButton numMatch={29} cote={1} token="t" />, { wrapper: wrapper(qc) });

    fireEvent.click(screen.getByRole("button", { name: /Appeler/ }));

    expect(await screen.findByText("Échec")).toBeInTheDocument();
  });
});
