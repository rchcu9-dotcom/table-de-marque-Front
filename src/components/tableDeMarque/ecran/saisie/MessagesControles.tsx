import type { Controle } from "../../../../utils/controlesSaisie";

/** Blocages (rouge) et alertes (orange) d'une saisie en cours. */
export default function MessagesControles({ controles }: { controles: Controle[] }) {
  if (controles.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm" data-testid="messages-controles">
      {controles.map((c, i) => (
        <li
          key={`${c.code}-${i}`}
          data-niveau={c.niveau}
          className={c.niveau === "bloquant" ? "text-red-500" : "text-amber-500"}
        >
          {c.niveau === "bloquant" ? "⛔ " : "⚠ "}
          {c.message}
        </li>
      ))}
    </ul>
  );
}
