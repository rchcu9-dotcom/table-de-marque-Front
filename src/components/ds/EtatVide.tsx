/**
 * État vide de page (spec ux-etats-vides-et-microcopie, R1) : un seul message par page,
 * jamais un « Aucune donnée » par bloc.
 */
export default function EtatVide({ message, detail, testId }: { message: string; detail?: string; testId?: string }) {
  return (
    <div
      role="status"
      data-testid={testId ?? "etat-vide"}
      className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-8 text-center"
    >
      <p className="text-sm font-semibold text-slate-100">{message}</p>
      {detail ? <p className="mt-1 text-xs text-slate-400">{detail}</p> : null}
    </div>
  );
}
