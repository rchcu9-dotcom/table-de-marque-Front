/**
 * Mitraillette des gardiens du J2 (spec challenge-saisie-j2-gardiens-vitesse-et-mitraillette)
 * pour le faux back et les tests de composants. Mêmes règles que le back : ordre inverse
 * des gammes (sans temps : en premier), buts × pénalité, dernier résultat retenu,
 * annulation de la dernière saisie, pénalité modifiable.
 */
import type { GardienMitraillette, Mitraillette } from "../../src/api/challengeSaisie";
import type { ReponseMock } from "./mock-challenge-finales";

export type MockGardienMitraillette = Omit<GardienMitraillette, "statut" | "buts">;

/** Ordre de passage attendu : 5 (sans temps), 4, 3, 2, 1. */
export function gardiensMitrailletteParDefaut(): MockGardienMitraillette[] {
  const temps = [21_000, 24_500, 28_000, 33_120, null];
  return temps.map((tempsGammesMs, i) => ({
    taJoueurId: 3001 + i,
    numero: i + 1,
    prenom: "Gardien",
    nom: `Mitraille${i + 1}`,
    taEquipeId: 10 + i,
    equipeNom: `Équipe ${i + 1}`,
    tempsGammesMs,
  }));
}

type Trace = { id: number; taJoueurId: number; nature: "RESULTAT" | "ABSENT" | "PRESENT"; buts: number | null; annulee: boolean };
export type MockMitraillette = {
  etat: () => Mitraillette;
  enregistrer: (taJoueurId: number, buts: unknown) => ReponseMock;
  presence: (taJoueurId: number, absent: boolean) => ReponseMock;
  annuler: (saisieId: number) => ReponseMock;
  changerPenalite: (s: number) => void;
  /** Écritures acceptées, dans l'ordre. */
  ecritures: Array<{ action: "resultat" | "presence" | "annuler"; taJoueurId: number; valeur?: unknown }>;
  traiter: (methode: string, chemin: string, corps: unknown, repondre: (status: number, corps: unknown) => void) => boolean;
};

/** Ids de saisie à part de ceux des ateliers du J1. */
const PREMIER_ID = 9001;

