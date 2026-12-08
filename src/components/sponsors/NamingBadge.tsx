import { useState } from "react";
import type { Partenaire } from "../../api/partenaire";

interface Props {
  partner: Partenaire;
}

/** En dessous de cette hauteur naturelle, le logo est illisible (spec ux-page-tournoi-5v5-ergonomie R6). */
const HAUTEUR_MIN_LOGO_PX = 8;

export default function NamingBadge({ partner }: Props) {
  const [logoMasque, setLogoMasque] = useState(false);
  const inner = (
    <span className="inline-flex items-center gap-1.5">
      {partner.logoUrl && !logoMasque && (
        // Arch A6 : fond clair systématique (lisible même pour un logo sombre), hauteur mini 16 px.
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-white/90 px-1" data-testid="naming-logo">
          <img
            src={partner.logoUrl}
            alt={partner.nom}
            className="h-4 min-h-4 max-w-16 w-auto object-contain"
            onLoad={(e) => {
              if (e.currentTarget.naturalHeight < HAUTEUR_MIN_LOGO_PX) setLogoMasque(true);
            }}
            onError={() => setLogoMasque(true)}
          />
        </span>
      )}
      <span className="text-xs text-slate-400 font-normal">{partner.nom}</span>
    </span>
  );

  if (partner.urlSite) {
    return (
      <a
        href={partner.urlSite}
        target="_blank"
        rel="noopener noreferrer"
        className="block mt-0.5 hover:opacity-80 transition-opacity"
      >
        {inner}
      </a>
    );
  }
  return <span className="block mt-0.5">{inner}</span>;
}
