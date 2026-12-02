import { useState } from "react";
import type {
  ParametresSportifs,
  UpdateParametresSportifsPayload,
} from "../../api/parametresSportifs";
import { dureeValide, minutesEnSecondes } from "../../utils/saisie";

type Props = {
  parametres: ParametresSportifs;
  onSave: (payload: UpdateParametresSportifsPayload) => void;
  isSaving: boolean;
  readOnly?: boolean;
};

const LIBELLES: Record<string, string> = {
  mineure: "Mineure",
  majeure: "Majeure",
  meconduite: "Méconduite",
};

const enMinutes = (s: number) => String(s / 60).replace(".", ",");

/**
 * Durée par défaut de chaque type de pénalité pour l'édition (spec
 * tdm-saisie-ergonomique-et-controles §2.3 ; mineure U11 = 1 min). La table de marque
 * pré-remplit la durée d'une pénalité avec cette valeur. 0,5 à 20 min, par pas de 0,5.
 */
export default function DureesPenaliteForm({ parametres, onSave, isSaving, readOnly = false }: Props) {
  const durees = parametres.dureesPenaliteSecondes ?? {};
  const codes = Object.keys(durees);
  const [valeurs, setValeurs] = useState<Record<string, string>>(() =>
    Object.fromEntries(codes.map((c) => [c, enMinutes(durees[c])])),
  );

  if (codes.length === 0) return null;

  const secondes = Object.fromEntries(codes.map((c) => [c, minutesEnSecondes(valeurs[c] ?? "")]));
  const invalides = codes.filter((c) => secondes[c] === null || !dureeValide(secondes[c]!));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalides.length > 0) return;
    onSave({ dureesPenaliteSecondes: secondes as Record<string, number> });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3" aria-label="Durées des pénalités">
      <h3 className="text-slate-200 font-medium text-sm">Durées des pénalités (table de marque)</h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3">
        {codes.map((code) => (
          <label key={code} className="text-xs text-slate-400 space-y-1">
            {LIBELLES[code] ?? code} (min)
            <input
              type="number"
              min={0.5}
              max={20}
              step={0.5}
              value={(valeurs[code] ?? "").replace(",", ".")}
              onChange={(e) => setValeurs((v) => ({ ...v, [code]: e.target.value }))}
              disabled={readOnly}
              aria-invalid={invalides.includes(code)}
              className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-600 text-slate-100 text-sm disabled:opacity-50"
            />
          </label>
        ))}
      </div>
      {invalides.length > 0 && (
        <p role="alert" className="text-xs text-red-400">
          Durée invalide : de 0,5 à 20 min, par pas de 0,5 min.
        </p>
      )}
      {!readOnly && (
        <button
          type="submit"
          disabled={isSaving || invalides.length > 0}
          className="px-4 py-2 rounded bg-blue-700 hover:bg-blue-600 text-white text-sm font-medium disabled:opacity-50"
        >
          Enregistrer
        </button>
      )}
    </form>
  );
}
