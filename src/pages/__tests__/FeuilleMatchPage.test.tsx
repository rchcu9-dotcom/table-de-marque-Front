import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mockSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => mockSession(),
}));
vi.mock("../../api/tableDeMarque", () => ({
  fetchMatchLive: vi.fn(),
  fetchEffectifsMatch: vi.fn(),
  fetchReglesMatch: vi.fn(),
  fetchValidation: vi.fn(),
}));
vi.mock("../../api/tableDeMarqueAgenda", () => ({ fetchAgendaGlace: vi.fn() }));

import * as tdm from "../../api/tableDeMarque";
import * as agendaApi from "../../api/tableDeMarqueAgenda";
import FeuilleMatchPage from "../FeuilleMatchPage";
import { agenda2027 } from "../../utils/__tests__/agenda-2027.fixture";
import { BUTS30, effectifs30, live30, REGLES30, validation30 } from "../../utils/__tests__/feuilleMatch.fixture";

// Spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap §2.1, §2.2 ; CA5, CA7.

const mocked = <T,>(fn: T) => fn as unknown as ReturnType<typeof vi.fn>;
const OPERATEUR = { role: "TABLE_DE_MARQUE", token: "tok", isLoading: false };

/** URL courante, exposée dans le DOM (pas de variable globale modifiée au rendu). */
function CaptureLocation() {
  return <output data-testid="recherche">{useLocation().search}</output>;
}
const recherche = () => screen.getByTestId("recherche").textContent;

function rendre(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <CaptureLocation />
        <Routes>
          <Route path="/table-de-marque/feuille/:numMatch" element={<FeuilleMatchPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function appelsDonnees() {
  return [agendaApi.fetchAgendaGlace, tdm.fetchEffectifsMatch, tdm.fetchMatchLive, tdm.fetchReglesMatch, tdm.fetchValidation].reduce(
    (n, f) => n + mocked(f).mock.calls.length,
    0,
  );
}

const imprimer = () => screen.getByTestId("feuille-imprimer");
const titreInitial = document.title;

beforeEach(() => {
  vi.clearAllMocks();
  mockSession.mockReturnValue(OPERATEUR);
  mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda2027());
  mocked(tdm.fetchEffectifsMatch).mockResolvedValue(effectifs30());
  mocked(tdm.fetchMatchLive).mockResolvedValue(live30("PLANIFIE"));
  mocked(tdm.fetchReglesMatch).mockResolvedValue(REGLES30);
  mocked(tdm.fetchValidation).mockResolvedValue(validation30("TERMINE"));
});

afterEach(() => {
  document.title = titreInitial;
});

describe("FeuilleMatchPage — accès (CA7)", () => {
  it("session en cours de chargement : spinner, aucun appel", () => {
    mockSession.mockReturnValue({ role: null, token: null, isLoading: true });
    const { container } = rendre("/table-de-marque/feuille/30");
    expect(container.querySelector(".animate-spin")).toBeTruthy();
    expect(appelsDonnees()).toBe(0);
  });

  it.each([
    ["visiteur", { role: null, token: null, isLoading: false }],
    ["responsable d'équipe", { role: "RESPONSABLE_EQUIPE", token: "tok", isLoading: false }],
  ])("%s : « Réservé à la table de marque », ni feuille ni appel de données", async (_, session) => {
    mockSession.mockReturnValue(session);
    rendre("/table-de-marque/feuille/30?version=avant");
    expect(screen.getByTestId("feuille-reservee")).toHaveTextContent("Réservé à la table de marque");
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("feuille-match")).toBeNull();
    expect(screen.queryByTestId("feuille-imprimer")).toBeNull();
    expect(appelsDonnees()).toBe(0);
  });

  it("organisateur : accès à la feuille", async () => {
    mockSession.mockReturnValue({ role: "ORGANISATEUR", token: "tok", isLoading: false });
    rendre("/table-de-marque/feuille/30");
    expect(await screen.findByTestId("feuille-match")).toBeInTheDocument();
  });
});

