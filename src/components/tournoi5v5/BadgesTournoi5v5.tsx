type BadgeJour = { code: string; libelle: string };
type BadgePhase = { phaseId: number; nom: string };

type Props = {
  jours: BadgeJour[];
  jourSelectionne: string | null;
  onSelectJour: (code: string) => void;
  phases: BadgePhase[];
  /** null = « Toutes ». */
  phaseSelectionnee: number | null;
  onSelectPhase: (phaseId: number | null) => void;
};

const classeBadge = (actif: boolean) =>
  `rounded-full border px-3 py-1 ${
    actif
      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/60"
      : "bg-slate-800 text-slate-200 border-slate-600"
  }`;

/** Libellé de rangée (spec ux-page-tournoi-5v5-ergonomie R5, Arch A5). */
const classeLibelle = "min-w-12 text-slate-400";

/**
 * Badges de filtre de la page Tournoi 5v5 (spec tournoi-5v5-selon-formule-sportive,
 * Arch A9) : jours de la compétition 5v5, puis « Toutes » + une entrée par phase.
 * Les deux rangées se combinent : « Jour : » et « Phase : » (ux-page-tournoi-5v5-ergonomie R5).
 */
export default function BadgesTournoi5v5({
  jours,
  jourSelectionne,
  onSelectJour,
  phases,
  phaseSelectionnee,
  onSelectPhase,
}: Props) {
  return (
    <div className="flex flex-col gap-2 text-xs font-semibold">
      {jours.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap" data-testid="badges-jours" role="group" aria-label="Jour">
          <span className={classeLibelle} aria-hidden="true">
            Jour :
          </span>
          {jours.map((j) => (
            <button
              key={j.code}
              type="button"
              className={classeBadge(jourSelectionne === j.code)}
              aria-pressed={jourSelectionne === j.code}
              onClick={() => onSelectJour(j.code)}
            >
              {j.libelle}
            </button>
          ))}
        </div>
      )}
      {phases.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap" data-testid="badges-phases" role="group" aria-label="Phase">
          <span className={classeLibelle} aria-hidden="true">
            Phase :
          </span>
          <button
            type="button"
            className={classeBadge(phaseSelectionnee == null)}
            aria-pressed={phaseSelectionnee == null}
            onClick={() => onSelectPhase(null)}
          >
            Toutes
          </button>
          {phases.map((p) => (
            <button
              key={p.phaseId}
              type="button"
              className={classeBadge(phaseSelectionnee === p.phaseId)}
              aria-pressed={phaseSelectionnee === p.phaseId}
              onClick={() => onSelectPhase(p.phaseId)}
            >
              {p.nom}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
