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
import SaisieButPanel from "../SaisieButPanel";
import { but, ctx, NANTES, RENNES } from "../../../../../utils/__tests__/saisie.fixture";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.2 et §2.4.

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

function rendre(props: Partial<ComponentProps<typeof SaisieButPanel>> = {}) {
  const onTermine = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <SaisieButPanel
        numMatch={29}
        token="tok"
        equipes={[RENNES, NANTES]}
        equipeIdInitiale={10}
        ctx={ctx()}
        tempsInitial={305}
        onTermine={onTermine}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onTermine };
}

const enregistrer = () => screen.getByRole("button", { name: /^Enregistrer/ });
const grille = (nom: string) => screen.getByRole("group", { name: nom });

beforeEach(() => {
  vi.clearAllMocks();
  mocked(api.ajouterBut).mockResolvedValue({});
  mocked(api.modifierBut).mockResolvedValue({});
});

describe("SaisieButPanel — ajout", () => {
  it("grille des numéros de la feuille, triés ; temps pré-rempli avec le chrono ; envoi impossible sans buteur", () => {
    rendre();
    expect(screen.getByTestId("panneau-but")).toHaveAccessibleName("But Rennes");
    const numeros = within(grille("Buteur")).getAllByRole("button").map((b) => b.textContent);
    expect(numeros).toEqual(["4", "9", "12", "17"]);
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("05:05");
    expect(enregistrer()).toBeDisabled();
  });

  it("critère 3 : ouvert chrono en marche, envoi impossible sans temps, puis au temps figé", async () => {
    rendre({ tempsInitial: null, tempsFige: 725 });
    fireEvent.click(screen.getByTestId("numero-9"));
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("");
    expect(enregistrer()).toBeDisabled();
    fireEvent.click(screen.getByTestId("reprendre-temps"));
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterBut).toHaveBeenCalled());
    expect(mocked(api.ajouterBut).mock.calls[0][1]).toMatchObject({ buteurId: 109, tempsJeuSecondes: 725 });
  });

  it("2 taps : buteur puis « Enregistrer », sans passeur", async () => {
    const { onTermine } = rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    fireEvent.click(enregistrer());
    await waitFor(() => expect(onTermine).toHaveBeenCalled());
    expect(api.ajouterBut).toHaveBeenCalledWith(
      29,
      { equipeId: 10, buteurId: 109, assist1Id: null, assist2Id: null, tempsJeuSecondes: 305 },
      "tok",
    );
  });

  it("passeurs dans l'ordre (max 2), buteur grisé dans la grille des passeurs", async () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    const passeurs = grille("Passeurs");
    expect(within(passeurs).getByTestId("numero-9")).toBeDisabled();
    fireEvent.click(within(passeurs).getByTestId("numero-12"));
    fireEvent.click(within(passeurs).getByTestId("numero-4"));
    fireEvent.click(within(passeurs).getByTestId("numero-17"));
    expect(within(passeurs).getByTestId("numero-12")).toHaveAttribute("aria-pressed", "true");
    expect(within(passeurs).getByTestId("numero-4")).toHaveAttribute("aria-pressed", "true");
    expect(within(passeurs).getByTestId("numero-17")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/Passeurs .*: 2\/2/)).toBeInTheDocument();

    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterBut).toHaveBeenCalled());
    expect(mocked(api.ajouterBut).mock.calls[0][1]).toMatchObject({ buteurId: 109, assist1Id: 112, assist2Id: 104 });
  });

  it("re-tap sur un passeur : le retire, l'ordre suit", async () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    fireEvent.click(screen.getByTestId("numero-12"));
    fireEvent.click(screen.getByTestId("numero-4"));
    fireEvent.click(screen.getByTestId("numero-12"));
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterBut).toHaveBeenCalled());
    expect(mocked(api.ajouterBut).mock.calls[0][1]).toMatchObject({ assist1Id: 104, assist2Id: null });
  });

  it("« changer » le buteur remet les passeurs à zéro", () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    fireEvent.click(screen.getByTestId("numero-12"));
    fireEvent.click(screen.getByRole("button", { name: /n°9 \(changer\)/ }));
    expect(grille("Buteur")).toBeInTheDocument();
    expect(enregistrer()).toBeDisabled();
  });

  it("N° hors liste absent de la feuille : message explicite, rien n'est sélectionné", () => {
    rendre();
    fireEvent.change(screen.getByRole("textbox", { name: /hors liste/ }), { target: { value: "23" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Le n° 23 n'est pas sur la feuille de match de Rennes.");
    expect(grille("Buteur")).toBeInTheDocument();
    expect(enregistrer()).toBeDisabled();
  });

  it("N° hors liste vide : demande un numéro ; saisie suivante efface l'erreur", () => {
    rendre();
    const champ = screen.getByRole("textbox", { name: /hors liste/ });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un numéro de maillot.");
    fireEvent.change(champ, { target: { value: "1" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("N° hors liste présent sur la feuille (Entrée) : sélectionne le joueur", () => {
    rendre();
    const champ = screen.getByRole("textbox", { name: /hors liste/ });
    fireEvent.change(champ, { target: { value: "12" } });
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(screen.getByRole("button", { name: /n°12 \(changer\)/ })).toBeInTheDocument();
  });

  it("passeur égal au buteur impossible, même par le champ hors liste", () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    fireEvent.change(screen.getByRole("textbox", { name: /hors liste/ }), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Le n° 9 est déjà choisi.");
    expect(screen.getByText(/Passeurs .*: 0\/2/)).toBeInTheDocument();
  });

  it("temps modifiable ; format invalide ou après le temps réglementaire : envoi bloqué", async () => {
    rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    const temps = screen.getByLabelText("Temps de jeu");

    fireEvent.change(temps, { target: { value: "abc" } });
    expect(screen.getByText("Format attendu : mm:ss (ex. 12:05).")).toBeInTheDocument();
    expect(enregistrer()).toBeDisabled();

    fireEvent.change(temps, { target: { value: "27:30" } });
    expect(screen.getByText("Après la fin du temps réglementaire (27:00).")).toBeInTheDocument();
    expect(screen.getByTestId("messages-controles")).toHaveTextContent("après la fin du temps réglementaire");
    expect(enregistrer()).toBeDisabled();

    fireEvent.change(temps, { target: { value: "12:05" } });
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterBut).toHaveBeenCalled());
    expect(mocked(api.ajouterBut).mock.calls[0][1].tempsJeuSecondes).toBe(725);
  });

  it("alerte doublon (but de Rennes à 05:00) : affichée, envoi possible", async () => {
    rendre({ ctx: ctx({ buts: [but(1, { tempsJeuSecondes: 300 })] }) });
    fireEvent.click(screen.getByTestId("numero-12"));
    const msg = screen.getByTestId("messages-controles");
    expect(within(msg).getByText(/Doublon probable : deux buts de Rennes à 05:05 et 05:00/)).toHaveAttribute(
      "data-niveau",
      "alerte",
    );
    expect(enregistrer()).toBeEnabled();
    fireEvent.click(enregistrer());
    await waitFor(() => expect(api.ajouterBut).toHaveBeenCalled());
  });

  it("refus du back (422) : message affiché tel quel, panneau conservé", async () => {
    mocked(api.ajouterBut).mockRejectedValue(new Error("Le buteur n'est pas sur la feuille de match de l'équipe."));
    const { onTermine } = rendre();
    fireEvent.click(screen.getByTestId("numero-9"));
    fireEvent.click(enregistrer());
    expect(await screen.findByRole("alert")).toHaveTextContent("Le buteur n'est pas sur la feuille de match de l'équipe.");
    expect(onTermine).not.toHaveBeenCalled();
  });

  it("« Annuler » ferme le panneau sans envoi", () => {
    const { onTermine } = rendre();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onTermine).toHaveBeenCalled();
    expect(api.ajouterBut).not.toHaveBeenCalled();
  });

  it("équipe sans joueur sur la feuille : message", () => {
    rendre({ equipes: [{ ...RENNES, joueurs: [] }, NANTES] });
    expect(screen.getByText("Aucun joueur sur la feuille de match de Rennes.")).toBeInTheDocument();
  });
});

describe("SaisieButPanel — correction", () => {
  const existant = but(5, { buteurId: 109, assist1Id: 112, tempsJeuSecondes: 300 });

  it("pré-rempli (buteur, passeur, temps) ; envoi PUT avec le même id", async () => {
    const { onTermine } = rendre({ but: existant, ctx: ctx({ buts: [existant] }) });
    expect(screen.getByTestId("panneau-but")).toHaveAccessibleName("Correction du but");
    expect(screen.getByText(/Corriger le but · Rennes/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /n°9 \(changer\)/ })).toBeInTheDocument();
    expect(screen.getByTestId("numero-12")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Temps de jeu")).toHaveValue("05:00");
    // Le but corrigé n'est pas un doublon de lui-même.
    expect(screen.queryByTestId("messages-controles")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /n°9 \(changer\)/ }));
    fireEvent.click(screen.getByTestId("numero-17"));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer la correction" }));

    await waitFor(() => expect(onTermine).toHaveBeenCalled());
    expect(api.modifierBut).toHaveBeenCalledWith(
      29,
      5,
      { equipeId: 10, buteurId: 117, assist1Id: null, assist2Id: null, tempsJeuSecondes: 300 },
      "tok",
    );
    expect(api.ajouterBut).not.toHaveBeenCalled();
  });

  it("équipe modifiable : changer d'équipe remet buteur et passeurs à zéro", async () => {
    rendre({ but: existant, ctx: ctx({ buts: [existant] }) });
    const choix = screen.getByRole("group", { name: "Équipe" });
    expect(within(choix).getByRole("button", { name: "Rennes" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(choix).getByRole("button", { name: "Nantes" }));
    expect(screen.getByText(/Corriger le but · Nantes/)).toBeInTheDocument();
    expect(within(grille("Buteur")).getAllByRole("button").map((b) => b.textContent)).toEqual(["5", "7", "11"]);
    fireEvent.click(screen.getByTestId("numero-7"));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer la correction" }));
    await waitFor(() => expect(api.modifierBut).toHaveBeenCalled());
    expect(mocked(api.modifierBut).mock.calls[0][2]).toMatchObject({ equipeId: 20, buteurId: 207, assist1Id: null });
  });
});
