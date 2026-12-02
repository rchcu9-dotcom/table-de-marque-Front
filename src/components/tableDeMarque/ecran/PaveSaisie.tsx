import type { EquipeEffectifs, ReglesMatch } from "../../../api/tableDeMarque";
import { idCorrige, type SaisieOuverte } from "./saisie/evenements";
import type { ContexteControle } from "../../../utils/controlesSaisie";
import SaisieButPanel from "./saisie/SaisieButPanel";
import SaisiePenalitePanel from "./saisie/SaisiePenalitePanel";

type Props = {
  numMatch: number;
  equipe1: EquipeEffectifs;
  equipe2: EquipeEffectifs;
  token: string;
  /** Saisie possible (chrono arrêté, spec §2.1). */
  actif: boolean;
  /** Motif affiché quand la saisie est fermée (ex. « Chrono en marche : … »). */
  motif: string | null;
  saisie: SaisieOuverte;
  onSaisie: (s: SaisieOuverte) => void;
  /** Contexte des contrôles (null tant que règles et effectifs ne sont pas chargés). */
  ctx: ContexteControle | null;
  regles: ReglesMatch | undefined;
  /** Temps de jeu courant (s), pour pré-remplir le temps. */
  tempsDeJeu: number;
};

/**
 * Grille 2×2 : But A, But B, Pénalité A, Pénalité B. Un bouton ouvre le panneau de saisie
 * de l'équipe sous la grille ; une correction depuis le journal ouvre le même panneau,
 * pré-rempli. Inactif chrono en marche.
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
  tempsDeJeu,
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
        onClick={() => onSaisie(ouvert ? null : { type, equipeId: equipe.equipeId })}
        className={`min-w-0 truncate rounded-lg px-3 py-[clamp(0.5rem,3cqi,1.25rem)] font-semibold text-[clamp(0.875rem,3.5cqi,1.5rem)] text-white disabled:opacity-40 ${
          type === "but" ? "bg-emerald-700 hover:bg-emerald-600" : "bg-amber-700 hover:bg-amber-600"
        } ${ouvert ? "ring-4 ring-[var(--tdm-accent)]" : ""}`}
      >
        {`${type === "but" ? "But" : "Pénalité"} ${equipe.nom}`}
      </button>
    );
  };

  // Clé : un nouveau panneau (état remis à zéro) à chaque saisie différente.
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
          tempsInitial={tempsDeJeu}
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
          tempsInitial={tempsDeJeu}
          onTermine={() => onSaisie(null)}
        />
      )}
    </section>
  );
}
