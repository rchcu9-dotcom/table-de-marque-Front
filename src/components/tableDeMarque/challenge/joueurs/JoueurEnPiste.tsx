import type { AtelierSaisieChamp, FicheJoueur } from "../../../../api/challengeSaisie";
import { useMarquerPresenceChamp } from "../../../../hooks/useChallengeSaisie";
import { LIBELLE_ATELIER_CHAMP, nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import SaisieVitesse from "./SaisieVitesse";
import SaisieTir from "./SaisieTir";
import SaisieGlisse from "./SaisieGlisse";

type Props = {
  atelier: AtelierSaisieChamp;
  joueur: FicheJoueur | null;
  suivant: FicheJoueur | null;
  /** Mode « Repasser / corriger » (joueur choisi dans la liste). */
  correction: boolean;
  penalitePorteS: number;
  saisieOuverte: boolean;
  token: string;
  onSaisie: (saisieId: number | null, libelle: string) => void;
  onFinCorrection: () => void;
};

/** Joueur en piste de l'atelier courant, sa saisie et « Absent ». */
export default function JoueurEnPiste({
  atelier,
  joueur,
  suivant,
  correction,
  penalitePorteS,
  saisieOuverte,
  token,
  onSaisie,
  onFinCorrection,
}: Props) {
  const presence = useMarquerPresenceChamp(token);

  if (!joueur) {
    return (
      <p data-testid="joueur-en-piste-vide" className="text-sm text-emerald-500">
        Tous les joueurs sont passés à l'atelier {LIBELLE_ATELIER_CHAMP[atelier]}.
      </p>
    );
  }

  const apresSaisie = (saisieId: number | null, detail: string) => {
    onSaisie(saisieId, `${nomJoueur(joueur)} · ${LIBELLE_ATELIER_CHAMP[atelier]} : ${detail}`);
    if (correction) onFinCorrection();
  };

  const props = { joueur, saisieOuverte, token, onSaisie: apresSaisie };
  const etat = joueur[atelier];

  return (
    <section
      data-testid="joueur-en-piste"
      data-joueur={joueur.taJoueurId}
      className="rounded-lg border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] p-3 space-y-3"
    >
      <header className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="text-xs uppercase text-[var(--tdm-attenue)]">
          {correction ? "Repasser / corriger" : "En piste"}
        </span>
        <span className="min-w-0 truncate text-lg font-bold">{nomJoueur(joueur)}</span>
        <span className="ml-auto flex items-center gap-2">
          {etat.statut === "A_PASSER" && (
            <button
              type="button"
              data-testid="joueur-absent"
              disabled={!saisieOuverte || presence.isPending}
              onClick={() =>
                presence.mutate(
                  { taJoueurId: joueur.taJoueurId, atelier, absent: true },
                  { onSuccess: (r) => apresSaisie(r.saisieId, "absent") },
                )
              }
              className="rounded border border-[var(--tdm-bord)] px-2 py-1 text-xs disabled:opacity-50"
            >
              Absent
            </button>
          )}
          {correction && (
            <button
              type="button"
              data-testid="joueur-fin-correction"
              onClick={onFinCorrection}
              className="text-xs text-[var(--tdm-attenue)] underline"
            >
              Retour au joueur en piste
            </button>
          )}
        </span>
      </header>
      {atelier === "vitesse" && <SaisieVitesse key={joueur.taJoueurId} {...props} />}
      {atelier === "tir" && <SaisieTir key={joueur.taJoueurId} {...props} />}
      {atelier === "glisse" && (
        <SaisieGlisse key={joueur.taJoueurId} {...props} penalitePorteS={penalitePorteS} />
      )}
      {presence.isError && (
        <p role="alert" className="text-xs text-red-500">
          {presence.error instanceof Error ? presence.error.message : "Échec de l'enregistrement."}
        </p>
      )}
      {!correction && suivant && (
        <p data-testid="joueur-suivant" className="text-xs text-[var(--tdm-attenue)]">
          Suivant : {nomJoueur(suivant)}
        </p>
      )}
    </section>
  );
}