export function creerMockMitraillette(
  gardiens: MockGardienMitraillette[] = gardiensMitrailletteParDefaut(),
  saisieOuverte: () => boolean = () => true,
  /** Faux si le faux back des joueurs (feature 1) sert déjà les pénalités. */
  servirParametres = true,
): MockMitraillette {
  const traces: Trace[] = [];
  const ecritures: MockMitraillette["ecritures"] = [];
  let penaliteButS = 5;
  const temps = (g: MockGardienMitraillette) => g.tempsGammesMs ?? Number.MAX_SAFE_INTEGER;
  const derniere = (id: number) => traces.filter((t) => t.taJoueurId === id && !t.annulee).at(-1);

  const etat = (): Mitraillette => {
    const ordre = [...gardiens]
      .sort((a, b) => temps(b) - temps(a))
      .map((g): GardienMitraillette => {
        const t = derniere(g.taJoueurId);
        if (t?.nature === "RESULTAT") return { ...g, statut: "SAISI", buts: t.buts };
        return { ...g, statut: t?.nature === "ABSENT" ? "ABSENT" : "A_PASSER", buts: null };
      });
    const aPasser = ordre.filter((g) => g.statut === "A_PASSER");
    const saisis = ordre.filter((g) => g.statut === "SAISI");
    return {
      editionId: 3,
      saisieOuverte: saisieOuverte(),
      penaliteButS,
      gardiens: ordre,
      file: {
        enPiste: aPasser[0]?.taJoueurId ?? null,
        suivant: aPasser[1]?.taJoueurId ?? null,
        restants: aPasser.length,
        passes: saisis.length,
        total: ordre.length,
      },
      classement: saisis
        .sort((a, b) => a.buts! - b.buts! || temps(a) - temps(b))
        .map(({ statut: _statut, ...g }, i) => ({ ...g, buts: g.buts!, rang: i + 1, resultatMs: g.buts! * penaliteButS * 1000 })),
    };
  };

  const refus = (status: number, code: string, message: string): ReponseMock => ({ status, corps: { statusCode: status, code, message } });
  const verifier = (id: number): ReponseMock | null => {
    if (!saisieOuverte()) return refus(409, "CHALLENGE_NON_DEMARRE", "Le tournoi n’est pas démarré : la saisie du challenge n’est pas ouverte.");
    return gardiens.some((g) => g.taJoueurId === id) ? null : refus(404, "JOUEUR_INCONNU", "Joueur introuvable.");
  };
  const tracer = (t: Omit<Trace, "id" | "annulee">) => {
    const id = PREMIER_ID + traces.length;
    traces.push({ ...t, id, annulee: false });
    return id;
  };

  const enregistrer: MockMitraillette["enregistrer"] = (taJoueurId, buts) => {
    const r = verifier(taJoueurId);
    if (r) return r;
    if (!Number.isInteger(buts) || (buts as number) < 0 || (buts as number) > 50) {
      return refus(422, "BUTS_INVALIDES", "Buts encaissés : un nombre entier de 0 à 50.");
    }
    const saisieId = tracer({ taJoueurId, nature: "RESULTAT", buts: buts as number });
    ecritures.push({ action: "resultat", taJoueurId, valeur: buts });
    return { status: 200, corps: { saisieId, mitraillette: etat() } };
  };

  const presence: MockMitraillette["presence"] = (taJoueurId, absent) => {
    const r = verifier(taJoueurId);
    if (r) return r;
    if (derniere(taJoueurId)?.nature !== "RESULTAT") {
      tracer({ taJoueurId, nature: absent ? "ABSENT" : "PRESENT", buts: null });
      ecritures.push({ action: "presence", taJoueurId, valeur: absent });
    }
    return { status: 200, corps: etat() };
  };

  const annuler: MockMitraillette["annuler"] = (saisieId) => {
    const t = traces.find((x) => x.id === saisieId)!;
    if (derniere(t.taJoueurId)?.id !== saisieId) return refus(409, "SAISIE_DEPASSEE", "Une saisie plus récente existe pour ce joueur et cet atelier.");
    t.annulee = true;
    ecritures.push({ action: "annuler", taJoueurId: t.taJoueurId });
    // Comme le back : le passage J1 de l'équipe du gardien.
    const taEquipeId = gardiens.find((g) => g.taJoueurId === t.taJoueurId)!.taEquipeId;
    return {
      status: 201,
      corps: { passage: { editionId: 3, saisieOuverte: true, equipe: { taEquipeId, nom: "" }, gardiens: [], terminable: false } },
    };
  };

  const traiter: MockMitraillette["traiter"] = (methode, chemin, corps, repondre) => {
    const c = (corps ?? {}) as { buts?: unknown; absent?: boolean; penaliteButS?: number };
    const envoyer = (r: ReponseMock) => (repondre(r.status, r.corps), true);
    if (methode === "GET" && chemin === "/challenge-saisie/mitraillette") return envoyer({ status: 200, corps: etat() });
    const m = /^\/challenge-saisie\/mitraillette\/gardiens\/(\d+)\/(resultat|presence)$/.exec(chemin);
    if (methode === "PUT" && m) return envoyer(m[2] === "resultat" ? enregistrer(Number(m[1]), c.buts) : presence(Number(m[1]), c.absent === true));
    const a = /^\/challenge-saisie\/saisies\/(\d+)\/annuler$/.exec(chemin);
    if (methode === "POST" && a && traces.some((t) => t.id === Number(a[1]))) return envoyer(annuler(Number(a[1])));
    if (/^\/challenge-saisie\/editions\/\d+\/parametres$/.test(chemin)) {
      if (methode === "PUT" && typeof c.penaliteButS === "number") penaliteButS = c.penaliteButS;
      if (servirParametres) return envoyer({ status: 200, corps: { penalitePorteS: 5, penaliteButS, modifiable: true } });
    }
    return false;
  };

  return { etat, enregistrer, presence, annuler, changerPenalite: (s) => (penaliteButS = s), ecritures, traiter };
}
