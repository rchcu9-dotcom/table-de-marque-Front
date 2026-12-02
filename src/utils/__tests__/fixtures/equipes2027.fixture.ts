import type { Team } from "../../../api/team";

/**
 * Les 20 lignes réelles de `GET /equipes` sur la base locale `rchcu11_tournoi_test`
 * (édition 2027, relevé du 2026-12-02) : une ligne par équipe ET par poule.
 * - J1 : poule A (6) puis poule B (6) — 12 équipes distinctes ;
 * - J2 : Or E, Or F, Argent G, Argent H (2 lignes chacune), toutes en double.
 *
 * L'ordre est celui de l'API (tri par poule) : il fige l'hypothèse « première
 * ligne = poule J1 » de la spec accueil-equipes-selon-formule (§7).
 */
const ligne = (name: string, pouleCode: string, pouleName: string): Team => ({
  id: name,
  name,
  logoUrl: `http://localhost:5173/assets/logos/${name.toLowerCase().replace(/\s+/g, "-")}.png`,
  pouleCode,
  pouleName,
  rang: 1,
});

export const POULE_A_2027 = ["Champigny", "La Roche", "Dammarie", "Caen", "Neuilly", "Meudon"];
export const POULE_B_2027 = ["Brest", "Rennes", "Le Mans", "Meyrin", "Les Volants", "Tours"];

/** Ordre attendu après dédoublonnage : poule A puis poule B. */
export const EQUIPES_2027_ORDRE_ATTENDU = [...POULE_A_2027, ...POULE_B_2027];

export const EQUIPES_2027_LIGNES: Team[] = [
  ...POULE_A_2027.map((n) => ligne(n, "A", "Poule A")),
  ...POULE_B_2027.map((n) => ligne(n, "B", "Poule B")),
  ligne("Champigny", "E", "Or E"),
  ligne("Dammarie", "E", "Or E"),
  ligne("Brest", "F", "Or F"),
  ligne("Le Mans", "F", "Or F"),
  ligne("Neuilly", "G", "Argent G"),
  ligne("La Roche", "G", "Argent G"),
  ligne("Les Volants", "H", "Argent H"),
  ligne("Rennes", "H", "Argent H"),
];

/** Cas 2026 : 16 équipes distinctes, une ligne chacune (4 poules de 4). */
export const EQUIPES_2026_LIGNES: Team[] = Array.from({ length: 16 }, (_, i) =>
  ligne(`Equipe ${String(i + 1).padStart(2, "0")}`, "ABCD"[Math.floor(i / 4)], `Poule ${"ABCD"[Math.floor(i / 4)]}`),
);

/** Cas CA5 : 14 équipes distinctes (formule à 12 dépassée). */
export const EQUIPES_14_LIGNES: Team[] = [
  ...EQUIPES_2027_LIGNES,
  ligne("Annecy", "A", "Poule A"),
  ligne("Cergy", "B", "Poule B"),
];
