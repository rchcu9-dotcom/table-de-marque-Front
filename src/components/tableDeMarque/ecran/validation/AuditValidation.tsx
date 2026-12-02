import type { AuditValidationEntree } from "../../../../api/tableDeMarque";
import { heure } from "../../../../utils/filDeGlace";

/** Journal d'audit du résultat (validé par…, rouvert à… avec motif), les plus récents d'abord. */
export default function AuditValidation({ audit }: { audit: AuditValidationEntree[] }) {
  if (audit.length === 0) return null;
  return (
    <ul aria-label="Historique de validation" data-testid="audit-validation" className="space-y-0.5 text-xs text-[var(--tdm-attenue)]">
      {audit.map((a, i) => (
        <li key={`${a.createdAt}-${i}`}>
          {a.action === "VALIDER"
            ? `Validé par ${a.initiales ?? "?"} à ${heure(a.createdAt)} (${a.score1}–${a.score2})`
            : `Rouvert à ${heure(a.createdAt)} : ${a.motif ?? ""}`}
        </li>
      ))}
    </ul>
  );
}
