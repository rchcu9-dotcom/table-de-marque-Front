import type { AgendaGlaceItem, AgendaMatch, AgendaSurfacage } from "../../api/tableDeMarqueAgenda";

/**
 * Agenda 2027 (fixture des critères 1 et 2 de la spec tdm-ecran-operateur-modes-et-fil-de-glace).
 * J1, grande glace (GG) : N°28 09:21 (acquis 3–1), surfaçage 09:48, N°29 10:08,
 * N°30 10:35, surfaçage 11:02, N°31 11:45 (place non résolue), N°32 12:12.
 * Un 3v3 sur la petite glace (PG) est intercalé dans le temps : il doit être ignoré.
 * J2 : N°40 09:00, pour les cas de changement de jour.
 */
export const iso = (hhmm: string, jour = "2027-05-22") => `${jour}T${hhmm}:00+02:00`;

export function match(numMatch: number, hhmm: string, overrides: Partial<AgendaMatch> = {}): AgendaMatch {
  return {
    type: "match",
    numMatch,
    debut: iso(hhmm),
    jour: "J1",
    surface: "GG",
    competitionType: "5v5",
    pouleCode: "A",
    pouleName: "Poule A",
    phase: "brassage",
    equipe1: { nom: `Équipe ${numMatch}A`, connue: true },
    equipe2: { nom: `Équipe ${numMatch}B`, connue: true },
    etat: "PLANIFIE",
    resultatAcquis: false,
    score1: null,
    score2: null,
    ...overrides,
  };
}

export function surfacage(numLigne: number, hhmm: string, overrides: Partial<AgendaSurfacage> = {}): AgendaSurfacage {
  return { type: "surfacage", numLigne, debut: iso(hhmm), jour: "J1", surface: "GG", ...overrides };
}

export function agenda2027(overrides: Record<number, Partial<AgendaMatch>> = {}): AgendaGlaceItem[] {
  const m = (n: number, h: string, o: Partial<AgendaMatch> = {}) => match(n, h, { ...o, ...overrides[n] });
  return [
    m(28, "09:21", { etat: "VALIDE", resultatAcquis: true, score1: 3, score2: 1, equipe1: { nom: "Brest", connue: true }, equipe2: { nom: "Tours", connue: true } }),
    surfacage(1029, "09:48"),
    m(29, "10:08", { equipe1: { nom: "Rennes", connue: true }, equipe2: { nom: "Nantes", connue: true } }),
    m(120, "10:20", { surface: "PG", competitionType: "3v3", pouleCode: null, pouleName: null }),
    m(30, "10:35", { equipe1: { nom: "Angers", connue: true }, equipe2: { nom: "Cholet", connue: true } }),
    surfacage(1031, "11:02"),
    m(31, "11:45", { pouleCode: "B", pouleName: "Poule B", equipe1: { nom: "Meudon", connue: true }, equipe2: { nom: "1er Poule A", connue: false } }),
    m(32, "12:12"),
    m(40, "09:00", { jour: "J2", debut: iso("09:00", "2027-05-23") }),
  ];
}
