/**
 * Routes de la feature 1 (spec challenge-saisie-j1-ateliers-joueurs) pour le faux
 * back : joueurs de champ (vitesse, tir, glisse), fil des équipes, « Appeler »,
 * « Terminer le passage », annulation 8 s (15 s de tolérance), classement
 * provisoire et pénalités. Mêmes règles que le back (bornes, file par numéro,
 * avancement automatique, restauration à l'annulation).
 */

export type AtelierChamp = "vitesse" | "tir" | "glisse";
const ATELIERS: AtelierChamp[] = ["vitesse", "tir", "glisse"];
const BORNES: Record<"vitesse" | "glisse", [number, number]> = { vitesse: [8_000, 60_000], glisse: [8_000, 90_000] };

export type MockJoueurChamp = { taJoueurId: number; taEquipeId: number; numero: number; prenom: string; nom: string };
type Resultat = { tempsMs?: number; tirs?: [number, number, number]; portes?: number };
type Saisie = {
  id: number;
  taJoueurId: number;
  atelier: AtelierChamp;
  nature: "RESULTAT" | "ABSENT" | "PRESENT" | "ANNULATION";
  a: number;
  avant: Resultat | undefined;
  annuleId?: number;
};

export function joueursChampParDefaut(): MockJoueurChamp[] {
  return [
    { taJoueurId: 101, taEquipeId: 10, numero: 12, prenom: "Léo", nom: "Martin" },
    { taJoueurId: 102, taEquipeId: 10, numero: 4, prenom: "Zoé", nom: "Durand" },
    { taJoueurId: 103, taEquipeId: 10, numero: 7, prenom: "Max", nom: "Petit" },
    { taJoueurId: 201, taEquipeId: 11, numero: 9, prenom: "Lou", nom: "Bernard" },
  ];
}

export type MockChallengeJoueurs = {
  ecritures: Array<{ methode: string; url: string; corps: Record<string, unknown> }>;
  resultat: (taJoueurId: number, atelier: AtelierChamp) => Resultat | null;
  penalitePorteS: () => number;
  terminees: () => number[];
  /** Bloc joueurs du passage (fusionné dans la réponse de GET …/passage). */
  blocPassage: (taEquipeId: number) => Record<string, unknown>;
  traiter: (methode: string, chemin: string, corps: unknown, repondre: (status: number, corps: unknown) => void) => boolean;
};

