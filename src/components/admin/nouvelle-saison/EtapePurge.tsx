import { useState } from 'react';
import { TABLES_PURGEES, type BasculeSaison, type EtatSaisonTa } from '../../../api/saisonTa';
import { usePurgerSaison } from '../../../hooks/useSaisonTa';
import { AVERTISSEMENT_PALMARES, messageErreurSaison } from './messages';

export const MOT_CONFIRMATION_PURGE = 'PURGER';

/**
 * Étape 2 (B7, B13) : volumes qui seront supprimés, avertissement sur le
 * palmarès public, saisie « PURGER ». Le serveur relit et vérifie le dump
 * avant toute suppression.
 */
export default function EtapePurge({
  etat,
  bascule,
  token,
}: {
  etat: EtatSaisonTa;
  bascule: BasculeSaison;
  token: string;
}) {
  const purger = usePurgerSaison(etat.editionId, token);
  const [saisie, setSaisie] = useState('');
  const valide = saisie.trim() === MOT_CONFIRMATION_PURGE;

  return (
    <section aria-label="Étape 2 : purge" className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">Lignes qui seront supprimées (toutes conservées dans le dump) :</p>
      <table className="text-xs text-slate-300 w-full max-w-md">
        <tbody>
          {TABLES_PURGEES.map((t) => (
            <tr key={t.cle} className="border-b border-slate-800">
              <th scope="row" className="text-left font-normal py-1">
                {t.libelle}
              </th>
              <td className="text-right py-1 tabular-nums">{etat.compteurs[t.cle] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-slate-500">
        Conservés : la configuration, les équipes (traitées à l'étape suivante), l'audit de la table de
        marque et l'historique des confirmations.
      </p>
      <p role="note" className="text-sm text-amber-400 bg-amber-950/30 border border-amber-800 rounded-lg px-3 py-2">
        {AVERTISSEMENT_PALMARES}
      </p>

      <label className="text-xs text-slate-400 flex flex-col gap-1 max-w-xs">
        Saisissez « {MOT_CONFIRMATION_PURGE} » pour confirmer
        <input
          type="text"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          autoComplete="off"
          className="px-2 py-1 rounded bg-slate-800 border border-slate-600 text-slate-100 text-sm"
        />
      </label>
      <div>
        <button
          type="button"
          onClick={() => purger.mutate({ basculeId: bascule.id, confirmation: saisie.trim() })}
          disabled={!valide || purger.isPending}
          className="bg-red-500 hover:bg-red-400 disabled:opacity-50 rounded-lg px-4 py-2 text-sm font-semibold text-slate-950 transition"
        >
          {purger.isPending ? 'Purge en cours…' : 'Purger la saison sortante'}
        </button>
      </div>
      {purger.error && (
        <p role="alert" className="text-sm text-red-400">
          {messageErreurSaison(purger.error)}
        </p>
      )}
    </section>
  );
}