describe("FeuilleMatchPage — opérateur", () => {
  it("chargement : Imprimer désactivé, puis feuille avant (match PLANIFIE, sans version) et Imprimer actif", async () => {
    rendre("/table-de-marque/feuille/30");
    expect(screen.getByTestId("feuille-chargement")).toBeInTheDocument();
    expect(imprimer()).toBeDisabled();
    const feuille = await screen.findByTestId("feuille-match");
    expect(feuille).toHaveAttribute("data-version", "avant");
    expect(imprimer()).toBeEnabled();
    expect(screen.getByRole("button", { name: "Après match" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Avant match" })).toHaveAttribute("aria-pressed", "true");
  });

  it("titre du document = nom de fichier proposé", async () => {
    rendre("/table-de-marque/feuille/30?version=avant");
    await screen.findByTestId("feuille-match");
    expect(document.title).toBe("Feuille de match N°30 – Angers - Cholet – avant match");
  });

  it("Imprimer appelle window.print(), jamais automatiquement", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    rendre("/table-de-marque/feuille/30");
    await screen.findByTestId("feuille-match");
    expect(print).not.toHaveBeenCalled();
    fireEvent.click(imprimer());
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });

  it("match TERMINE sans version : version après, PROVISOIRE", async () => {
    mocked(tdm.fetchMatchLive).mockResolvedValue(live30("TERMINE", { buts: BUTS30 }));
    rendre("/table-de-marque/feuille/30");
    const feuille = await screen.findByTestId("feuille-match");
    expect(feuille).toHaveAttribute("data-version", "apres");
    expect(screen.getByTestId("feuille-provisoire")).toBeInTheDocument();
    expect(document.title).toContain("– après match");
  });

  it("résultat hérité (acquis à l'agenda) : version après disponible et choisie par défaut", async () => {
    mocked(agendaApi.fetchAgendaGlace).mockResolvedValue(agenda2027({ 30: { resultatAcquis: true, score1: 3, score2: 1 } }));
    rendre("/table-de-marque/feuille/30");
    expect(await screen.findByTestId("feuille-match")).toHaveAttribute("data-version", "apres");
    expect(screen.getByTestId("feuille-score-valeur")).toHaveTextContent("3 – 1");
  });

  it("CA5 : version=apres sur un match EN_COURS → « Match non terminé », rien d'imprimable, bascule vers avant", async () => {
    mocked(tdm.fetchMatchLive).mockResolvedValue(live30("EN_COURS"));
    rendre("/table-de-marque/feuille/30?version=apres");
    expect(await screen.findByTestId("feuille-non-terminee")).toHaveTextContent("Match non terminé");
    expect(screen.queryByTestId("feuille-match")).toBeNull();
    expect(imprimer()).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Voir la version avant match" }));
    expect(await screen.findByTestId("feuille-match")).toHaveAttribute("data-version", "avant");
    expect(recherche()).toBe("?version=avant");
    expect(imprimer()).toBeEnabled();
  });

  it("le sélecteur écrit la version dans l'URL", async () => {
    mocked(tdm.fetchMatchLive).mockResolvedValue(live30("VALIDE", { buts: BUTS30 }));
    mocked(tdm.fetchValidation).mockResolvedValue(validation30("VALIDE", { initiales: "JD", valideAt: "2027-05-22T09:05:00.000Z", vainqueurTabEquipeId: null }));
    rendre("/table-de-marque/feuille/30");
    expect(await screen.findByTestId("feuille-match")).toHaveAttribute("data-version", "apres");
    fireEvent.click(screen.getByRole("button", { name: "Avant match" }));
    await waitFor(() => expect(screen.getByTestId("feuille-match")).toHaveAttribute("data-version", "avant"));
    expect(recherche()).toBe("?version=avant");
    fireEvent.click(screen.getByRole("button", { name: "Après match" }));
    await waitFor(() => expect(screen.getByTestId("feuille-match")).toHaveAttribute("data-version", "apres"));
    expect(screen.getByTestId("feuille-validation")).toHaveTextContent("JD");
  });

  it.each([
    ["numéro inconnu", "/table-de-marque/feuille/777"],
    ["ligne de surfaçage", "/table-de-marque/feuille/1029"],
  ])("%s : « Match introuvable », pas d'impression", async (_, url) => {
    rendre(url);
    expect(await screen.findByTestId("feuille-introuvable")).toHaveTextContent("Match introuvable");
    expect(imprimer()).toBeDisabled();
    expect(screen.queryByTestId("feuille-match")).toBeNull();
  });

  it("numéro non numérique : « Match introuvable » sans aucun appel", async () => {
    rendre("/table-de-marque/feuille/abc");
    expect(screen.getByTestId("feuille-introuvable")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(appelsDonnees()).toBe(0);
  });

  it("erreur de chargement : message, Imprimer désactivé, « Réessayer » recharge", async () => {
    mocked(tdm.fetchEffectifsMatch).mockRejectedValueOnce(new Error("500"));
    rendre("/table-de-marque/feuille/30");
    expect(await screen.findByTestId("feuille-erreur")).toBeInTheDocument();
    expect(imprimer()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByTestId("feuille-match")).toBeInTheDocument();
    expect(imprimer()).toBeEnabled();
  });

  it("date d'édition recalculée au moment d'imprimer (beforeprint)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-05-22T08:00:00.000Z"));
    rendre("/table-de-marque/feuille/30");
    await screen.findByTestId("feuille-match");
    expect(screen.getByTestId("feuille-pied")).toHaveTextContent("22/05/2027 10:00");
    vi.setSystemTime(new Date("2027-05-22T08:45:00.000Z"));
    await act(async () => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(screen.getByTestId("feuille-pied")).toHaveTextContent("22/05/2027 10:45");
    vi.useRealTimers();
  });
});
