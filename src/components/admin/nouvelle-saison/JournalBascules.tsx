import type { BasculeSaison } from '../../../api/saisonTa';
import { LIBELLE_STATUT, formaterTaille } from './basculeEtapes';

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR') : '—');

/** Journal des bascules de l'édition (B12). */
export default function JournalBascules({ bascules }: { bascules: BasculeSaison[] }) {
  if (bascules.length === 0) {
    return <p className="text-xs text-slate-500">Aucune bascule enregistrée pour cette édition.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table aria-label="Journal des bascules" className="text-xs text-slate-300 w-full">
        <thead className="text-slate-500 text-left">
          <tr>
            <th className="py-1 pr-3">N°</th>
            <th className="py-1 pr-3">Statut</th>
            <th className="py-1 pr-3">Auteur</th>
            <th className="py-1 pr-3">Dump</th>
            <th className="py-1 pr-3">Purge</th>
            <th className="py-1 pr-3">Équipes</th>
            <th className="py-1 pr-3">Fin</th>
          </tr>
        </thead>
        <tbody>
          {bascules.map((b) => {
            const purges = b.volumesPurges ? Object.values(b.volumesPurges).reduce((s, n) => s + n, 0) : null;
            return (
              <tr key={b.id} className="border-t border-slate-800 align-top">
                <td className="py-1 pr-3">{b.id}</td>
                <td className="py-1 pr-3">{LIBELLE_STATUT[b.statut]}</td>
                <td className="py-1 pr-3 break-all">{b.auteurEmail ?? '—'}</td>
                <td className="py-1 pr-3">
                  {date(b.dumpAt)}
                  {b.dump && (
                    <span className="block text-slate-500 break-all">
                      {b.dump.nomFichier} · {formaterTaille(b.dump.tailleOctets)}
                    </span>
                  )}
                </td>
                <td className="py-1 pr-3">
                  {date(b.purgeAt)}
                  {purges != null && <span className="block text-slate-500">{purges} ligne(s)</span>}
                </td>
                <td className="py-1 pr-3">
                  {date(b.synchroAt)}
                  {b.volumesEquipes && (
                    <span className="block text-slate-500">
                      +{b.volumesEquipes.creees} / ~{b.volumesEquipes.liees + b.volumesEquipes.misesAJour} / −
                      {b.volumesEquipes.supprimees}
                      {b.nbSlotsResolus ? ` · ${b.nbSlotsResolus} slot(s)` : ''}
                    </span>
                  )}
                  {b.volumesEquipes?.joueurs && (
                    <span className="block text-slate-500">
                      {b.volumesEquipes.joueurs.total} joueur(s) · +{b.volumesEquipes.joueurs.crees} / ~
                      {b.volumesEquipes.joueurs.misAJour} / −{b.volumesEquipes.joueurs.supprimes}
                    </span>
                  )}
                </td>
                <td className="py-1 pr-3">
                  {date(b.termineeAt ?? b.abandonneeAt)}
                  {b.nbMatchsCrees != null && (
                    <span className="block text-slate-500">{b.nbMatchsCrees} match(s) confirmé(s)</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
