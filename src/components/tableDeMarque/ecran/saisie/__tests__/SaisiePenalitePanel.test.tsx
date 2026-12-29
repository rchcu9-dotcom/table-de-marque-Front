import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";

vi.mock("../../../../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  ajouterBut: vi.fn(),
  modifierBut: vi.fn(),
  ajouterPenalite: vi.fn(),
  modifierPenalite: vi.fn(),
}));
import * as api from "../../../../../api/tableDeMarque";
import SaisiePenalitePanel from "../SaisiePenalitePanel";
import { ctx, NANTES, penalite, REGLES, RENNES } from "../../../../../utils/__tests__/saisie.fixture";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.3 (durée libre, défaut du type par édition).

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

function rendre(props: Partial<ComponentProps<typeof SaisiePenalitePanel>> = {}) {
  const onTermine = vi.fn();
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <SaisiePenalitePanel
        numMatch={29}
        token="tok"
        equipes={[RENNES, NANTES]}
        equipeIdInitiale={20}
        regles={REGLES}
        ctx={ctx()}
        tempsInitial={200}
        onTermine={onTermine}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onTermine };
}

const enregistrer = () => screen.getByRole("button", { name: /^Enregistrer/ });
const types = () => screen.getByRole("group", { name: "Type de pénalité" });
const durees = () => screen.getByRole("group", { name: "Durée" });
const libre = () => screen.getByLabelText("Durée libre en minutes");

beforeEach(() => {
  vi.clearAllMocks();
  mocked(api.ajouterPenalite).mockResolvedValue({});
  mocked(api.modifierPenalite).mockResolvedValue({});
});

describe("SaisiePenalitePanel — ajout", () => {
  it("critère 2 : mineure par défaut à 1 min (édition U11), envoyée à 60 s", async () => {
    const { onTermine } = rendre();
    expect(screen.getByTestId("panneau-penalite")).toHaveAccessibleName("Pénalité Nantes");
    expect(within(types()).getByRole("button", { name: "Mineure (1 min)" })).toHaveAttribute("aria-pressed", "true");
    expect(within(durees()).getByRole("button", { name: "1 min" })).toHaveAttribute("aria-pressed", "true");
    expect(libre()).toHaveValue(1);
    expect(enregistrer()).toBeDisabled();

    fireEvent.click(screen.getByTestId("numero-7"));
    fireEvent.click(enregistrer());

    await waitFor(() => expect(onTermine).toHaveBeenCalled());
    expect(api.ajouterPenalite).toHaveBeenCalledWith(
      29,
      { equipeId: 20, joueurId: 207, typePenaliteCode: "mineure", dureeSecondes: 60, tempsJeuDebut: 200 },
      "tok",
    );
  });

  it("ouvert chrono en marche : temps à saisir, reprise du temps figé", async () => {
    rendre({ tempsInitial: null, tempsFige: 725 });
    fireEvent.click(screen.getByTestId("numero-7"));
    expect(screen.getByLabelText("Début de la pénalité")).toHaveValue("");
    expect(enregistrer()).toBeDisabled();
    fireEvent.click(screen.getByTestId("reprendre-temps"));
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterPenalite).toHaveBeenCalled());
    expect(mocked(api.ajouterPenalite).mock.calls[0][1]).toMatchObject({ joueurId: 207, tempsJeuDebut: 725 });
  });

  it("types : libellé avec la durée par défaut de l'édition ; choisir un type pré-remplit sa durée", () => {
    rendre();
    expect(within(types()).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Mineure (1 min)",
      "Majeure (5 min)",
      "Méconduite (10 min)",
    ]);
    fireEvent.click(within(types()).getByRole("button", { name: "Majeure (5 min)" }));
    expect(within(durees()).getByRole("button", { name: "5 min" })).toHaveAttribute("aria-pressed", "true");
    expect(libre()).toHaveValue(5);
    fireEvent.click(within(types()).getByRole("button", { name: "Méconduite (10 min)" }));
    expect(libre()).toHaveValue(10);
  });

  it("raccourcis 1, 2, 5 et 10 min", async () => {
    rendre();
    expect(within(durees()).getAllByRole("button").map((b) => b.textContent)).toEqual(["1 min", "2 min", "5 min", "10 min"]);
    fireEvent.click(screen.getByTestId("numero-5"));
    fireEvent.click(within(durees()).getByRole("button", { name: "2 min" }));
    expect(libre()).toHaveValue(2);
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterPenalite).toHaveBeenCalled());
    expect(mocked(api.ajouterPenalite).mock.calls[0][1]).toMatchObject({ typePenaliteCode: "mineure", dureeSecondes: 120 });
  });

  it("champ libre : 0,5 à 20 min par pas de 0,5 (attributs) ; 1,5 min → 90 s", async () => {
    rendre();
    expect(libre()).toHaveAttribute("min", "0.5");
    expect(libre()).toHaveAttribute("max", "20");
    expect(libre()).toHaveAttribute("step", "0.5");
    fireEvent.click(screen.getByTestId("numero-11"));
    fireEvent.change(libre(), { target: { value: "1.5" } });
    for (const b of within(durees()).getAllByRole("button")) expect(b).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterPenalite).toHaveBeenCalled());
    expect(mocked(api.ajouterPenalite).mock.calls[0][1].dureeSecondes).toBe(90);
  });

  it.each([
    ["0.25", "15 s"],
    ["20.5", "> 20 min"],
    ["1.2", "pas de 0,5"],
  ])("champ libre %s (%s) : blocage DUREE_PENALITE_INVALIDE, envoi impossible", (valeur) => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-11"));
    fireEvent.change(libre(), { target: { value: valeur } });
    expect(screen.getByTestId("messages-controles")).toHaveTextContent(
      "Durée de pénalité invalide : de 0,5 à 20 min, par pas de 0,5 min.",
    );
    expect(enregistrer()).toBeDisabled();
  });

  it("champ libre 20 et 0,5 : acceptés", () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-11"));
    fireEvent.change(libre(), { target: { value: "20" } });
    expect(enregistrer()).toBeEnabled();
    fireEvent.change(libre(), { target: { value: "0.5" } });
    expect(enregistrer()).toBeEnabled();
  });

  it("champ libre vidé : envoi impossible", () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-11"));
    fireEvent.change(libre(), { target: { value: "" } });
    expect(enregistrer()).toBeDisabled();
  });

  it("alerte joueur déjà pénalisé : affichée, envoi possible", async () => {
    rendre({ ctx: ctx({ penalites: [penalite(1, { equipeId: 20, joueurId: 207, tempsJeuDebut: 50 })] }) });
    fireEvent.click(screen.getByTestId("numero-7"));
    expect(screen.getByTestId("messages-controles")).toHaveTextContent("n°7 Roux (Nantes) a déjà été pénalisé dans ce match.");
    expect(enregistrer()).toBeEnabled();
  });

  it("temps de début modifiable, pré-rempli avec le chrono", () => {
    rendre();
    expect(screen.getByLabelText("Début de la pénalité")).toHaveValue("03:20");
  });

  it("refus du back : message affiché tel quel", async () => {
    mocked(api.ajouterPenalite).mockRejectedValue(new Error("Type de pénalité inconnu : x."));
    rendre();
    fireEvent.click(screen.getByTestId("numero-7"));
    fireEvent.click(enregistrer());
    expect(await screen.findByRole("alert")).toHaveTextContent("Type de pénalité inconnu : x.");
  });
});

