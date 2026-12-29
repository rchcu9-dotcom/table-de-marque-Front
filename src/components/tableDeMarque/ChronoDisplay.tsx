import { useEffect, useRef, useState } from "react";

type Props = {
  tempsEcouleSecondes: number;
  chronoEnCours: boolean;
  chronoDerniereMajAt: string | null;
  /** Classes de taille (défaut : text-xl). L'écran opérateur passe une taille en cqi. */
  tailleClassName?: string;
  /** Classe de couleur imposée (écran opérateur). Absente : vert en marche, gris à l'arrêt. */
  couleurClassName?: string;
};

function formatChrono(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function ChronoDisplay({
  tempsEcouleSecondes,
  chronoEnCours,
  chronoDerniereMajAt,
  tailleClassName = "text-xl",
  couleurClassName,
}: Props) {
  const [tickSeconds, setTickSeconds] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (!chronoEnCours || !chronoDerniereMajAt) {
      return;
    }

    const majAt = new Date(chronoDerniereMajAt).getTime();

    const tick = () => {
      const elapsed = Math.floor((Date.now() - majAt) / 1000);
      setTickSeconds(Math.max(0, elapsed));
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [tempsEcouleSecondes, chronoEnCours, chronoDerniereMajAt]);

  const display = chronoEnCours
    ? tempsEcouleSecondes + tickSeconds
    : tempsEcouleSecondes;

  return (
    <span
      className={`font-mono ${tailleClassName} tabular-nums ${
        couleurClassName ?? (chronoEnCours ? "text-emerald-400" : "text-slate-300")
      }`}
    >
      {formatChrono(display)}
    </span>
  );
}
