import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import EditionMessagesAccordion from "../EditionMessagesAccordion";

function renderOpen() {
  const onChange = vi.fn();
  render(<EditionMessagesAccordion values={{}} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: /Messages du parcours d'inscription/ }));
  return { onChange };
}

describe("EditionMessagesAccordion — hint {{frais}} (CA8)", () => {
  it("affiche un texte d'aide sous le champ « Message paiement attendu » mentionnant {{frais}}", () => {
    renderOpen();

    expect(
      screen.getByText(/Le jeton \{\{frais\}\} sera remplacé par le tarif d'inscription/),
    ).toBeInTheDocument();
  });

  it("n'affiche pas de texte d'aide pour les autres champs (ex. « Message liste d'attente »)", () => {
    renderOpen();

    const labelListeAttente = screen.getByText("Message liste d'attente");
    const label = labelListeAttente.closest("label");
    expect(label?.querySelector("span.italic")).toBeNull();
  });
});

// Spec ajouter-dans-mails-paiement-attendu-note-merci-de-confirmer- (P6, CA6).
describe("EditionMessagesAccordion — note paiement attendu", () => {
  const LIBELLE = "Note paiement attendu (urgence / non-remboursement)";
  const NOTE = "NOTE : vite.\n\nNOTE 2 : tableau à {{nbEquipes}} équipes.";

  function champNote() {
    const label = screen.getByText(LIBELLE).closest("label");
    return label?.querySelector("textarea") as HTMLTextAreaElement;
  }

  it("compte le nouveau champ dans le titre (16 messages)", () => {
    render(<EditionMessagesAccordion values={{}} onChange={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: /Messages du parcours d'inscription \(16\)/ }),
    ).toBeInTheDocument();
  });

  it("place le champ juste après « Informations chèque (2) »", () => {
    renderOpen();
    const libelles = Array.from(document.querySelectorAll("label")).map((l) =>
      l.firstChild?.textContent?.trim(),
    );
    const i = libelles.indexOf("Informations chèque (2)");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(libelles[i + 1]).toBe(LIBELLE);
  });

  it("affiche l'aide mentionnant le mail et les jetons {{frais}} / {{nbEquipes}}", () => {
    renderOpen();
    const aide = screen.getByText(LIBELLE).closest("label")?.querySelector("span.italic");
    expect(aide?.textContent).toBe(
      "Affiché sous les informations chèque (mêmes statuts) et repris dans le mail. Jetons : {{frais}}, {{nbEquipes}}.",
    );
  });

  it("affiche la valeur existante, paragraphes compris", () => {
    render(
      <EditionMessagesAccordion values={{ msgPaiementAttenduNote: NOTE }} onChange={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Messages du parcours d'inscription/ }));
    expect(champNote().value).toBe(NOTE);
  });

  it("une saisie appelle onChange('msgPaiementAttenduNote', valeur)", () => {
    const { onChange } = renderOpen();
    fireEvent.change(champNote(), { target: { value: "Nouvelle note" } });
    expect(onChange).toHaveBeenCalledWith("msgPaiementAttenduNote", "Nouvelle note");
  });

  it("vider le champ transmet une chaîne vide", () => {
    const onChange = vi.fn();
    render(
      <EditionMessagesAccordion values={{ msgPaiementAttenduNote: NOTE }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Messages du parcours d'inscription/ }));
    fireEvent.change(champNote(), { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("msgPaiementAttenduNote", "");
  });

  it("valeur null : champ vide", () => {
    render(
      <EditionMessagesAccordion values={{ msgPaiementAttenduNote: null }} onChange={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Messages du parcours d'inscription/ }));
    expect(champNote().value).toBe("");
  });

  it("en lecture seule (paramètres figés), le champ n'est pas modifiable", () => {
    render(
      <EditionMessagesAccordion
        values={{ msgPaiementAttenduNote: NOTE }}
        onChange={vi.fn()}
        readOnly
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Messages du parcours d'inscription/ }));
    expect(champNote()).toHaveAttribute("readonly");
  });
});
