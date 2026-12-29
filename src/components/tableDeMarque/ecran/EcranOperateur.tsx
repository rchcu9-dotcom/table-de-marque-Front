import { useMemo, useState } from "react";
import "../../../styles/table-de-marque.css";
import type { AgendaGlaceItem, AgendaMatch, Glace } from "../../../api/tableDeMarqueAgenda";
import type { ImpactResultat } from "../../../api/tableDeMarque";
import { useAgendaGlace } from "../../../hooks/useAgendaGlace";
import { useMatchLive } from "../../../hooks/useMatchLive";
import { useEffectifsMatch } from "../../../hooks/useEffectifsMatch";
import { useThemeOperateur } from "../../../hooks/useThemeOperateur";
import {
  choisirMatchOuvert,
  dernierMatchDeLaGlace,
  dernierResultat,
  heure,
  matchSuivantNonAcquis,
  trouverMatch,
} from "../../../utils/filDeGlace";
import { modeOperateur, resultatAcquis, type ModeOperateur } from "../../../utils/modeOperateur";
import Spinner from "../../ds/Spinner";
import FilDeGlace from "./FilDeGlace";
import BandeauMode from "./BandeauMode";
import ModeEnDirect from "./ModeEnDirect";
import ModeEntreDeux from "./ModeEntreDeux";

type Props = {
  token: string;
  /**
   * Match demandé par lien profond (`/table-de-marque?match=N`), lu une seule fois
   * au montage. Inconnu de l'agenda (ou surfaçage) : ouverture automatique.
   */
  matchInitial?: number | null;
};

