import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import TableDeMarqueOperatorPage from "../TableDeMarqueOperatorPage";

// Spec challenge-saisie-j1-ateliers-gardiens : onglet « Challenge » à côté de « Matchs ».
const mockSession = vi.fn();
vi.mock("../../hooks/useInscriptionSession", () => ({ useInscriptionSession: () => mockSession() }));
vi.mock("../../hooks/useMatches", () => ({ useMatches: () => ({ data: [], isLoading: false }) }));
vi.mock("../../components/tableDeMarque/ecran/EcranOperateur", () => ({
  default: ({ matchInitial }: { matchInitial?: number | null }) => (
    <div data-testid="ecran-operateur-stub" data-match={String(matchInitial ?? "")} />
  ),
}));
vi.mock("../../components/tableDeMarque/challenge/EcranChallenge", () => ({
  default: ({ token, vue, onChoisirVue }: { token: string; vue: string; onChoisirVue: (v: string) => void }) => (
    <div data-testid="ecran-challenge-stub" data-vue={vue}>
      {token}
      <button onClick={() => onChoisirVue("finales-vitesse")}>vers finales</button>
      <button onClick={() => onChoisirVue("j1")}>vers J1</button>
    </div>
  ),
}));

function Url() {
  const l = useLocation();
  return <span data-testid="url">{l.pathname + l.search}</span>;
}

const rendre = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TableDeMarqueOperatorPage />
      <Url />
    </MemoryRouter>,
  );

describe("TableDeMarqueOperatorPage — onglets Matchs / Challenge", () => {
  beforeEach(() => {
    mockSession.mockReturnValue({ role: "TABLE_DE_MARQUE", token: "tok", isLoading: false });
  });

  it("par défaut : onglet Matchs actif, écran des matchs", () => {
    rendre("/table-de-marque");
    expect(screen.getByTestId("onglet-tdm-matchs")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("onglet-tdm-challenge")).toHaveAttribute("aria-selected", "false");
    expect(screen.getByTestId("ecran-operateur-stub")).toBeInTheDocument();
  });

  it("clic sur Challenge : ?onglet=challenge et écran Challenge avec le jeton", () => {
    rendre("/table-de-marque");
    fireEvent.click(screen.getByTestId("onglet-tdm-challenge"));
    expect(screen.getByTestId("url")).toHaveTextContent("/table-de-marque?onglet=challenge");
    expect(screen.getByTestId("ecran-challenge-stub")).toHaveTextContent("tok");
    expect(screen.queryByTestId("ecran-operateur-stub")).toBeNull();
  });

  it("retour sur Matchs : le paramètre ?match= est conservé", () => {
    rendre("/table-de-marque?match=31&onglet=challenge");
    expect(screen.getByTestId("ecran-challenge-stub")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("onglet-tdm-matchs"));
    expect(screen.getByTestId("url")).toHaveTextContent("/table-de-marque?match=31");
    expect(screen.getByTestId("ecran-operateur-stub")).toHaveAttribute("data-match", "31");
  });

  it("vue des finales J2 : portée par &vue=, retirée au retour sur J1 ou sur Matchs", () => {
    rendre("/table-de-marque?onglet=challenge");
    expect(screen.getByTestId("ecran-challenge-stub")).toHaveAttribute("data-vue", "j1");
    fireEvent.click(screen.getByText("vers finales"));
    expect(screen.getByTestId("url")).toHaveTextContent("/table-de-marque?onglet=challenge&vue=finales-vitesse");
    expect(screen.getByTestId("ecran-challenge-stub")).toHaveAttribute("data-vue", "finales-vitesse");
    fireEvent.click(screen.getByText("vers J1"));
    expect(screen.getByTestId("url").textContent).toBe("/table-de-marque?onglet=challenge");
    fireEvent.click(screen.getByText("vers finales"));
    fireEvent.click(screen.getByTestId("onglet-tdm-matchs"));
    expect(screen.getByTestId("url").textContent).toBe("/table-de-marque");
  });

  it.each(["finales-vitesse", "finales-vitesse-gardiens", "mitraillette"])("lien direct vers la vue J2 « %s »", (vue) => {
    rendre(`/table-de-marque?onglet=challenge&vue=${vue}`);
    expect(screen.getByTestId("ecran-challenge-stub")).toHaveAttribute("data-vue", vue);
  });

  it("vue inconnue dans l'URL : repli sur J1", () => {
    rendre("/table-de-marque?onglet=challenge&vue=autre");
    expect(screen.getByTestId("ecran-challenge-stub")).toHaveAttribute("data-vue", "j1");
  });

  it("ORGANISATEUR : mêmes onglets", () => {
    mockSession.mockReturnValue({ role: "ORGANISATEUR", token: "tok", isLoading: false });
    rendre("/table-de-marque?onglet=challenge");
    expect(screen.getByTestId("ecran-challenge-stub")).toBeInTheDocument();
  });

  it("visiteur ou RESPONSABLE_EQUIPE : ni onglets ni écran Challenge, même avec ?onglet=challenge", () => {
    mockSession.mockReturnValue({ role: "RESPONSABLE_EQUIPE", token: "tok", isLoading: false });
    rendre("/table-de-marque?onglet=challenge");
    expect(screen.queryByTestId("onglet-tdm-challenge")).toBeNull();
    expect(screen.queryByTestId("ecran-challenge-stub")).toBeNull();
  });
});
