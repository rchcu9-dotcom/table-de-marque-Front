import { ATELIERS_SAISIE_GARDIEN, type FicheGardien as Fiche } from "../../../../api/challengeSaisie";
import { useMarquerPresenceGardien } from "../../../../hooks/useChallengeSaisie";
import ChampChronoGardien from "./ChampChronoGardien";
import { CLASSE_STATUT_FICHE, LIBELLE_STATUT_FICHE } from "./statutFicheGardien";

type Props = {
  taEquipeId: number;
  fiche: Fiche;
  saisieOuverte: boolean;
  token: string;
};

/** Fiche d'un gardien : identité, statut, « Absent », et ses 2 ateliers chronométrés. */
export default function FicheGardien({ taEquipeId, fiche, saisieOuverte, token }: Props) {
  const presence = useMarquerPresenceGardien(taEquipeId, token);
  const peutMarquerAbsent = fiche.statut === "A_PASSER" || fiche.statut === "UN_SUR_DEUX";
  const peutFairePasser = ATELIERS_SAISIE_GARDIEN.some((a) => fiche.ateliers[a].statut === "ABSENT");

  return (
    <article
      data-testid={`fiche-gardien-${fiche.taJoueurId}`}
      data-statut={fiche.statut}
      className="rounded-lg border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] p-3 space-y-3"
    >
      <header className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="font-mono text-lg font-bold">#{fiche.numero}</span>
        <span className="min-w-0 truncate font-semibold">
          {fiche.prenom} {fiche.nom.toUpperCase()}
        </span>
        <span
          data-testid={`fiche-gardien-statut-${fiche.taJoueurId}`}
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${CLASSE_STATUT_FICHE[fiche.statut]}`}
        >
          {LIBELLE_STATUT_FICHE[fiche.statut]}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {peutMarquerAbsent && (
            <button
              type="button"
              data-testid={`fiche-gardien-absent-${fiche.taJoueurId}`}
              disabled={!saisieOuverte || presence.isPending}
              onClick={() => presence.mutate({ taJoueurId: fiche.taJoueurId, absent: true })}
              className="rounded border border-[var(--tdm-bord)] px-2 py-1 text-xs disabled:opacity-50"
            >
              Absent
            </button>
          )}
          {peutFairePasser && (
            <button
              type="button"
              data-testid={`fiche-gardien-faire-passer-${fiche.taJoueurId}`}
              disabled={!saisieOuverte || presence.isPending}
              onClick={() => presence.mutate({ taJoueurId: fiche.taJoueurId, absent: false })}
              className="rounded border border-[var(--tdm-bord)] px-2 py-1 text-xs disabled:opacity-50"
            >
              Le faire passer
            </button>
          )}
        </span>
      </header>
      {presence.isError && (
        <p role="alert" className="text-xs text-red-500">
          {presence.error instanceof Error ? presence.error.message : "Échec de l'enregistrement."}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {ATELIERS_SAISIE_GARDIEN.map((atelier) => (
          <ChampChronoGardien
            key={atelier}
            taEquipeId={taEquipeId}
            taJoueurId={fiche.taJoueurId}
            atelier={atelier}
            etatAtelier={fiche.ateliers[atelier]}
            saisieOuverte={saisieOuverte}
            token={token}
          />
        ))}
      </div>
    </article>
  );
}
