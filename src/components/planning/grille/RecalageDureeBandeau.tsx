import type { GrilleObsolete } from "../../../utils/grilleCreneaux";

/**
 * Recalage après un changement de durée (spec §2, architecture G9) : affiché
 * tant que des créneaux libres n'ont pas la durée du catalogue. Dérivé de
 * l'état, il survit à un rechargement et disparaît une fois la grille régénérée.
 */
export default function RecalageDureeBandeau({
  obsoletes,
  onRegenerer,
}: {
  obsoletes: GrilleObsolete[];
  onRegenerer: (o: GrilleObsolete) => void;
}) {
  if (obsoletes.length === 0) return null;
  return (
    <div
      role="status"
      aria-label="Grilles à recaler"
      className="text-xs text-amber-300 bg-amber-950/30 border border-amber-800 rounded-lg px-3 py-2 flex flex-col gap-1"
    >
      <p>La durée d'une activité a changé : des créneaux libres gardent l'ancienne durée.</p>
      <ul className="flex flex-col gap-1">
        {obsoletes.map((o) => (
          <li key={`${o.activite.id}-${o.jour.id}`} className="flex flex-wrap items-center gap-2">
            <span>
              {o.activite.label}, jour {o.jour.numeroJour} : {o.nbObsoletes} créneau(x) de{" "}
              {o.anciennesDurees.join(" / ")} min (catalogue : {o.activite.dureeParEquipeMin} min)
            </span>
            <button
              type="button"
              onClick={() => onRegenerer(o)}
              className="text-emerald-400 hover:text-emerald-300 underline"
            >
              Régénérer la grille
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
