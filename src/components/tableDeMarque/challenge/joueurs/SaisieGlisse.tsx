import { useState } from "react";
import type { FicheJoueur } from "../../../../api/challengeSaisie";
import { useEnregistrerResultatChamp } from "../../../../hooks/useChallengeSaisie";
import {
  PORTES_MAX,
  PORTES_MIN,
  cleChronoJoueur,
  controlerPortes,
  controlerTempsChamp,
  libelleResultatGlisse,
} from "../../../../utils/challengeSaisie/controlesChamp";
import ChampTempsChrono from "./ChampTempsChrono";

type Props = {
  joueur: FicheJoueur;
  penalitePorteS: number;
  saisieOuverte: boolean;
  token: string;
  onSaisie: (saisieId: number | null, detail: string) => void;
};

/** Atelier 3 · Glisse & crosse : temps + compteur de portes manquées, résultat retenu affiché. */
export default function SaisieGlisse({ joueur, penalitePorteS, saisieOuverte, token, onSaisie }: Props) {
  const mutation = useEnregistrerResultatChamp(token);
  const [portes, setPortes] = useState<number>(joueur.glisse.portes ?? 0);
  const changer = (delta: number) =>
    setPortes((p) => Math.min(PORTES_MAX, Math.max(PORTES_MIN, p + delta)));

  const compteur = (
    <span className="flex items-center gap-1" data-testid={`portes-${joueur.taJoueurId}`}>
      <span className="text-xs text-[var(--tdm-attenue)]">Portes manquées</span>
      <button
        type="button"
        data-testid="portes-moins"
        aria-label="Une porte de moins"
        disabled={!saisieOuverte || portes <= PORTES_MIN}
        onClick={() => changer(-1)}
        className="h-8 w-8 rounded border border-[var(--tdm-bord)] font-bold disabled:opacity-50"
      >
        −
      </button>
      <span data-testid="portes-valeur" className="w-6 text-center font-mono text-lg font-bold">
        {portes}
      </span>
      <button
        type="button"
        data-testid="portes-plus"
        aria-label="Une porte de plus"
        disabled={!saisieOuverte || portes >= PORTES_MAX}
        onClick={() => changer(1)}
        className="h-8 w-8 rounded border border-[var(--tdm-bord)] font-bold disabled:opacity-50"
      >
        +
      </button>
    </span>
  );

  return (
    <div className="space-y-2">
      <ChampTempsChrono
        id={`${joueur.taJoueurId}-glisse`}
        cleChrono={cleChronoJoueur(joueur.taJoueurId, "glisse")}
        libelle="Temps (glisse & crosse)"
        tempsRetenuMs={joueur.glisse.tempsMs}
        saisi={joueur.glisse.statut === "SAISI"}
        actif={saisieOuverte}
        enregistrement={mutation.isPending}
        erreurServeur={mutation.isError ? (mutation.error as Error).message : null}
        controler={(ms) => {
          const t = controlerTempsChamp("glisse", ms);
          return t.ok ? controlerPortes(portes) : t;
        }}
        onReinitialiser={() => mutation.reset()}
        complement={compteur}
        onEnregistrer={(tempsMs, source, termine) =>
          mutation.mutate(
            { taJoueurId: joueur.taJoueurId, atelier: "glisse", payload: { tempsMs, portes, source } },
            {
              onSuccess: (r) => {
                termine();
                onSaisie(r.saisieId, libelleResultatGlisse(tempsMs, portes, penalitePorteS));
              },
            },
          )
        }
      />
      {joueur.glisse.statut === "SAISI" && joueur.glisse.tempsMs !== null && (
        <p data-testid="glisse-resultat" className="text-sm">
          Retenu :{" "}
          <span className="font-mono font-semibold">
            {libelleResultatGlisse(joueur.glisse.tempsMs, joueur.glisse.portes ?? 0, penalitePorteS)}
          </span>
        </p>
      )}
    </div>
  );
}