describe("SaisiePenalitePanel — correction", () => {
  const existante = penalite(8, { equipeId: 10, joueurId: 112, typePenaliteCode: "majeure", dureeSecondes: 90, tempsJeuDebut: 400 });

  it("pré-remplie (joueur, type, durée libre, temps) ; PUT avec le même id", async () => {
    const { onTermine } = rendre({ penalite: existante, equipeIdInitiale: 10, ctx: ctx({ penalites: [existante] }) });
    expect(screen.getByTestId("panneau-penalite")).toHaveAccessibleName("Correction de la pénalité");
    expect(screen.getByTestId("numero-12")).toHaveAttribute("aria-pressed", "true");
    expect(within(types()).getByRole("button", { name: "Majeure (5 min)" })).toHaveAttribute("aria-pressed", "true");
    expect(libre()).toHaveValue(1.5);
    expect(screen.getByLabelText("Début de la pénalité")).toHaveValue("06:40");
    // La pénalité corrigée ne compte pas comme pénalité antérieure du joueur.
    expect(screen.queryByTestId("messages-controles")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("numero-4"));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer la correction" }));

    await waitFor(() => expect(onTermine).toHaveBeenCalled());
    expect(api.modifierPenalite).toHaveBeenCalledWith(
      29,
      8,
      { equipeId: 10, joueurId: 104, typePenaliteCode: "majeure", dureeSecondes: 90, tempsJeuDebut: 400 },
      "tok",
    );
  });

  it("changer d'équipe : joueur à re-choisir", () => {
    rendre({ penalite: existante, equipeIdInitiale: 10, ctx: ctx({ penalites: [existante] }) });
    fireEvent.click(within(screen.getByRole("group", { name: "Équipe" })).getByRole("button", { name: "Nantes" }));
    expect(screen.getByRole("button", { name: "Enregistrer la correction" })).toBeDisabled();
    expect(screen.getByText(/Corriger la pénalité · Nantes/)).toBeInTheDocument();
  });
});
