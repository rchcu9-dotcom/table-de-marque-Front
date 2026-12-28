import type { CarteFil, FilChallenge, PassageEquipe } from "../../../../api/challengeSaisie";
import { useAppelerEquipe, useTerminerPassage } from "../../../../hooks/useChallengeSaisie";

type Props = {
  fil: FilChallenge;
  /** Équipe affichée (en cours par défaut, ou choisie). */
  taEquipeId: number | null;
  passage: PassageEquipe | undefined;
  saisieOuverte: boolean;
  token: string;
  onOuvrir: (taEquipeId: number) => void;
};

const LIBELLE_STATUT: Record<CarteFil["statut"], string> = {
  A_VENIR: "à venir",
  APPELEE: "appelée",
  EN_COURS: "en cours",
  TERMINEE: "terminée",
};

function heure(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
}

/** Fil des équipes : précédente, en cours, 2 suivantes ; appeler et terminer le passage. */
export default function FilEquipes({ fil, taEquipeId, passage, saisieOuverte, token, onOuvrir }: Props) {
  const appeler = useAppelerEquipe(token);
  const terminer = useTerminerPassage(token);
  const cartes = [fil.precedente, fil.enCours, ...fil.suivantes].filter((c): c is CarteFil => c !== null);

  const manquants = passage?.manquants;
  const infobulle =
    manquants && (manquants.joueurs.length > 0 || manquants.gardiens.length > 0)
      ? [
          manquants.joueurs.length > 0 ? `Joueurs à passer : n° ${manquants.joueurs.join(", ")}` : "",
          manquants.gardiens.length > 0 ? `Gardiens à passer : n° ${manquants.gardiens.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : undefined;
  const erreur = terminer.error ?? appeler.error;

  if (cartes.length === 0) {
    return <p className="text-sm text-[var(--tdm-attenue)]">Aucune équipe au challenge.</p>;
  }

  return (
    <section data-testid="fil-equipes" className="space-y-2">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {cartes.map((c) => {
          const ouverte = c.taEquipeId === taEquipeId;
          const estEnCours = fil.enCours?.taEquipeId === c.taEquipeId;
          return (
            <article
              key={c.taEquipeId}
              data-testid={`carte-fil-${c.taEquipeId}`}
              data-statut={c.statut}
              className={`min-w-[11rem] rounded-lg border p-2 text-sm ${
                ouverte ? "border-[var(--tdm-accent,#2563eb)]" : "border-[var(--tdm-bord)]"
              } ${c.statut === "TERMINEE" ? "opacity-60" : ""}`}
            >
              <button type="button" onClick={() => onOuvrir(c.taEquipeId)} className="block w-full text-left">
                <span className="block text-xs text-[var(--tdm-attenue)]">
                  {[heure(c.debut), LIBELLE_STATUT[c.statut]].filter(Boolean).join(" · ")}
                </span>
                <span className="block truncate font-semibold">{c.nom}</span>
              </button>
              <div className="mt-1 flex gap-2">
                {(c.statut === "A_VENIR" || c.statut === "EN_COURS") && !c.appeleeA && (
                  <button
                    type="button"
                    data-testid={`appeler-${c.taEquipeId}`}
                    disabled={!saisieOuverte || appeler.isPending}
                    onClick={() => appeler.mutate(c.taEquipeId)}
                    className="rounded border border-[var(--tdm-bord)] px-2 py-0.5 text-xs disabled:opacity-50"
                  >
                    Appeler au challenge
                  </button>
                )}
                {estEnCours && ouverte && (
                  <button
                    type="button"
                    data-testid={`terminer-${c.taEquipeId}`}
                    title={infobulle}
                    disabled={!saisieOuverte || terminer.isPending || !passage?.terminable}
                    onClick={() => terminer.mutate(c.taEquipeId)}
                    className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Terminer le passage
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {infobulle && !passage?.terminable && (
        <p data-testid="fil-manquants" className="text-xs text-[var(--tdm-attenue)]">
          {infobulle}
        </p>
      )}
      {erreur && (
        <p role="alert" className="text-xs text-red-500">
          {erreur instanceof Error ? erreur.message : "Action impossible."}
        </p>
      )}
    </section>
  );
}
