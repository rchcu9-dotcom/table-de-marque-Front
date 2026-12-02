import type { CibleControle, Controle } from "../../../../utils/controlesSaisie";

/** Onglet « Contrôles » : bloquants puis alertes, chacun renvoie à l'événement à corriger. */
export default function ControlesPanel({
  controles,
  onAller,
}: {
  controles: Controle[];
  onAller: (cible: NonNullable<CibleControle>) => void;
}) {
  if (controles.length === 0) {
    return (
      <p data-testid="controles-ok" className="text-sm text-emerald-600">
        Aucun problème détecté dans la saisie.
      </p>
    );
  }
  return (
    <ul aria-label="Contrôles de saisie" className="space-y-2 min-w-0">
      {controles.map((c, i) => (
        <li
          key={`${c.code}-${c.cible?.type ?? "match"}-${c.cible?.id ?? i}`}
          data-testid={`controle-${c.code}`}
          data-niveau={c.niveau}
          className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-sm min-w-0 ${
            c.niveau === "bloquant" ? "border-red-500" : "border-amber-500"
          }`}
        >
          <span className="min-w-0">
            <strong>{c.niveau === "bloquant" ? "Bloquant" : "Alerte"}</strong> · {c.message}
          </span>
          {c.cible && (
            <button type="button" onClick={() => onAller(c.cible!)} className="shrink-0 underline">
              Aller à l'événement
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
