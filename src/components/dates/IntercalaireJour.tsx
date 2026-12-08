/** Séparateur de jour dans une liste chronologique multi-jours (spec ux-dates-heures-multi-jours, R3). */
export default function IntercalaireJour({ libelle }: { libelle: string }) {
  return (
    <div
      role="separator"
      aria-label={libelle}
      data-testid="intercalaire-jour"
      className="flex items-center gap-2 pt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400"
    >
      <span>{libelle}</span>
      <span className="h-px flex-1 bg-slate-700/70" aria-hidden="true" />
    </div>
  );
}
