import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../../api/tableDeMarquePreparation", () => ({
  fetchMatchPreparation: vi.fn(),
  mettreAJourPreparation: vi.fn(),
}));
vi.mock("../../../../api/tableDeMarque", () => ({
  annoncerMatch: vi.fn(),
  demarrerMatch: vi.fn(),
  pauserMatch: vi.fn(),
  terminerMatch: vi.fn(),
  fetchMatchLive: vi.fn(),
}));

import * as tdm from "../../../../api/tableDeMarque";
import type { MatchLiveEtat } from "../../../../api/tableDeMarque";
import OuvrirMatchButton from "../OuvrirMatchButton";
import { makePrep, makeQueryClient, wrapper } from "./fixtures";

const annoncerMock = tdm.annoncerMatch as ReturnType<typeof vi.fn>;

function renderBouton(etat: MatchLiveEtat, complete = false, onOuvert = vi.fn()) {
  const qc = makeQueryClient(makePrep({ complete }));
  render(<OuvrirMatchButton numMatch={29} etat={etat} token="t" onOuvert={onOuvert} />, {
    wrapper: wrapper(qc),
  });
  return onOuvert;
}

describe("OuvrirMatchButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("préparation incomplète : mention affichée, bouton actif (non bloquant)", () => {
    renderBouton("PLANIFIE", false);

    expect(screen.getByRole("button", { name: "Ouvrir le match" })).toBeEnabled();
    expect(screen.getByTestId("preparation-incomplete")).toHaveTextContent("Préparation incomplète");
  });

  it("préparation complète : aucune mention", () => {
    renderBouton("PLANIFIE", true);

    expect(screen.queryByTestId("preparation-incomplete")).not.toBeInTheDocument();
  });

  it("PLANIFIE : appelle annoncer puis onOuvert", async () => {
    annoncerMock.mockResolvedValue({ etat: "ANNONCE" });
    const onOuvert = renderBouton("PLANIFIE");

    fireEvent.click(screen.getByRole("button", { name: "Ouvrir le match" }));

    await waitFor(() => expect(annoncerMock).toHaveBeenCalledWith(29, "t"));
    await waitFor(() => expect(onOuvert).toHaveBeenCalledTimes(1));
  });

  it("ouverture possible même si la préparation est incomplète", async () => {
    annoncerMock.mockResolvedValue({ etat: "ANNONCE" });
    renderBouton("PLANIFIE", false);

    fireEvent.click(screen.getByRole("button", { name: "Ouvrir le match" }));

    await waitFor(() => expect(annoncerMock).toHaveBeenCalledTimes(1));
  });

  it("ANNONCE (ouvert depuis un autre poste) : pas d'appel annoncer, onOuvert direct", () => {
    const onOuvert = renderBouton("ANNONCE");

    fireEvent.click(screen.getByRole("button", { name: "Ouvrir le match" }));

    expect(annoncerMock).not.toHaveBeenCalled();
    expect(onOuvert).toHaveBeenCalledTimes(1);
  });

  it("échec de l'ouverture : message, onOuvert non appelé", async () => {
    annoncerMock.mockRejectedValue(new Error("400"));
    const onOuvert = renderBouton("PLANIFIE");

    fireEvent.click(screen.getByRole("button", { name: "Ouvrir le match" }));

    expect(await screen.findByText("Ouverture impossible, réessayer.")).toBeInTheDocument();
    expect(onOuvert).not.toHaveBeenCalled();
  });

  it.each<MatchLiveEtat>(["EN_COURS", "EN_PAUSE", "TERMINE"])(
    "%s : bouton absent",
    (etat) => {
      renderBouton(etat);
      expect(screen.queryByRole("button", { name: "Ouvrir le match" })).not.toBeInTheDocument();
    },
  );
});
