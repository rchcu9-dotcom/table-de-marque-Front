import type { EffectifsMatch, MatchBut, MatchPenaliteActive } from "../../../../api/tableDeMarque";
import type { Controle } from "../../../../utils/controlesSaisie";
import { formatDuree, formatMmSs } from "../../../../utils/saisie";
import { cleEvenement, idLigneEvenement, type EvenementJournal } from "./evenements";

type Props = {
  buts: MatchBut[];
  penalites: MatchPenaliteActive[];
  effectifs: EffectifsMatch;
  controles: Controle[];
  /** Saisie ouverte (match démarré, résultat non validé) : « Corriger » et « Supprimer » actifs. */
  actif: boolean;
  estEnAttente: (cle: string) => boolean;
  onCorriger: (e: EvenementJournal) => void;
  onSupprimer: (e: EvenementJournal) => void;
  onAnnuler: (cle: string) => void;
};

/** Journal du match : buts et pénalités dans l'ordre du temps de jeu (spec §2.4). */
export default function JournalMatch({
  buts,
  penalites,
  effectifs,
  controles,
  actif,
  estEnAttente,
  onCorriger,
  onSupprimer,
  onAnnuler,
}: Props) {
  const equipes = [effectifs.equipe1, effectifs.equipe2];
  const equipe = (id: number) => equipes.find((e) => e.equipeId === id);
  const numero = (equipeId: number, joueurId: number | null | undefined) =>
    joueurId == null ? null : (equipe(equipeId)?.joueurs.find((j) => j.id === joueurId)?.numero ?? "?");

  const evenements: Array<EvenementJournal & { t: number; id: number }> = [
    ...buts.map((b) => ({ type: "but" as const, but: b, t: b.tempsJeuSecondes, id: b.id })),
    ...penalites.map((p) => ({ type: "penalite" as const, penalite: p, t: p.tempsJeuDebut, id: p.id })),
  ].sort((a, b) => a.t - b.t || a.id - b.id);

  if (evenements.length === 0) {
    return <p className="text-sm text-[var(--tdm-attenue)]">Aucun événement saisi.</p>;
  }

  return (
    <ol aria-label="Journal du match" className="space-y-1 min-w-0">
      {evenements.map((e) => {
        const cle = cleEvenement(e);
        const enAttente = estEnAttente(cle);
        const ctl = controles.filter((c) => c.cible?.type === e.type && c.cible.id === e.id);
        const niveau = ctl.some((c) => c.niveau === "bloquant") ? "bloquant" : ctl.length ? "alerte" : null;
        const eq = e.type === "but" ? e.but.equipeId : e.penalite.equipeId;
        const passes =
          e.type === "but"
            ? [e.but.assist1Id, e.but.assist2Id].filter((x) => x != null).map((x) => `n°${numero(eq, x)}`)
            : [];
        const texte =
          e.type === "but"
            ? `But · n°${numero(eq, e.but.buteurId)}${passes.length ? ` (passes ${passes.join(", ")})` : ""}`
            : `Pénalité · n°${numero(eq, e.penalite.joueurId)} · ${e.penalite.typePenaliteCode} ${formatDuree(e.penalite.dureeSecondes)}`;

        return (
          <li
            key={cle}
            id={idLigneEvenement(e.type, e.id)}
            data-testid={`journal-${cle}`}
            data-controle={niveau ?? undefined}
            className={`flex flex-wrap items-center gap-2 rounded px-2 py-1 text-sm min-w-0 ${
              niveau === "bloquant"
                ? "border border-red-500"
                : niveau === "alerte"
                  ? "border border-amber-500"
                  : "border border-transparent"
            } ${enAttente ? "opacity-60" : ""}`}
          >
            <span className="font-mono tabular-nums shrink-0">{formatMmSs(e.t)}</span>
            <span className="shrink-0 font-semibold min-w-0 truncate max-w-[8rem]">{equipe(eq)?.nom ?? "?"}</span>
            <span className={`min-w-0 flex-1 truncate ${enAttente ? "line-through" : ""}`}>{texte}</span>
            {enAttente ? (
              <button type="button" onClick={() => onAnnuler(cle)} className="shrink-0 underline">
                Annuler
              </button>
            ) : (
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={!actif}
                  onClick={() => onCorriger(e)}
                  className="underline disabled:opacity-40"
                >
                  Corriger
                </button>
                <button
                  type="button"
                  disabled={!actif}
                  onClick={() => onSupprimer(e)}
                  className="text-red-500 underline disabled:opacity-40"
                >
                  Supprimer
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