function libelleOption(m: AgendaMatch): string {
  return [
    `N°${m.numMatch}`,
    [m.jour, heure(m.debut)].filter(Boolean).join(" "),
    m.pouleName,
    `${m.equipe1.nom} – ${m.equipe2.nom}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function ChangerDeMatch({
  agenda,
  numMatch,
  onChoix,
}: {
  agenda: AgendaGlaceItem[];
  numMatch: number | null;
  onChoix: (m: AgendaMatch) => void;
}) {
  const matchs = agenda.filter((i): i is AgendaMatch => i.type === "match");
  return (
    <label className="flex items-center gap-2 min-w-0 text-sm">
      <span className="shrink-0 text-[var(--tdm-attenue)]">Changer de match</span>
      <select
        aria-label="Changer de match"
        value={numMatch ?? ""}
        onChange={(e) => {
          const m = matchs.find((x) => x.numMatch === Number(e.target.value));
          if (m) onChoix(m);
        }}
        className="min-w-0 flex-1 truncate rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 text-[var(--tdm-texte)]"
      >
        {matchs.map((m) => (
          <option key={m.numMatch} value={m.numMatch}>
            {libelleOption(m)}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Écran opérateur à deux modes (« En direct » / « Pas de match en cours ») et
 * fil de la glace. Ouvre automatiquement le match en cours, sinon le prochain
 * non acquis, et bascule de lui-même sur le suivant quand le résultat du match
 * ouvert devient acquis. Avec `matchInitial`, il s'ouvre d'abord sur ce match ;
 * l'URL n'est jamais réécrite (ni au changement de match, ni à la bascule).
 */
export default function EcranOperateur({ token, matchInitial = null }: Props) {
  const { theme, basculer } = useThemeOperateur();
  const { data: agenda, isLoading, isError } = useAgendaGlace(token);
  const [choix, setChoix] = useState<number | null>(matchInitial);
  const [glace, setGlace] = useState<Glace>("GG");

  // Ouverture automatique : glace choisie (GG par défaut), à défaut l'autre glace.
  // Tout est joué : le dernier match de la glace (fil, dernier résultat, classement).
  const auto = useMemo(() => {
    if (!agenda) return null;
    const autre: Glace = glace === "GG" ? "PG" : "GG";
    return (
      choisirMatchOuvert(agenda, glace) ??
      choisirMatchOuvert(agenda, autre) ??
      dernierMatchDeLaGlace(agenda, glace) ??
      dernierMatchDeLaGlace(agenda, autre)
    );
  }, [agenda, glace]);

  const ouvert = trouverMatch(agenda, choix) ?? auto;
  const numMatch = ouvert?.numMatch;
  const { data: live } = useMatchLive(numMatch);
  const { data: effectifs } = useEffectifsMatch(numMatch);

  // GET :n/live renvoie PLANIFIE par défaut sans ligne match_live : l'agenda
  // tranche alors (il connaît les résultats hérités de TA_MATCHS).
  const etatLive = live?.matchLive?.etat;
  const etat = etatLive && etatLive !== "PLANIFIE" ? etatLive : (ouvert?.etat ?? "PLANIFIE");
  // Validation sur CE poste (feature 4) : de « Valider » jusqu'à la fin de l'onglet Impact
  // (« Passer au match suivant » ou 30 s), le match reste « En direct » malgré VALIDE ; la
  // bascule part quand l'impact est libéré. Les autres postes basculent dès le SSE VALIDE.
  const [validationLocale, setValidationLocale] = useState<{
    numMatch: number;
    impact: ImpactResultat | null;
  } | null>(null);
  const retenu = !!ouvert && validationLocale?.numMatch === ouvert.numMatch;
  const acquis =
    !retenu && (resultatAcquis(etat) || (etat === "PLANIFIE" && !!ouvert?.resultatAcquis));
  const mode: ModeOperateur = retenu ? "en-direct" : acquis ? "entre-deux" : modeOperateur(etat);

  // Bascule automatique : seulement sur la TRANSITION non acquis → acquis du
  // match ouvert (ouvrir volontairement un match déjà acquis ne bascule pas).
  const [suivi, setSuivi] = useState<{ num: number; acquis: boolean } | null>(null);
  if (ouvert && (suivi?.num !== ouvert.numMatch || suivi.acquis !== acquis)) {
    const passeAAcquis = suivi?.num === ouvert.numMatch && !suivi.acquis && acquis;
    setSuivi({ num: ouvert.numMatch, acquis });
    if (passeAAcquis && agenda) {
      const suivant = matchSuivantNonAcquis(agenda, ouvert.numMatch);
      if (suivant) setChoix(suivant.numMatch);
    }
  }

  const ouvrir = (m: AgendaMatch) => {
    setValidationLocale(null);
    setGlace(m.surface);
    setChoix(m.numMatch);
  };

  let contenu;
  if (isLoading) {
    contenu = (
      <div className="flex items-center gap-2 text-sm">
        <Spinner />
        <span>Chargement de l'agenda…</span>
      </div>
    );
  } else if (isError || !agenda) {
    contenu = <p className="text-red-500">Agenda de la glace indisponible.</p>;
  } else if (!ouvert) {
    contenu = <p className="text-[var(--tdm-attenue)]">Aucun match dans l'agenda.</p>;
  } else {
    const prochain = acquis ? matchSuivantNonAcquis(agenda, ouvert.numMatch) : ouvert;
    const dernier = acquis ? ouvert : dernierResultat(agenda, ouvert.numMatch);
    contenu = (
      <>
        <ChangerDeMatch agenda={agenda} numMatch={ouvert.numMatch} onChoix={ouvrir} />
        <BandeauMode
          mode={mode}
          match={mode === "en-direct" ? ouvert : prochain}
          etat={etat}
        />
        <FilDeGlace agenda={agenda} numMatchAncre={ouvert.numMatch} mode={mode} etatAncre={etat} token={token} />
        {mode === "en-direct" ? (
          <ModeEnDirect
            // Un autre match repart de zéro : saisie fermée, suppressions en attente envoyées au bon match.
            key={ouvert.numMatch}
            match={ouvert}
            live={live}
            effectifs={effectifs}
            etat={etat}
            token={token}
            impact={retenu ? validationLocale?.impact : null}
            validationEnCours={retenu && !validationLocale?.impact}
            onValidationDebut={() => {
              // Le match ouvert est épinglé : sans cela, l'ouverture automatique suivrait
              // l'agenda (N°30 VALIDE → N°31) avant l'affichage de l'impact.
              setChoix(ouvert.numMatch);
              setValidationLocale({ numMatch: ouvert.numMatch, impact: null });
            }}
            onValide={(impact) => setValidationLocale({ numMatch: ouvert.numMatch, impact })}
            onValidationEchec={() => setValidationLocale(null)}
            onImpactTermine={() => setValidationLocale(null)}
          />
        ) : (
          <ModeEntreDeux
            agenda={agenda}
            prochain={prochain}
            etatProchain={prochain === ouvert ? etat : (prochain?.etat ?? "PLANIFIE")}
            dernier={dernier}
            token={token}
            onOuvert={(n) => setChoix(n)}
            onRouvert={(n) => {
              setValidationLocale(null);
              setChoix(n);
            }}
          />
        )}
      </>
    );
  }

  return (
    <div
      data-testid="ecran-operateur"
      data-theme={theme}
      data-mode={ouvert ? mode : undefined}
      className="tdm-ecran w-full max-w-5xl mx-auto px-3 py-4 space-y-4 rounded-xl"
    >
      <header className="flex items-center justify-between gap-3 min-w-0">
        <h1 className="text-xl font-bold min-w-0 truncate">Table de marque</h1>
        <button
          type="button"
          onClick={basculer}
          aria-label={theme === "sombre" ? "Passer au thème clair" : "Passer au thème sombre"}
          className="shrink-0 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-3 py-1 text-sm text-[var(--tdm-texte)]"
        >
          {theme === "sombre" ? "Thème clair" : "Thème sombre"}
        </button>
      </header>
      {contenu}
    </div>
  );
}
