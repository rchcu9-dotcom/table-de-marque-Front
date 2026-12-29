import type { EquipeEffectifs, ReglesMatch } from "../../../api/tableDeMarque";
import { idCorrige, tempsDepart, type OuvertureSaisie, type SaisieOuverte } from "./saisie/evenements";
import type { ContexteControle } from "../../../utils/controlesSaisie";
import SaisieButPanel from "./saisie/SaisieButPanel";
import SaisiePenalitePanel from "./saisie/SaisiePenalitePanel";

type Props = {
  numMatch: number;
  equipe1: EquipeEffectifs;
  equipe2: EquipeEffectifs;
  token: string;
  /** Saisie possible : match démarré, résultat non validé (chrono en marche ou arrêté). */
  actif: boolean;
  /** Motif affiché quand la saisie est fermée (ex. match pas encore démarré). */
  motif: string | null;
  saisie: SaisieOuverte;
  onSaisie: (s: SaisieOuverte) => void;
  /** Contexte des contrôles (null tant que règles et effectifs ne sont pas chargés). */
  ctx: ContexteControle | null;
  regles: ReglesMatch | undefined;
  /** Chrono à l'instant de l'appel : lu au clic, puis figé dans la saisie ouverte. */
  lireOuverture: () => OuvertureSaisie;
};

/**
 * Grille 2×2 : But A, But B, Pénalité A, Pénalité B. Un bouton ouvre le panneau de saisie
 * de l'équipe sous la grille ; une correction depuis le journal ouvre le même panneau,
 * pré-rempli. Pause et reprise du chrono ne ferment pas le panneau.
 */
export default function PaveSaisie({
  numMatch,
  equipe1,
  equipe2,
  token,
  actif,
  motif,
  saisie,
  onSaisie,
  ctx,
  regles,
  lireOuverture,
}: Props) {
  const equipes: [EquipeEffectifs, EquipeEffectifs] = [equipe1, equipe2];
  const saisieActive = actif ? saisie : null;
  const correction = idCorrige(saisieActive) !== undefined;

  const bouton = (type: "but" | "penalite", cote: 1 | 2) => {
    const equipe = cote === 1 ? equipe1 : equipe2;
    const ouvert = !correction && saisieActive?.type === type && saisieActive.equipeId === equipe.equipeId;
    return (
      <button
        type="button"
        data-testid={`saisie-${type}-${cote}`}
        aria-pressed={ouvert}
        disabled={!actif}
        onClick={() => onSaisie(ouvert ? null : { type, equipeId: equipe.equipeId, ouverture: lireOuverture() })}
        className={`min-w-0 truncate rounded-lg px-3 py-[clamp(0.5rem,3cqi,1.25rem)] font-semibold text-[clamp(0.875rem,3.5cqi,1.5rem)] disabled:opacity-40 ${
          type === "but" ? "bg-emerald-700 text-white hover:bg-emerald-600" : "tdm-bouton-neutre"
        } ${ouvert ? "ring-4 ring-[var(--tdm-accent)]" : ""}`}
      >
        {`${type === "but" ? "But" : "Pénalité"} ${equipe.nom}`}
      </button>
    );
  };

  const depart = saisieActive ? tempsDepart(saisieActive) : null;

  // Clé : un nouveau panneau (état remis à zéro) à chaque saisie différente. Elle ne dépend
  // pas du chrono : une pause ou une reprise ne perd rien.
  const cle = saisieActive
    ? `${saisieActive.type}-${saisieActive.equipeId}-${idCorrige(saisieActive) ?? "n"}`
    : "aucune";

  return (
    <section aria-label="Saisie" className="space-y-3 min-w-0">
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
        {bouton("but", 1)}
        {bouton("but", 2)}
        {bouton("penalite", 1)}
        {bouton("penalite", 2)}
      </div>
      {motif && (
        <p data-testid="motif-saisie-fermee" className="text-sm text-[var(--tdm-attenue)]">
          {motif}
        </p>
      )}
      {saisieActive && (!ctx || !regles) && (
        <p className="text-sm text-[var(--tdm-attenue)]">Chargement des règles du match…</p>
      )}
      {saisieActive && ctx && regles && saisieActive.type === "but" && (
        <SaisieButPanel
          key={cle}
          numMatch={numMatch}
          token={token}
          equipes={equipes}
          equipeIdInitiale={saisieActive.equipeId}
          but={saisieActive.but}
          ctx={ctx}
          tempsInitial={depart?.initial ?? null}
          tempsFige={depart?.fige}
          onTermine={() => onSaisie(null)}
        />
      )}
      {saisieActive && ctx && regles && saisieActive.type === "penalite" && (
        <SaisiePenalitePanel
          key={cle}
          numMatch={numMatch}
          token={token}
          equipes={equipes}
          equipeIdInitiale={saisieActive.equipeId}
          penalite={saisieActive.penalite}
          regles={regles}
          ctx={ctx}
          tempsInitial={depart?.initial ?? null}
          tempsFige={depart?.fige}
          onTermine={() => onSaisie(null)}
        />
      )}
    </section>
  );
}
