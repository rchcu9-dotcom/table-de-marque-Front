import { useState } from "react";
import type { EquipeEffectifs } from "../../../../api/tableDeMarque";

type Props = {
  equipe: EquipeEffectifs;
  /** Joueurs sélectionnés (aria-pressed). */
  selection: number[];
  /** Joueurs non sélectionnables (ex. le buteur dans la grille des passeurs). */
  desactives?: number[];
  onChoix: (joueurId: number) => void;
  /** Libellé accessible de la grille (« Buteur », « Passeurs »…). */
  libelle: string;
};

/**
 * Grille des numéros de la feuille de match d'une équipe (spec §2.2), plus un champ
 * « N° hors liste » : un numéro absent de la feuille est signalé explicitement.
 */
export default function GrilleNumeros({ equipe, selection, desactives = [], onChoix, libelle }: Props) {
  const [horsListe, setHorsListe] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const joueurs = [...equipe.joueurs].sort((a, b) => a.numero - b.numero);

  const validerHorsListe = () => {
    const numero = Number(horsListe.trim());
    if (!horsListe.trim() || !Number.isInteger(numero)) {
      setErreur("Saisis un numéro de maillot.");
      return;
    }
    const joueur = joueurs.find((j) => j.numero === numero);
    if (!joueur) {
      setErreur(`Le n° ${numero} n'est pas sur la feuille de match de ${equipe.nom}.`);
      return;
    }
    if (desactives.includes(joueur.id)) {
      setErreur(`Le n° ${numero} est déjà choisi.`);
      return;
    }
    setErreur(null);
    setHorsListe("");
    onChoix(joueur.id);
  };

  return (
    <div className="space-y-2 min-w-0">
      {joueurs.length === 0 ? (
        <p className="text-sm text-[var(--tdm-attenue)]">Aucun joueur sur la feuille de match de {equipe.nom}.</p>
      ) : (
        <div
          role="group"
          aria-label={libelle}
          className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5 min-w-0"
        >
          {joueurs.map((j) => {
            const choisi = selection.includes(j.id);
            return (
              <button
                key={j.id}
                type="button"
                data-testid={`numero-${j.numero}`}
                aria-pressed={choisi}
                aria-label={`n°${j.numero} ${j.prenom} ${j.nom}`}
                disabled={desactives.includes(j.id)}
                onClick={() => onChoix(j.id)}
                className={`min-w-0 rounded-md py-2 text-base font-bold tabular-nums border disabled:opacity-30 ${
                  choisi
                    ? "bg-[var(--tdm-accent)] text-white border-[var(--tdm-accent)]"
                    : "bg-[var(--tdm-surface)] text-[var(--tdm-texte)] border-[var(--tdm-bord)]"
                }`}
              >
                {j.numero}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-2 min-w-0">
        <label className="flex items-center gap-2 min-w-0 text-sm">
          <span className="shrink-0 text-[var(--tdm-attenue)]">N° hors liste</span>
          <input
            inputMode="numeric"
            value={horsListe}
            onChange={(e) => {
              setHorsListe(e.target.value);
              setErreur(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                validerHorsListe();
              }
            }}
            aria-invalid={!!erreur}
            className="w-16 min-w-0 rounded border border-[var(--tdm-bord)] bg-[var(--tdm-surface)] px-2 py-1 text-[var(--tdm-texte)]"
          />
        </label>
        <button
          type="button"
          onClick={validerHorsListe}
          className="shrink-0 rounded border border-[var(--tdm-bord)] px-2 py-1 text-sm"
        >
          OK
        </button>
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-red-500">
          {erreur}
        </p>
      )}
    </div>
  );
}
