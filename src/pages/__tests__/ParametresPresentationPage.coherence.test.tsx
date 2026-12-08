import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import type { PresentationArticle } from "../../api/presentation";
import type { StructureTournoi } from "../../api/tournoi";
import {
  article,
  structure2027,
  TEXTE_DATES_2027,
  TEXTE_FINALES_DIMANCHE,
} from "../../utils/__tests__/infosFormule.fixture";

/**
 * Spec ux-infos-coherence-avec-formule R2 / R2 bis / CA2 (Arch D4) : contrôle de
 * cohérence affiché dans /admin/presentation-tournoi, sans bloquer l'édition.
 */

let mockRole: string | null = "ORGANISATEUR";
let mockArticles: {
  data: PresentationArticle[] | undefined;
  isLoading: boolean;
  isError: boolean;
};
let mockStructure: { data: StructureTournoi | undefined };
const mutation = () => ({
  mutate: vi.fn(),
  mutateAsync: vi.fn(),
  isPending: false,
});

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ token: "jwt" }),
}));
vi.mock("../../hooks/useInscriptionSession", () => ({
  useInscriptionSession: () => ({
    role: mockRole,
    edition: null,
    isLoading: false,
  }),
}));
vi.mock("../../hooks/useStructureTournoi", () => ({
  useStructureTournoi: () => mockStructure,
}));
vi.mock("../../hooks/usePresentationArticles", () => ({
  usePresentationArticles: () => ({ ...mockArticles, refetch: vi.fn() }),
  useCreatePresentationArticle: mutation,
  useUpdatePresentationArticle: mutation,
  useDeletePresentationArticle: mutation,
  useDeplacerPresentationArticle: mutation,
  useUpdatePresentationGroupe: mutation,
  useDeplacerPresentationGroupe: mutation,
  useDeletePresentationGroupe: mutation,
}));
// L'éditeur d'articles a ses propres tests : remplacé par un repère.
vi.mock("../../components/admin/PresentationArticlesAdmin", () => ({
  default: ({ articles }: { articles: PresentationArticle[] }) => (
    <div data-testid="editeur-articles">{articles.length} articles</div>
  ),
}));

let ParametresPresentationPage: typeof import("../ParametresPresentationPage").default;

beforeEach(async () => {
  vi.resetModules();
  mockRole = "ORGANISATEUR";
  mockStructure = { data: structure2027() };
  mockArticles = {
    data: [
      article({
        id: 1,
        groupe: "Présentation",
        titre: "Informations",
        description: TEXTE_DATES_2027,
      }),
      article({
        id: 2,
        groupe: "Challenge",
        titre: "Dimanche : finales individuelles",
        description: TEXTE_FINALES_DIMANCHE,
      }),
      article({
        id: 3,
        description:
          "Chaque équipe jouera 6 matchs minimum et jusqu'à 7 matchs maximum.",
      }),
    ],
    isLoading: false,
    isError: false,
  };
  ({ default: ParametresPresentationPage } =
    await import("../ParametresPresentationPage"));
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ParametresPresentationPage />
    </MemoryRouter>,
  );
}

describe("/admin/presentation-tournoi — contrôle de cohérence", () => {
  it("CA2 : le texte actuel déclenche « 21:00 ≠ 21:35 », pas les finales du dimanche (R2 bis)", () => {
    renderPage();
    const items = screen.getAllByTestId("alerte-coherence-item");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("21:00 ≠ 21:35 (fin du samedi)");
    expect(items[0]).toHaveTextContent("Présentation / Informations");
    expect(screen.getByTestId("alerte-coherence")).not.toHaveTextContent(
      "finales",
    );
  });

  it("non bloquant : bandeau au-dessus de l'éditeur, toujours affiché", () => {
    renderPage();
    const bandeau = screen.getByTestId("alerte-coherence");
    const editeur = screen.getByTestId("editeur-articles");
    expect(editeur).toHaveTextContent("3 articles");
    expect(
      bandeau.compareDocumentPosition(editeur) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("texte corrigé avec jetons : « Texte cohérent » et aide des jetons avec leurs valeurs", () => {
    mockArticles.data = [
      article({
        id: 1,
        description:
          "Du {{jour1.date}} de {{jour1.heureDebut}} à {{jour1.heureFin}}.",
      }),
    ];
    renderPage();
    expect(screen.getByTestId("alerte-coherence-ok")).toBeInTheDocument();
    const aide = screen.getByTestId("alerte-coherence-jetons");
    expect(aide).toHaveTextContent("{{jour1.heureFin}}21:35");
    expect(aide).toHaveTextContent("{{nbMatchsMin}}6");
  });

  it("structure indisponible : ni bandeau ni confirmation, l'éditeur reste utilisable", () => {
    mockStructure = { data: undefined };
    renderPage();
    expect(screen.queryByTestId("alerte-coherence")).not.toBeInTheDocument();
    expect(screen.queryByTestId("alerte-coherence-ok")).not.toBeInTheDocument();
    expect(screen.getByTestId("editeur-articles")).toBeInTheDocument();
  });

  it("articles en chargement ou en erreur : pas de contrôle", () => {
    mockArticles = { data: undefined, isLoading: true, isError: false };
    const { unmount } = renderPage();
    expect(screen.queryByTestId(/^alerte-coherence/)).not.toBeInTheDocument();
    unmount();
    mockArticles = { data: undefined, isLoading: false, isError: true };
    renderPage();
    expect(screen.queryByTestId(/^alerte-coherence/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Impossible de charger le contenu de présentation."),
    ).toBeInTheDocument();
  });

  it("hors organisateur : page réservée, aucun contrôle affiché", () => {
    mockRole = "COACH";
    renderPage();
    expect(screen.getByText("Réservé à l'organisateur.")).toBeInTheDocument();
    expect(screen.queryByTestId(/^alerte-coherence/)).not.toBeInTheDocument();
  });
});
