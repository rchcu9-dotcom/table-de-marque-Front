import { useMemo, useState } from "react";
import type { EffectifsMatch, ImpactResultat, MatchLiveDetail } from "../../../api/tableDeMarque";
import type { AgendaMatch } from "../../../api/tableDeMarqueAgenda";
import { useSupprimerBut, useSupprimerPenalite } from "../../../hooks/useMatchLive";
import { useReglesMatch } from "../../../hooks/useReglesMatch";
import { useSuppressionDifferee } from "../../../hooks/useSuppressionDifferee";
import { useTempsDeJeu } from "../../../hooks/useTempsDeJeu";
import {
  controleFinDeMatch,
  controlerJournal,
  niveauGlobal,
  type CibleControle,
  type ContexteControle,
} from "../../../utils/controlesSaisie";
import { penalitesEnCours, superiorite } from "../../../utils/penalitesEnCours";
import { formatMmSs, motifSaisieFermee, saisieAutorisee } from "../../../utils/saisie";
import { tempsDeJeuCourant } from "../../../utils/chrono";
import { statutChrono } from "../../../utils/statutChrono";
import ChronoDisplay from "../ChronoDisplay";
import ChronoEditForm from "../ChronoEditForm";
import MatchStateControls from "../MatchStateControls";
import AnnonceEffectifs from "../AnnonceEffectifs";
import PaveSaisie from "./PaveSaisie";
import NomEquipe from "./NomEquipe";
import LienFeuilleMatch from "../feuille/LienFeuilleMatch";
import OngletsDirect, { type OngletDirect } from "./saisie/OngletsDirect";
import PastilleControles from "./saisie/PastilleControles";
import ControlesPanel from "./saisie/ControlesPanel";
import JournalMatch from "./saisie/JournalMatch";
import {
  cleEvenement,
  idCorrige,
  idLigneEvenement,
  type EvenementJournal,
  type OuvertureSaisie,
  type SaisieOuverte,
} from "./saisie/evenements";
import PenalitesEnCours from "./saisie/PenalitesEnCours";
import ToastsAnnulation from "./saisie/ToastsAnnulation";
import ValidationPanel from "./validation/ValidationPanel";
import ImpactPanel from "./validation/ImpactPanel";
import RouvrirDialog from "./validation/RouvrirDialog";

type Props = {
  match: AgendaMatch;
  live: MatchLiveDetail | undefined;
  effectifs: EffectifsMatch | undefined;
  etat: string;
  token: string;
  /** Impact de la validation faite sur CE poste (onglet « Impact », feature 4). */
  impact?: ImpactResultat | null;
  /**
   * Validation lancée sur CE poste, réponse pas encore reçue : le panneau de validation reste
   * monté même si le SSE VALIDE arrive avant la réponse HTTP (sinon le succès serait perdu).
   */
  validationEnCours?: boolean;
  /** Clic sur « Valider » : l'écran retient la bascule jusqu'à l'affichage de l'impact. */
  onValidationDebut?: () => void;
  onValide?: (impact: ImpactResultat) => void;
  onValidationEchec?: () => void;
  /** « Passer au match suivant » / fin du délai / réouverture : libère la bascule. */
  onImpactTermine?: () => void;
};

/**
 * Mode « En direct » : tableau de score (calculé par le back depuis le journal), contrôles
 * du match, onglets « Saisie » (pavé, journal) et « Contrôles » (pastille), comptes à rebours
 * des pénalités. Spec tdm-saisie-ergonomique-et-controles. « Impact » : feature 4.
 */