export function creerMockChallengeJoueurs(
  joueurs: MockJoueurChamp[],
  equipes: { taEquipeId: number; nom: string; challengeA: string | null }[],
  saisieOuverte: () => boolean,
  /** Fiches gardiens de l'équipe (feature 2), reprises telles quelles dans le passage. */
  gardiensDe: (taEquipeId: number) => { numero: number; statut: string }[],
  maintenant: () => number = () => Date.now(),
): MockChallengeJoueurs {
  const resultats = new Map<string, Resultat>();
  const saisies: Saisie[] = [];
  const passages = new Map<number, { appeleeA: string | null; termineeA: string | null }>();
  const ecritures: MockChallengeJoueurs["ecritures"] = [];
  let penalitePorte = 5;
  let penaliteBut = 5;
  const cle = (id: number, a: AtelierChamp) => `${id}:${a}`;

  const annulees = () => new Set(saisies.filter((s) => s.nature === "ANNULATION").map((s) => s.annuleId));
  const derniere = (id: number, a: AtelierChamp) => {
    const ann = annulees();
    return saisies.filter((s) => s.taJoueurId === id && s.atelier === a && s.nature !== "ANNULATION" && !ann.has(s.id)).at(-1);
  };
  const etat = (j: MockJoueurChamp, a: AtelierChamp) => {
    const r = resultats.get(cle(j.taJoueurId, a));
    const d = derniere(j.taJoueurId, a);
    if (r) return { statut: "SAISI", saisieId: d?.nature === "RESULTAT" ? d.id : null };
    if (d?.nature === "ABSENT") return { statut: "ABSENT", saisieId: d.id };
    return { statut: "A_PASSER", saisieId: null };
  };
  const fiche = (j: MockJoueurChamp) => {
    const v = etat(j, "vitesse");
    const t = etat(j, "tir");
    const g = etat(j, "glisse");
    const rv = resultats.get(cle(j.taJoueurId, "vitesse"));
    const rt = resultats.get(cle(j.taJoueurId, "tir"));
    const rg = resultats.get(cle(j.taJoueurId, "glisse"));
    return {
      taJoueurId: j.taJoueurId,
      numero: j.numero,
      prenom: j.prenom,
      nom: j.nom,
      vitesse: { ...v, tempsMs: rv?.tempsMs ?? null },
      tir: { ...t, tirs: rt?.tirs ?? null, total: rt?.tirs ? rt.tirs[0] + rt.tirs[1] + rt.tirs[2] : null },
      glisse: {
        ...g,
        tempsMs: rg?.tempsMs ?? null,
        portes: rg ? (rg.portes ?? 0) : null,
        resultatMs: rg ? rg.tempsMs! + (rg.portes ?? 0) * penalitePorte * 1000 : null,
      },
      passe: [v, t, g].every((e) => e.statut !== "A_PASSER"),
    };
  };
  const joueursDe = (taEquipeId: number) =>
    joueurs.filter((j) => j.taEquipeId === taEquipeId).sort((a, b) => a.numero - b.numero).map(fiche);

  const blocPassage: MockChallengeJoueurs["blocPassage"] = (taEquipeId) => {
    const gardiens = gardiensDe(taEquipeId).map((g) => ({ numero: g.numero, passe: g.statut === "COMPLET" || g.statut === "ABSENT" }));
    const fiches = joueursDe(taEquipeId);
    const files = Object.fromEntries(
      ATELIERS.map((a) => {
        const aPasser = fiches.filter((f) => f[a].statut === "A_PASSER");
        return [
          a,
          {
            ordre: fiches.map((f) => f.taJoueurId),
            enPiste: aPasser[0]?.taJoueurId ?? null,
            suivant: aPasser[1]?.taJoueurId ?? null,
            restants: aPasser.length,
            absents: fiches.filter((f) => f[a].statut === "ABSENT").map((f) => f.taJoueurId),
          },
        ];
      }),
    ) as Record<AtelierChamp, { restants: number }>;
    const p = passages.get(taEquipeId);
    const commence = fiches.some((f) => ATELIERS.some((a) => f[a].statut !== "A_PASSER"));
    const manquantsJ = fiches.filter((f) => !f.passe).map((f) => f.numero);
    const manquantsG = gardiens.filter((g) => !g.passe).map((g) => g.numero);
    return {
      joueurs: fiches,
      files,
      atelierSuggere: ATELIERS.find((a) => files[a].restants > 0) ?? null,
      parametres: { penalitePorteS: penalitePorte },
      statut: p?.termineeA ? "TERMINEE" : commence ? "EN_COURS" : p?.appeleeA ? "APPELEE" : "A_VENIR",
      terminable: manquantsJ.length === 0 && manquantsG.length === 0,
      manquants: { joueurs: manquantsJ, gardiens: manquantsG },
    };
  };

  const fil = () => {
    const base = equipes.map((e) => ({ taEquipeId: e.taEquipeId, nom: e.nom, debut: e.challengeA, fin: null }));
    const iEnCours = base.findIndex((c) => !passages.get(c.taEquipeId)?.termineeA);
    const toutes = base.map((c, i) => {
      const p = passages.get(c.taEquipeId);
      const statut = p?.termineeA ? "TERMINEE" : i === iEnCours ? "EN_COURS" : p?.appeleeA ? "APPELEE" : "A_VENIR";
      return { ...c, statut, appeleeA: p?.appeleeA ?? null, termineeA: p?.termineeA ?? null };
    });
    const limite = iEnCours >= 0 ? iEnCours : toutes.length;
    return {
      source: "ORDRE_EQUIPES",
      precedente: [...toutes.slice(0, limite)].reverse().find((c) => c.statut === "TERMINEE") ?? null,
      enCours: iEnCours >= 0 ? toutes[iEnCours] : null,
      suivantes: iEnCours >= 0 ? toutes.slice(iEnCours + 1).filter((c) => c.statut !== "TERMINEE").slice(0, 2) : [],
      toutes,
    };
  };

  const passageComplet = (taEquipeId: number) => ({
    editionId: 3,
    saisieOuverte: saisieOuverte(),
    equipe: { taEquipeId, nom: equipes.find((e) => e.taEquipeId === taEquipeId)?.nom ?? "" },
    gardiens: gardiensDe(taEquipeId),
    ...blocPassage(taEquipeId),
  });
  const ferme = (repondre: (s: number, c: unknown) => void) =>
    repondre(409, { code: "CHALLENGE_NON_DEMARRE", message: "Le tournoi n’est pas démarré : la saisie du challenge n’est pas ouverte." });

  const traiter: MockChallengeJoueurs["traiter"] = (methode, chemin, corps, repondre) => {
    const c = (corps ?? {}) as Record<string, unknown>;
    if (methode === "GET" && chemin === "/challenge-saisie/fil") return (repondre(200, fil()), true);

    const action = /^\/challenge-saisie\/equipes\/(\d+)\/(appeler|terminer)$/.exec(chemin);
    if (methode === "POST" && action) {
      ecritures.push({ methode, url: chemin, corps: c });
      if (!saisieOuverte()) return (ferme(repondre), true);
      const id = Number(action[1]);
      const p = passages.get(id) ?? { appeleeA: null, termineeA: null };
      if (action[2] === "appeler") {
        passages.set(id, { ...p, appeleeA: p.appeleeA ?? new Date(maintenant()).toISOString() });
      } else {
        const b = blocPassage(id);
        if (!b.terminable) {
          const m = b.manquants as { joueurs: number[]; gardiens: number[] };
          repondre(409, {
            code: "PASSAGE_INCOMPLET",
            message: "Passage incomplet : chaque joueur doit avoir ses ateliers saisis ou être marqué absent.",
            ...m,
          });
          return true;
        }
        passages.set(id, { ...p, termineeA: new Date(maintenant()).toISOString() });
      }
      repondre(200, fil());
      return true;
    }

    const champ = /^\/challenge-saisie\/joueurs\/(\d+)\/champ\/(\w+)(\/presence)?$/.exec(chemin);
    if (methode === "PUT" && champ) {
      ecritures.push({ methode, url: chemin, corps: c });
      if (!saisieOuverte()) return (ferme(repondre), true);
      const j = joueurs.find((x) => x.taJoueurId === Number(champ[1]));
      const atelier = champ[2] as AtelierChamp;
      if (!j) return (repondre(404, { code: "JOUEUR_INCONNU", message: "Joueur introuvable." }), true);
      if (!ATELIERS.includes(atelier)) return (repondre(400, { message: "atelier invalide" }), true);
      const k = cle(j.taJoueurId, atelier);
      if (champ[3]) {
        const statut = etat(j, atelier).statut;
        const aEcrire = statut !== "SAISI" && (c.absent ? statut !== "ABSENT" : statut === "ABSENT");
        let saisieId: number | null = null;
        if (aEcrire) {
          saisieId = saisies.length + 1;
          saisies.push({ id: saisieId, taJoueurId: j.taJoueurId, atelier, nature: c.absent ? "ABSENT" : "PRESENT", a: maintenant(), avant: undefined });
        }
        repondre(200, { saisieId, passage: passageComplet(j.taEquipeId) });
        return true;
      }
      let r: Resultat;
      if (atelier === "tir") {
        const tirs = c.tirs as number[] | undefined;
        if (!Array.isArray(tirs) || tirs.length !== 3 || !tirs.every((t) => [0, 1, 2, 3].includes(t))) {
          repondre(422, { code: "TIRS_INCOMPLETS", message: "Les 3 tirs doivent être notés (0, 1, 2 ou 3)." });
          return true;
        }
        r = { tirs: tirs as [number, number, number] };
      } else {
        const t = c.tempsMs as number;
        const [min, max] = BORNES[atelier];
        if (!Number.isInteger(t) || t < min || t > max) {
          repondre(422, { code: "TEMPS_HORS_BORNES", message: `Vérifie la saisie (entre ${min / 1000} et ${max / 1000} s).` });
          return true;
        }
        const portes = (c.portes as number | undefined) ?? 0;
        if (atelier === "glisse" && (!Number.isInteger(portes) || portes < 0 || portes > 10)) {
          repondre(422, { code: "PORTES_HORS_BORNES", message: "Portes manquées : de 0 à 10." });
          return true;
        }
        r = atelier === "glisse" ? { tempsMs: t, portes } : { tempsMs: t };
      }
      const id = saisies.length + 1;
      saisies.push({ id, taJoueurId: j.taJoueurId, atelier, nature: "RESULTAT", a: maintenant(), avant: resultats.get(k) });
      resultats.set(k, r);
      repondre(200, { saisieId: id, passage: passageComplet(j.taEquipeId) });
      return true;
    }

    const annul = /^\/challenge-saisie\/saisies\/(\d+)\/annuler$/.exec(chemin);
    if (methode === "POST" && annul) {
      ecritures.push({ methode, url: chemin, corps: c });
      if (!saisieOuverte()) return (ferme(repondre), true);
      const s = saisies.find((x) => x.id === Number(annul[1]));
      if (!s) return (repondre(404, { code: "SAISIE_INCONNUE", message: "Saisie introuvable." }), true);
      const refus = (code: string, message: string) => (repondre(409, { code, message }), true);
      if (s.nature !== "RESULTAT" && s.nature !== "ABSENT") return refus("NON_ANNULABLE", "Cette saisie ne peut pas être annulée.");
      if (annulees().has(s.id)) return refus("DEJA_ANNULEE", "Cette saisie est déjà annulée.");
      if (maintenant() - s.a > 15_000) return refus("ANNULATION_EXPIREE", "Le délai d’annulation est dépassé. Corrige depuis la fiche du joueur.");
      if (derniere(s.taJoueurId, s.atelier)?.id !== s.id) return refus("SAISIE_DEPASSEE", "Une saisie plus récente existe pour ce joueur et cet atelier.");
      if (s.nature === "RESULTAT") {
        const k = cle(s.taJoueurId, s.atelier);
        if (s.avant) resultats.set(k, s.avant);
        else resultats.delete(k);
      }
      saisies.push({ id: saisies.length + 1, taJoueurId: s.taJoueurId, atelier: s.atelier, nature: "ANNULATION", a: maintenant(), avant: undefined, annuleId: s.id });
      const j = joueurs.find((x) => x.taJoueurId === s.taJoueurId)!;
      repondre(200, { passage: passageComplet(j.taEquipeId) });
      return true;
    }

    const classement = /^\/challenge-saisie\/champ\/(\w+)\/classement$/.exec(chemin);
    if (methode === "GET" && classement) {
      const a = classement[1] as AtelierChamp;
      const lignes = joueurs
        .flatMap((j) => {
          const r = resultats.get(cle(j.taJoueurId, a));
          if (!r) return [];
          const score =
            a === "tir" ? r.tirs!.reduce((x, y) => x + y, 0) : a === "glisse" ? r.tempsMs! + (r.portes ?? 0) * penalitePorte * 1000 : r.tempsMs!;
          return [{ j, score }];
        })
        .sort((x, y) => (a === "tir" ? y.score - x.score : x.score - y.score))
        .slice(0, 5)
        .map(({ j, score }, i) => ({
          rang: i + 1,
          taJoueurId: j.taJoueurId,
          numero: j.numero,
          prenom: j.prenom,
          nom: j.nom,
          equipe: equipes.find((e) => e.taEquipeId === j.taEquipeId)?.nom ?? "",
          score,
        }));
      repondre(200, lignes);
      return true;
    }

    const params = /^\/challenge-saisie\/editions\/(\d+)\/parametres$/.exec(chemin);
    if (params) {
      if (methode === "PUT") {
        ecritures.push({ methode, url: chemin, corps: c });
        const ok = (v: unknown) => v === undefined || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 30);
        if (!ok(c.penalitePorteS) || !ok(c.penaliteButS)) {
          repondre(422, { code: "PENALITE_INVALIDE", message: "Pénalité : un nombre entier de secondes, de 0 à 30." });
          return true;
        }
        if (c.penalitePorteS !== undefined) penalitePorte = c.penalitePorteS as number;
        if (c.penaliteButS !== undefined) penaliteBut = c.penaliteButS as number;
      }
      if (methode === "GET" || methode === "PUT") {
        repondre(200, { penalitePorteS: penalitePorte, penaliteButS: penaliteBut, modifiable: true });
        return true;
      }
    }
    return false;
  };

  return {
    ecritures,
    resultat: (id, a) => resultats.get(cle(id, a)) ?? null,
    penalitePorteS: () => penalitePorte,
    terminees: () => [...passages.entries()].filter(([, p]) => p.termineeA).map(([id]) => id),
    blocPassage,
    traiter,
  };
}
