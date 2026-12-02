import type { ApercuGrille } from "../../../api/parametresSportifs";
import { heureLocale } from "../../../utils/grilleCreneaux";

/**
 * Aperçu d'une grille avant écriture (spec §2) : heures, groupe et place, et
 * avertissements non bloquants « hors journée » / « chevauche » (architecture G5).
 */
export default function ApercuGrilleTable({ apercu }: { apercu: ApercuGrille }) {
  const total = apercu.creneaux.length;
  return (
    <div className="flex flex-col gap-2" aria-label="Aperçu de la grille">
      <p className="text-xs text-slate-300">
        {total} créneau(x) de {apercu.parametres.dureeMin} min, {apercu.parametres.capacite} place(s) en
        parallèle
        {apercu.parametres.capacite > 1 && `, décalage de ${apercu.parametres.decalageMin} min`}.
        {apercu.nbLibresRemplaces > 0 &&
          ` ${apercu.nbLibresRemplaces} créneau(x) libre(s) existant(s) seront remplacés.`}
        {apercu.nbConfirmesConserves > 0 &&
          ` ${apercu.nbConfirmesConserves} créneau(x) confirmé(s) conservé(s).`}
      </p>
      {(apercu.nbHorsJournee > 0 || apercu.nbChevauchements > 0) && (
        <p role="status" className="text-xs text-amber-400">
          {apercu.nbHorsJournee > 0 && `${apercu.nbHorsJournee} hors de la plage horaire du jour. `}
          {apercu.nbChevauchements > 0 &&
            `${apercu.nbChevauchements} chevauche(nt) des créneaux existants.`}
        </p>
      )}
      <table className="text-xs text-slate-300 w-full max-w-md">
        <thead className="text-slate-500 text-left">
          <tr>
            <th className="py-1 pr-3">#</th>
            <th className="py-1 pr-3">Début</th>
            <th className="py-1 pr-3">Fin</th>
            <th className="py-1 pr-3">Groupe · place</th>
            <th className="py-1 pr-3">Alertes</th>
          </tr>
        </thead>
        <tbody>
          {apercu.creneaux.map((c) => (
            <tr key={c.index} className="border-t border-slate-800">
              <td className="py-1 pr-3 tabular-nums">{c.index + 1}</td>
              <td className="py-1 pr-3 tabular-nums">{heureLocale(c.debut)}</td>
              <td className="py-1 pr-3 tabular-nums">{heureLocale(c.fin)}</td>
              <td className="py-1 pr-3">
                {c.groupe + 1} · {c.place + 1}
              </td>
              <td className="py-1 pr-3 flex flex-wrap gap-1">
                {c.horsJournee && (
                  <span className="rounded bg-amber-900/40 px-1 text-amber-300">hors journée</span>
                )}
                {c.chevauche.length > 0 && (
                  <span className="rounded bg-red-900/40 px-1 text-red-300">
                    chevauche n° {c.chevauche.join(", ")}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