export default function ModeEnDirect({
  match,
  live,
  effectifs,
  etat,
  token,
  impact = null,
  validationEnCours = false,
  onValidationDebut,
  onValide,
  onValidationEchec,
  onImpactTermine,
}: Props) {
  const numMatch = match.numMatch;
  const ml = live?.matchLive;
  const equipe1 = effectifs?.equipe1;
  const equipe2 = effectifs?.equipe2;
  const etatLive = (ml?.etat ?? etat) as Parameters<typeof MatchStateControls>[0]["etat"];
  const enPause = etat === "EN_PAUSE";
  // Mode « En direct » : le résultat n'est jamais acquis ici (feature 2).
  const actif = saisieAutorisee(etat, false);
  const motif = motifSaisieFermee(etat, false);

  const { data: regles } = useReglesMatch(numMatch, token);
  const tempsDeJeu = useTempsDeJeu(ml);
  // Calculé au clic : `tempsDeJeu`, rafraîchi chaque seconde, peut être en retard sur l'affichage.
  const lireOuverture = (): OuvertureSaisie => ({
    tempsSecondes: tempsDeJeuCourant(ml),
    chronoEnMarche: etat === "EN_COURS",
  });
  const [onglet, setOnglet] = useState<OngletDirect>("saisie");
  const [rouvrirOuvert, setRouvrirOuvert] = useState(false);
  // Un nouvel impact (validation sur ce poste) sélectionne d'office l'onglet « Impact ».
  const [impactVu, setImpactVu] = useState<ImpactResultat | null>(null);
  if (impact && impact !== impactVu) {
    setImpactVu(impact);
    setOnglet("impact");
  }
  const ongletAffiche: OngletDirect = onglet === "impact" && !impact ? "saisie" : onglet;
  const [saisie, setSaisie] = useState<SaisieOuverte>(null);
  const suppressions = useSuppressionDifferee();
  const { mutate: supprimerBut } = useSupprimerBut(numMatch);
  const { mutate: supprimerPenalite } = useSupprimerPenalite(numMatch);

  const buts = useMemo(() => live?.buts ?? [], [live]);
  const penalites = useMemo(() => live?.penalites ?? [], [live]);

  const ctx: ContexteControle | null =
    regles && effectifs
      ? { regles, effectifs, buts, penalites, etat, tempsEcouleSecondes: ml?.tempsEcouleSecondes ?? 0 }
      : null;
  const controles = ctx ? controlerJournal(ctx) : [];
  const niveau = niveauGlobal(controles);

  const enCours = penalitesEnCours(penalites, tempsDeJeu);
  const avantage = equipe1 && equipe2 ? superiorite(equipe1.equipeId, equipe2.equipeId, enCours, match.competitionType === "3v3" ? 3 : 5) : null;
  const equipeFavorisee = avantage ? [equipe1, equipe2].find((e) => e?.equipeId === avantage.equipeId) : null;

  const nomEquipe = (id: number) => [equipe1, equipe2].find((e) => e?.equipeId === id)?.nom ?? "?";

  const corriger = (e: EvenementJournal) => {
    setSaisie(
      e.type === "but"
        ? { type: "but", equipeId: e.but.equipeId, but: e.but }
        : { type: "penalite", equipeId: e.penalite.equipeId, penalite: e.penalite },
    );
  };

  const supprimer = (e: EvenementJournal) => {
    const cle = cleEvenement(e);
    if (e.type === "but") {
      suppressions.programmer({
        cle,
        libelle: `But de ${nomEquipe(e.but.equipeId)} (${formatMmSs(e.but.tempsJeuSecondes)}) supprimé`,
        executer: () => supprimerBut({ id: e.but.id, token }),
      });
    } else {
      suppressions.programmer({
        cle,
        libelle: `Pénalité de ${nomEquipe(e.penalite.equipeId)} (${formatMmSs(e.penalite.tempsJeuDebut)}) supprimée`,
        executer: () => supprimerPenalite({ id: e.penalite.id, token }),
      });
    }
    // Une correction ouverte sur cet événement n'a plus de sens.
    const id = e.type === "but" ? e.but.id : e.penalite.id;
    setSaisie((s) => (s && s.type === e.type && idCorrige(s) === id ? null : s));
  };

  const allerA = (cible: NonNullable<CibleControle>) => {
    setOnglet("saisie");
    const but = cible.type === "but" ? buts.find((b) => b.id === cible.id) : undefined;
    const penalite = cible.type === "penalite" ? penalites.find((p) => p.id === cible.id) : undefined;
    if (actif && but) corriger({ type: "but", but });
    if (actif && penalite) corriger({ type: "penalite", penalite });
    // Après le rendu de l'onglet « Saisie » : faire défiler jusqu'à la ligne du journal.
    const idLigne = idLigneEvenement(cible.type, cible.id);
    requestAnimationFrame(() =>
      document.getElementById(idLigne)?.scrollIntoView?.({ block: "center", behavior: "smooth" }),
    );
  };

  const avantTerminer = () =>
    regles ? (controleFinDeMatch(ml?.tempsEcouleSecondes ?? 0, regles)?.message ?? null) : null;

  return (
    <div data-testid="mode-en-direct" className="space-y-4 min-w-0">
      {/* Score A · chrono · score B, sur une seule ligne à toutes les largeurs. */}
      <section
        aria-label="Tableau de score"
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] p-3"
      >
        <div className="min-w-0 text-center space-y-1">
          <NomEquipe equipe={match.equipe1} className="block text-[clamp(0.75rem,3cqi,1.25rem)]" />
          <div data-testid="score-1" className="font-bold tabular-nums leading-none text-[clamp(2rem,12cqi,6rem)]">
            {ml?.score1Cache ?? 0}
          </div>
          {equipe1 && <PenalitesEnCours equipe={equipe1} enCours={enCours} />}
        </div>
        <div data-testid="chrono" data-ton={statutChrono(etat).ton}>
          <ChronoDisplay
            tempsEcouleSecondes={ml?.tempsEcouleSecondes ?? 0}
            chronoEnCours={ml?.chronoEnCours ?? false}
            chronoDerniereMajAt={ml?.chronoDerniereMajAt ?? null}
            tailleClassName="text-[clamp(1.25rem,7cqi,3.5rem)]"
            couleurClassName="text-[var(--tdm-ton-trait)]"
          />
        </div>
        <div className="min-w-0 text-center space-y-1">
          <NomEquipe equipe={match.equipe2} className="block text-[clamp(0.75rem,3cqi,1.25rem)]" />
          <div data-testid="score-2" className="font-bold tabular-nums leading-none text-[clamp(2rem,12cqi,6rem)]">
            {ml?.score2Cache ?? 0}
          </div>
          {equipe2 && <PenalitesEnCours equipe={equipe2} enCours={enCours} />}
        </div>
      </section>

      {avantage && equipeFavorisee && (
        <p data-testid="superiorite" role="status" className="rounded-lg bg-amber-500/15 px-3 py-1 text-center text-sm font-semibold text-amber-600">
          Supériorité numérique : {equipeFavorisee.nom} ({avantage.libelle})
        </p>
      )}

      <div className="tdm-zone-heritee space-y-3 min-w-0">
        <MatchStateControls numMatch={numMatch} etat={etatLive} token={token} avantTerminer={avantTerminer} />
        {/* Sans version : la page choisit (« après » dès TERMINE, sinon « avant »). */}
        <LienFeuilleMatch numMatch={numMatch} libelle="Feuille de match" />
        {enPause && ml && <ChronoEditForm numMatch={numMatch} tempsActuel={ml.tempsEcouleSecondes} token={token} />}
      </div>

      <OngletsDirect
        onglet={ongletAffiche}
        onChange={setOnglet}
        pastille={<PastilleControles niveau={niveau} nombre={controles.length} />}
        avecImpact={!!impact}
      />

      {ongletAffiche === "impact" && impact ? (
        <div id="panneau-impact" role="tabpanel" aria-labelledby="onglet-impact" className="min-w-0">
          <ImpactPanel
            impact={impact}
            onTermine={() => onImpactTermine?.()}
            onRouvrir={etat === "VALIDE" ? () => setRouvrirOuvert(true) : undefined}
          />
        </div>
      ) : ongletAffiche === "saisie" ? (
        <div id="panneau-saisie" role="tabpanel" aria-labelledby="onglet-saisie" className="space-y-4 min-w-0">
          {(etat === "TERMINE" || validationEnCours) && (
            <ValidationPanel
              numMatch={numMatch}
              token={token}
              score1={ml?.score1Cache ?? 0}
              score2={ml?.score2Cache ?? 0}
              effectifs={effectifs}
              controles={controles}
              onAller={allerA}
              onDebut={onValidationDebut}
              onValide={onValide}
              onEchec={onValidationEchec}
            />
          )}
          {equipe1 && equipe2 && (
            <PaveSaisie
              numMatch={numMatch}
              equipe1={equipe1}
              equipe2={equipe2}
              token={token}
              actif={actif}
              motif={motif}
              saisie={saisie}
              onSaisie={setSaisie}
              ctx={ctx}
              regles={regles}
              lireOuverture={lireOuverture}
            />
          )}
          {effectifs && (
            <section aria-label="Journal" className="space-y-2 min-w-0">
              <h3 className="text-sm font-medium">Journal</h3>
              <JournalMatch
                buts={buts}
                penalites={penalites}
                effectifs={effectifs}
                controles={controles}
                actif={actif}
                estEnAttente={suppressions.estEnAttente}
                onCorriger={corriger}
                onSupprimer={supprimer}
                onAnnuler={suppressions.annuler}
              />
            </section>
          )}
        </div>
      ) : (
        <div id="panneau-controles" role="tabpanel" aria-labelledby="onglet-controles" className="min-w-0">
          <ControlesPanel controles={controles} onAller={allerA} />
        </div>
      )}

      {equipe1 && equipe2 && (
        <details className="tdm-zone-heritee min-w-0 p-3">
          <summary className="text-sm font-medium cursor-pointer">Effectifs annoncés</summary>
          <div className="mt-2">
            <AnnonceEffectifs equipe1={equipe1} equipe2={equipe2} />
          </div>
        </details>
      )}

      <ToastsAnnulation enAttente={suppressions.enAttente} onAnnuler={suppressions.annuler} />

      {rouvrirOuvert && (
        <RouvrirDialog
          numMatch={numMatch}
          token={token}
          onFerme={() => setRouvrirOuvert(false)}
          onRouvert={() => {
            setRouvrirOuvert(false);
            setOnglet("saisie");
            onImpactTermine?.();
          }}
        />
      )}
    </div>
  );
}
