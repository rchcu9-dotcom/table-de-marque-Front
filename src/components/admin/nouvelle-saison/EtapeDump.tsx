import { useState } from 'react';
import type { BasculeSaison, EtatSaisonTa } from '../../../api/saisonTa';
import {
  declencherTelechargement,
  useAbandonnerBascule,
  useDemarrerBascule,
  useTelechargerDumpBascule,
} from '../../../hooks/useSaisonTa';
import { messageErreurSaison } from './messages';
import { formaterTaille } from './basculeEtapes';

/**
 * Étape 1 (B6) : dump obligatoire des TA_*, conservé en base, puis
 * téléchargement automatique **du fichier stocké**.
 */
export default function EtapeDump({
  etat,
  bascule,
  token,
}: {
  etat: EtatSaisonTa;
  bascule: BasculeSaison | null;
  token: string;
}) {
  const editionId = etat.editionId;
  const demarrer = useDemarrerBascule(editionId, token);
  const telecharger = useTelechargerDumpBascule(editionId, token);
  const abandonner = useAbandonnerBascule(editionId, token);
  const [telechargementOk, setTelechargementOk] = useState(false);

  const recuperer = (basculeId: number) =>
    telecharger.mutate(basculeId, {
      onSuccess: ({ blob, filename }) => {
        declencherTelechargement(blob, filename);
        setTelechargementOk(true);
      },
    });

  const lancer = () => {
    setTelechargementOk(false);
    demarrer.mutate(undefined, { onSuccess: (b) => b.statut === 'DUMP_OK' && recuperer(b.id) });
  };

  const occupe = demarrer.isPending || telecharger.isPending || abandonner.isPending;
  const erreur =
    messageErreurSaison(demarrer.error) ??
    (telecharger.error ? 'Le téléchargement du dump a échoué : réessayez (le dump reste conservé côté serveur).' : null) ??
    messageErreurSaison(abandonner.error);

  return (
    <section aria-label="Étape 1 : sauvegarde" className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">
        Sauvegarde complète des tables du tournoi ({etat.compteurs.TA_MATCHS ?? 0} match(s),{' '}
        {etat.compteurs.ta_equipes ?? 0} équipe(s), {etat.compteurs.ta_joueurs ?? 0} joueur(s)…). Le
        fichier est conservé côté serveur et téléchargé sur ce poste. Aucune donnée n'est modifiée à
        cette étape.
      </p>

      {!bascule && !etat.basculePossible && (
        <p role="status" className="text-sm text-amber-400">
          {etat.basculeImpossibleRaison}
        </p>
      )}

      {bascule?.dump && (
        <dl aria-label="Dump conservé" className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-slate-300">
          <dt className="text-slate-500">Fichier</dt>
          <dd className="break-all">{bascule.dump.nomFichier}</dd>
          <dt className="text-slate-500">Taille (gzip)</dt>
          <dd>{formaterTaille(bascule.dump.tailleOctets)}</dd>
          <dt className="text-slate-500">sha256</dt>
          <dd className="font-mono break-all">{bascule.dump.sha256}</dd>
          <dt className="text-slate-500">Réalisé le</dt>
          <dd>{new Date(bascule.dumpAt).toLocaleString('fr-FR')}</dd>
        </dl>
      )}
      {telechargementOk && <p className="text-xs text-emerald-400">Dump téléchargé.</p>}

      <div className="flex flex-wrap items-center gap-3">
        {!bascule ? (
          <button
            type="button"
            onClick={lancer}
            disabled={occupe || !etat.basculePossible}
            className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg px-4 py-2 text-sm font-semibold text-slate-950 transition"
          >
            {demarrer.isPending ? 'Dump en cours…' : 'Faire le dump'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => recuperer(bascule.id)}
              disabled={occupe}
              className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded-lg px-4 py-2 text-sm text-white transition"
            >
              {telecharger.isPending ? 'Téléchargement…' : 'Télécharger le dump'}
            </button>
            <button
              type="button"
              onClick={lancer}
              disabled={occupe}
              className="text-sm text-slate-300 hover:text-white underline disabled:opacity-50"
            >
              Refaire le dump
            </button>
            <button
              type="button"
              onClick={() => abandonner.mutate(bascule.id)}
              disabled={occupe}
              className="text-sm text-red-300 hover:text-red-200 underline disabled:opacity-50"
            >
              Abandonner la bascule
            </button>
          </>
        )}
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-red-400">
          {erreur}
        </p>
      )}
    </section>
  );
}
