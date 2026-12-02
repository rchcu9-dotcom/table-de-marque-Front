import type { AgendaGlaceItem, AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import type { MatchLiveEtat } from "../../../api/tableDeMarque";
import { surfacagePrecedant } from "../../../utils/filDeGlace";
import PreparationPanel from "../preparation/PreparationPanel";
import OuvrirMatchButton from "../preparation/OuvrirMatchButton";
import ProchainMatchCard from "./ProchainMatchCard";
import DernierResultatCard from "./DernierResultatCard";
import ClassementPouleCompact from "./ClassementPouleCompact";

type Props = {
  agenda: AgendaGlaceItem[];
  /** Prochain match à jouer (null : plus rien sur cette glace). */
  prochain: AgendaMatch | null;
  /** État live du prochain match (PLANIFIE ou ANNONCE). */
  etatProchain: string;
  dernier: AgendaMatch | null;
  token: string;
  onOuvert: (numMatch: number) => void;
  /** Réouverture du dernier résultat (feature 4). */
  onRouvert?: (numMatch: number) => void;
};

/**
 * Mode « Pas de match en cours ». AUCUN bouton de saisie n'est rendu ici
 * (critère 3) : prochain match, préparation, ouverture, dernier résultat, classement.
 */
export default function ModeEntreDeux({ agenda, prochain, etatProchain, dernier, token, onOuvert, onRouvert }: Props) {
  return (
    <div data-testid="mode-entre-deux" className="space-y-4 min-w-0">
      {prochain ? (
        <>
          <ProchainMatchCard
            match={prochain}
            surfacage={surfacagePrecedant(agenda, prochain.numMatch)}
            token={token}
          />
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] min-w-0">
            <PreparationPanel
              numMatch={prochain.numMatch}
              token={token}
              equipe1Nom={prochain.equipe1.nom}
              equipe2Nom={prochain.equipe2.nom}
            />
            <div className="min-w-0 flex items-start">
              <OuvrirMatchButton
                numMatch={prochain.numMatch}
                etat={etatProchain as MatchLiveEtat}
                token={token}
                onOuvert={() => onOuvert(prochain.numMatch)}
              />
            </div>
          </div>
        </>
      ) : (
        <p className="text-[var(--tdm-attenue)]">Tous les matchs de cette glace sont joués.</p>
      )}

      {dernier && <DernierResultatCard match={dernier} token={token} onRouvert={onRouvert} />}
      {(prochain ?? dernier) && <ClassementPouleCompact numMatch={(prochain ?? dernier)!.numMatch} />}
    </div>
  );
}
