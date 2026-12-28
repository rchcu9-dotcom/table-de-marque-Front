import type { FicheJoueur } from "../../../../api/challengeSaisie";
import { useEnregistrerResultatChamp } from "../../../../hooks/useChallengeSaisie";
import { formatSecondes } from "../../../../utils/chrono/formatChrono";
import { cleChronoJoueur, controlerTempsChamp } from "../../../../utils/challengeSaisie/controlesChamp";
import ChampTempsChrono from "./ChampTempsChrono";

type Props = {
  joueur: FicheJoueur;
  saisieOuverte: boolean;
  token: string;
  onSaisie: (saisieId: number | null, detail: string) => void;
};

/** Atelier 1 · Vitesse : temps au chrono, corrigeable à la main. */
export default function SaisieVitesse({ joueur, saisieOuverte, token, onSaisie }: Props) {
  const mutation = useEnregistrerResultatChamp(token);
  return (
    <ChampTempsChrono
      id={`${joueur.taJoueurId}-vitesse`}
      cleChrono={cleChronoJoueur(joueur.taJoueurId, "vitesse")}
      libelle="Temps (vitesse)"
      tempsRetenuMs={joueur.vitesse.tempsMs}
      saisi={joueur.vitesse.statut === "SAISI"}
      actif={saisieOuverte}
      enregistrement={mutation.isPending}
      erreurServeur={mutation.isError ? (mutation.error as Error).message : null}
      controler={(ms) => controlerTempsChamp("vitesse", ms)}
      onReinitialiser={() => mutation.reset()}
      onEnregistrer={(tempsMs, source, termine) =>
        mutation.mutate(
          { taJoueurId: joueur.taJoueurId, atelier: "vitesse", payload: { tempsMs, source } },
          {
            onSuccess: (r) => {
              termine();
              onSaisie(r.saisieId, `${formatSecondes(tempsMs)} s`);
            },
          },
        )
      }
    />
  );
}
