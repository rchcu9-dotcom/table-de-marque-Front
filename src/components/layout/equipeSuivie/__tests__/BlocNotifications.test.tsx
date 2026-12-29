import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { EtatNotifications } from "../../../../providers/NotificationsProvider";

let notifications: EtatNotifications;
const activer = vi.fn(async () => {});
const desactiver = vi.fn(async () => {});
vi.mock("../../../../providers/NotificationsProvider", () => ({
  useNotifications: () => ({ notifications, activer, desactiver }),
}));
import BlocNotifications from "../BlocNotifications";

const rendre = (etat: EtatNotifications) => {
  notifications = etat;
  return render(<BlocNotifications />);
};
beforeEach(() => vi.clearAllMocks());

it("MASQUE : rien", () => {
  expect(rendre({ etat: "MASQUE" }).container).toBeEmptyDOMElement();
});

it.each<[EtatNotifications, string]>([
  [{ etat: "INCOMPATIBLE" }, "Ce navigateur ne permet pas les notifications. Essayez avec Chrome ou Firefox."],
  [{ etat: "REFUSE" }, "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis revenez ici."],
  [{ etat: "IOS_TROP_ANCIEN" }, "Les notifications demandent iOS 16.4 ou plus. Mettez votre appareil à jour, puis revenez ici."],
])("$etat : un message, aucun bouton", (etat, texte) => {
  rendre(etat);
  expect(screen.getByText(texte)).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("iPhone non installé : trois étapes, version minimale, équipe à rechoisir", () => {
  rendre({ etat: "IOS_A_INSTALLER" });
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByText(/Ouvrez le site dans Safari/)).toBeInTheDocument();
  expect(screen.getByText(/iOS 16\.4 ou plus.*choisir de nouveau/)).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("PROPOSE : « Me prévenir » active", () => {
  rendre({ etat: "PROPOSE" });
  expect(screen.getByText("Recevez une notification quand l'équipe est appelée, 15 minutes avant son repas et à chaque but de ses matchs.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Me prévenir" }));
  expect(activer).toHaveBeenCalledTimes(1);
});

it("EN_COURS : bouton annoncé désactivé, sans effet, qui garde le focus", () => {
  const { rerender } = rendre({ etat: "PROPOSE" });
  screen.getByRole("button", { name: "Me prévenir" }).focus();
  notifications = { etat: "EN_COURS" };
  rerender(<BlocNotifications />);
  const bouton = screen.getByRole("button", { name: "Activation…" });
  expect(bouton).toHaveAttribute("aria-disabled", "true");
  expect(bouton).not.toHaveAttribute("disabled");
  expect(bouton).toHaveFocus();
  fireEvent.click(bouton);
  expect(activer).not.toHaveBeenCalled();
});

it("ABONNE : équipe nommée, « Désactiver »", () => {
  rendre({ etat: "ABONNE", equipe: "Rennes" });
  expect(screen.getByText("Notifications activées pour Rennes")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Désactiver" }));
  expect(desactiver).toHaveBeenCalledTimes(1);
});

it.each([
  ["DEBIT", "Trop de demandes. Réessayez dans une minute."],
  ["AUTRE", "L'activation a échoué."],
] as const)("ERREUR %s : message et « Réessayer »", (motif, texte) => {
  rendre({ etat: "ERREUR", motif });
  expect(screen.getByText(texte)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
  expect(activer).toHaveBeenCalledTimes(1);
});
