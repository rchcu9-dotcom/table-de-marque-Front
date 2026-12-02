import { useMemo, useState } from "react";
import type { UseMutationResult } from "@tanstack/react-query";
import type {
  ActiviteCatalogue,
  ApercuGrille,
  EditionJour,
  GenererGrillePayload,
  ResultatGrille,
} from "../../../api/parametresSportifs";
import { combinerDateHeure, jourCle } from "../../../utils/grilleCreneaux";
import ApercuGrilleTable from "./ApercuGrilleTable";

export type ValeursInitialesGrille = Partial<{
  heureDebut: string; // HH:MM
  nbCreneaux: number;
  capacite: number;
  decalageMin: number;
  dureeMin: number;
  remplacerLibres: boolean;
}>;

type Plage = { heure: string; nb: number };

function messageErreur(erreur: unknown): string | null {
  if (!erreur) return null;
  return erreur instanceof Error && erreur.message ? erreur.message : "L'opération a échoué. Réessayez.";
}

const champ = "px-2 py-1 rounded bg-slate-900 border border-slate-600 text-slate-100 text-sm w-24";

/**
 * Formulaire « Générer une grille » pour une activité et un jour (spec §2,
 * architecture §4). L'aperçu est calculé par le serveur ; « Créer » n'est
 * actif que sur un aperçu à jour (toute modification du formulaire l'invalide).
 */
