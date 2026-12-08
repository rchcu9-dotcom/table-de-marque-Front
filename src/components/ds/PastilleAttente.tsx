/**
 * Pastille d'une équipe à déterminer (spec ux-libelles-placeholders-groupes-statuts, R2) :
 * « ? » dans un hexagone grisé, jamais d'initiales tirées du libellé d'attente.
 */
export default function PastilleAttente({ size = 32, titre }: { size?: number; titre?: string }) {
  return (
    <span
      role="img"
      aria-label="Équipe à déterminer"
      title={titre}
      data-testid="pastille-attente"
      className="inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        <polygon
          points="50,4 90,27 90,73 50,96 10,73 10,27"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="5"
          strokeDasharray="10 6"
        />
        <text
          x="50"
          y="54"
          dominantBaseline="middle"
          textAnchor="middle"
          fill="#94a3b8"
          fontFamily="Arial, sans-serif"
          fontSize="46"
          fontWeight="700"
        >
          ?
        </text>
      </svg>
    </span>
  );
}
