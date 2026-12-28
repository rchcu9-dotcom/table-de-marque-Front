import { useCallback, useState } from "react";
import type { GardienMitraillette } from "../../../../api/challengeSaisie";
import {
  useEnregistrerMitraillette,
  useMarquerPresenceMitraillette,
  useMitraillette,
} from "../../../../hooks/useChallengeSaisie";
import { nomJoueur } from "../../../../utils/challengeSaisie/controlesChamp";
import { libelleButs } from "../../../../utils/challengeSaisie/controlesMitraillette";
import Spinner from "../../../ds/Spinner";
import ParametresChallengeDialog from "../ParametresChallengeDialog";
import BandeauAnnulation, { type DerniereSaisie } from "../joueurs/BandeauAnnulation";
import ClassementMitraillette from "./ClassementMitraillette";
import GardienEnPiste from "./GardienEnPiste";
import OrdrePassage from "./OrdrePassage";

type Props = { token: string };

/**
 * Mitraillette des gardiens (J2) : tous passent, du dernier au premier des
 * gammes du J1. Après « Enregistrer », le gardien suivant s'affiche.
 */
export default function EcranMitraillette({ token }: Props) {
  const mitraillette = useMitraillette(token);
  const enregistrer = useEnregistrerMitraillette(token);
  const presence = useMarquerPresenceMitraillette(token);
  const [aRepasser, setARepasser] = useState<number | null>(null);
  const [derniereSaisie, setDerniereSaisie] = useState<DerniereSaisie | null>(null);
  const [parametresOuverts, setParametresOuverts] = useState(false);
  const fermerBandeau = useCallback(() => setDerniereSaisie(null), []);

  if (mitraillette.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Spinner />
        <span>Chargement de la mitraillette…</span>
      </div>
    );
  }
  const m = mitraillette.data;
  // Une relecture en échec garde l'affichage, sauf sans aucune donnée.
  if (!m) {
    return (
      <p role="alert" data-testid="mitraillette-erreur" className="text-sm text-amber-500">
        {mitraillette.error instanceof Error ? mitraillette.error.message : "Mitraillette indisponible."}
      </p>
    );
  }

  const parId = (id: number | null) => m.gardiens.find((g) => g.taJoueurId === id) ?? null;
  // « Repasser » ne vaut que pour un gardien déjà passé (la saisie a pu être annulée depuis).
  const repasse = m.gardiens.find((g) => g.taJoueurId === aRepasser && g.statut === "SAISI") ?? null;
  const gardien = repasse ?? parId(m.file.enPiste);
  const enCours = enregistrer.isPending || presence.isPending;
  const erreur = enregistrer.error ?? presence.error;
  const nbAbsents = m.gardiens.filter((g) => g.statut === "ABSENT").length;

  const marquer = (taJoueurId: number, absent: boolean) => {
    enregistrer.reset();
    presence.mutate({ taJoueurId, absent });
  };
  const enregistrerButs = (g: GardienMitraillette, buts: number) => {
    presence.reset();
    enregistrer.mutate(
      { taJoueurId: g.taJoueurId, buts },
      {
        onSuccess: (r) => {
          setARepasser(null);
          setDerniereSaisie({
            saisieId: r.saisieId,
            libelle: `${nomJoueur(g)} · Mitraillette : ${libelleButs(buts)}`,
            a: Date.now(),
          });
        },
      },
    );
  };

  return (
    <div data-testid="ecran-mitraillette" className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-xl font-bold">
          Mitraillette · gardiens{" "}
          <span data-testid="mitraillette-avancement" className="text-sm font-normal text-[var(--tdm-attenue)]">
            {`${m.file.passes}/${m.file.total}`}
          </span>
        </h1>
        <button
          type="button"
          data-testid="mitraillette-parametres"
          aria-label="Pénalités du challenge"
          onClick={() => setParametresOuverts(true)}
          className="shrink-0 rounded border border-[var(--tdm-bord)] px-2 py-1 text-sm"
        >
          ⚙
        </button>
      </header>
      {!m.saisieOuverte && (
        <p data-testid="challenge-saisie-fermee" className="text-sm text-amber-500">
          Le tournoi n'est pas démarré : la saisie du challenge n'est pas ouverte.
        </p>
      )}
      {erreur && (
        <p role="alert" data-testid="mitraillette-refus" className="text-sm text-red-500">
          {erreur instanceof Error ? erreur.message : "Enregistrement impossible."}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {gardien ? (
            <GardienEnPiste
              key={gardien.taJoueurId}
              gardien={gardien}
              suivant={parId(m.file.suivant)}
              repasse={repasse !== null}
              penaliteButS={m.penaliteButS}
              saisieOuverte={m.saisieOuverte}
              enCours={enCours}
              onEnregistrer={(buts) => enregistrerButs(gardien, buts)}
              onAbsent={() => marquer(gardien.taJoueurId, true)}
              onFinRepasse={() => setARepasser(null)}
            />
          ) : m.file.total === 0 ? (
            <p className="text-sm text-[var(--tdm-attenue)]">Aucun gardien dans les équipes.</p>
          ) : (
            <p data-testid="mitraillette-terminee" className="text-sm font-semibold text-emerald-500">
              Mitraillette terminée{nbAbsents > 0 ? ` (${nbAbsents} absent${nbAbsents > 1 ? "s" : ""})` : ""}.
            </p>
          )}
          <ClassementMitraillette classement={m.classement} />
        </div>
        <div className="min-w-0 overflow-x-auto">
          <OrdrePassage
            gardiens={m.gardiens}
            affiche={gardien?.taJoueurId ?? null}
            desactive={!m.saisieOuverte || enCours}
            onRepasser={(id) => {
              enregistrer.reset();
              presence.reset();
              setARepasser(id);
            }}
            onFairePasser={(id) => marquer(id, false)}
          />
        </div>
      </div>
      <BandeauAnnulation saisie={derniereSaisie} token={token} onFermer={fermerBandeau} />
      {parametresOuverts && (
        <ParametresChallengeDialog
          editionId={m.editionId}
          token={token}
          onFermer={() => setParametresOuverts(false)}
        />
      )}
    </div>
  );
}
