import type { AtelierSaisieGardien, EtatAtelier } from "../../../../api/challengeSaisie";
import { useEnregistrerTempsGardien } from "../../../../hooks/useChallengeSaisie";
import ChampTempsChrono from "../joueurs/ChampTempsChrono";
import {
  LIBELLE_ATELIER_GARDIEN,
  cleChronoGardien,
  controlerTemps,
} from "./statutFicheGardien";

type Props = {
  taEquipeId: number;
  taJoueurId: number;
  atelier: AtelierSaisieGardien;
  etatAtelier: EtatAtelier;
  saisieOuverte: boolean;
  token: string;
};

/**
 * Champ de temps d'un atelier gardien : adaptateur de ChampTempsChrono
 * (chrono partagé avec les joueurs de champ, feature 1). Le chrono vit dans le
 * store de module : il continue de tourner pendant la saisie des joueurs ou
 * d'un autre gardien.
 */
export default function ChampChronoGardien({
  taEquipeId,
  taJoueurId,
  atelier,
  etatAtelier,
  saisieOuverte,
  token,
}: Props) {
  const mutation = useEnregistrerTempsGardien(taEquipeId, token);
  const erreurServeur = mutation.isError
    ? mutation.error instanceof Error
      ? mutation.error.message
      : "Échec de l'enregistrement."
    : null;

  return (
    <ChampTempsChrono
      id={`${taJoueurId}-${atelier}`}
      cleChrono={cleChronoGardien(taJoueurId, atelier)}
      libelle={
        <>
          {LIBELLE_ATELIER_GARDIEN[atelier]}
          {etatAtelier.statut === "ABSENT" && " · absent"}
        </>
      }
      tempsRetenuMs={etatAtelier.tempsMs}
      saisi={etatAtelier.statut === "SAISI"}
      actif={saisieOuverte}
      enregistrement={mutation.isPending}
      erreurServeur={erreurServeur}
      controler={(ms) => controlerTemps(atelier, ms)}
      onReinitialiser={() => mutation.reset()}
      onEnregistrer={(tempsMs, source, termine) =>
        mutation.mutate({ taJoueurId, atelier, tempsMs, source }, { onSuccess: termine })
      }
    />
  );
}