export default function GenerateurGrilleForm({
  activite,
  jour,
  nbPlacesMax,
  initiales,
  apercuMutation,
  genererMutation,
  onFermer,
}: {
  activite: ActiviteCatalogue;
  jour: EditionJour;
  nbPlacesMax: number;
  initiales?: ValeursInitialesGrille;
  apercuMutation: UseMutationResult<ApercuGrille, Error, GenererGrillePayload>;
  genererMutation: UseMutationResult<ResultatGrille, Error, GenererGrillePayload>;
  onFermer: () => void;
}) {
  const [heureDebut, setHeureDebut] = useState(initiales?.heureDebut ?? "12:00");
  const [nbCreneaux, setNbCreneaux] = useState(initiales?.nbCreneaux ?? nbPlacesMax);
  const [capacite, setCapacite] = useState(initiales?.capacite ?? activite.capaciteParallele);
  const [decalageMin, setDecalageMin] = useState(initiales?.decalageMin ?? 0);
  const [dureeMin, setDureeMin] = useState(initiales?.dureeMin ?? activite.dureeParEquipeMin);
  const [remplacer, setRemplacer] = useState(initiales?.remplacerLibres ?? false);
  const [avecPlages, setAvecPlages] = useState(false);
  const [plages, setPlages] = useState<Plage[]>([
    { heure: "09:30", nb: 2 },
    { heure: "14:30", nb: Math.max(1, (initiales?.nbCreneaux ?? nbPlacesMax) - 2) },
  ]);
  const [apercuPour, setApercuPour] = useState<string | null>(null);

  const date = jourCle(jour.date);
  const payload = useMemo<GenererGrillePayload>(
    () => ({
      activiteId: activite.id,
      jourId: jour.id,
      ...(avecPlages
        ? { plages: plages.map((p) => ({ debut: combinerDateHeure(date, p.heure), nbCreneaux: p.nb })) }
        : { heureDebut: combinerDateHeure(date, heureDebut), nbCreneaux }),
      capacite,
      decalageMin,
      dureeMin,
      remplacerLibres: remplacer,
    }),
    [activite.id, jour.id, avecPlages, plages, date, heureDebut, nbCreneaux, capacite, decalageMin, dureeMin, remplacer],
  );
  const cle = JSON.stringify(payload);
  const apercu = apercuMutation.data && apercuPour === cle ? apercuMutation.data : null;
  const total = avecPlages ? plages.reduce((s, p) => s + p.nb, 0) : nbCreneaux;

  const lancerApercu = () => {
    genererMutation.reset();
    apercuMutation.mutate(payload, { onSuccess: () => setApercuPour(cle) });
  };
  const creer = () => genererMutation.mutate(payload);

  const majPlage = (i: number, p: Partial<Plage>) =>
    setPlages((liste) => liste.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const entier = (setter: (n: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setter(Number.parseInt(e.target.value, 10) || 0);

  return (
    <section
      aria-label={`Générer une grille — ${activite.label}, jour ${jour.numeroJour}`}
      className="flex flex-col gap-3 border border-slate-600 rounded-lg p-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-100">
          Générer une grille — {activite.label}, jour {jour.numeroJour}
        </h4>
        <button type="button" onClick={onFermer} className="text-xs text-slate-400 hover:text-white underline">
          Fermer
        </button>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-slate-400">
        {!avecPlages && (
          <>
            <label className="flex flex-col gap-1">
              Heure de début
              <input type="time" value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} className={champ} />
            </label>
            <label className="flex flex-col gap-1">
              Nombre de créneaux
              <input type="number" min={1} max={200} value={nbCreneaux} onChange={entier(setNbCreneaux)} className={champ} />
            </label>
          </>
        )}
        <label className="flex flex-col gap-1">
          Places en parallèle
          <input type="number" min={1} max={20} value={capacite} onChange={entier(setCapacite)} className={champ} />
        </label>
        <label className="flex flex-col gap-1">
          Décalage (min)
          <input type="number" min={0} max={120} value={decalageMin} onChange={entier(setDecalageMin)} className={champ} />
        </label>
        <label className="flex flex-col gap-1">
          Durée (min)
          <input type="number" min={1} max={600} value={dureeMin} onChange={entier(setDureeMin)} className={champ} />
        </label>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={avecPlages} onChange={(e) => setAvecPlages(e.target.checked)} />
        Répartir en plages (ex. 2 créneaux le matin, la suite l'après-midi)
      </label>
      {avecPlages && (
        <ol aria-label="Plages" className="flex flex-col gap-2 text-xs text-slate-400">
          {plages.map((p, i) => (
            <li key={i} className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                Créneaux
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={p.nb}
                  onChange={(e) => majPlage(i, { nb: Number.parseInt(e.target.value, 10) || 0 })}
                  className={champ}
                />
              </label>
              <label className="flex flex-col gap-1">
                À partir de
                <input type="time" value={p.heure} onChange={(e) => majPlage(i, { heure: e.target.value })} className={champ} />
              </label>
              {plages.length > 1 && (
                <button
                  type="button"
                  onClick={() => setPlages((l) => l.filter((_, j) => j !== i))}
                  className="text-red-400 hover:text-red-300 underline"
                >
                  Retirer
                </button>
              )}
            </li>
          ))}
          {plages.length < 10 && (
            <li>
              <button
                type="button"
                onClick={() => setPlages((l) => [...l, { heure: "14:00", nb: 1 }])}
                className="text-blue-400 hover:text-blue-300 underline"
              >
                + Ajouter une plage
              </button>
            </li>
          )}
        </ol>
      )}

      <label className="flex items-center gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={remplacer} onChange={(e) => setRemplacer(e.target.checked)} />
        Remplacer les créneaux libres de cette activité ce jour-là (les créneaux confirmés ne sont jamais touchés)
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={lancerApercu}
          disabled={apercuMutation.isPending || total < 1}
          className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 rounded px-3 py-1 text-xs text-white"
        >
          {apercuMutation.isPending ? "Calcul…" : "Aperçu"}
        </button>
        <button
          type="button"
          onClick={creer}
          disabled={!apercu || genererMutation.isPending || genererMutation.isSuccess}
          className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 rounded px-3 py-1 text-xs font-semibold text-slate-950"
        >
          {genererMutation.isPending ? "Création…" : `Créer ${apercu ? apercu.creneaux.length : total} créneau(x)`}
        </button>
      </div>

      {apercuMutation.error && (
        <p role="alert" className="text-xs text-red-400">
          {messageErreur(apercuMutation.error)}
        </p>
      )}
      {genererMutation.error && (
        <p role="alert" className="text-xs text-red-400">
          {messageErreur(genererMutation.error)}
        </p>
      )}
      {genererMutation.isSuccess && (
        <p role="status" className="text-xs text-emerald-400">
          {genererMutation.data.crees.length} créneau(x) créé(s)
          {genererMutation.data.supprimes > 0 && `, ${genererMutation.data.supprimes} créneau(x) libre(s) remplacé(s)`}.
        </p>
      )}
      {apercu && !genererMutation.isSuccess && <ApercuGrilleTable apercu={apercu} />}
    </section>
  );
}
