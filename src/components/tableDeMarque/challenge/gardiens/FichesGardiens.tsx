import type { PassageEquipe } from "../../../../api/challengeSaisie";
import FicheGardien from "./FicheGardien";
import { gardiensPassageComplet } from "./statutFicheGardien";

type Props = {
  passage: PassageEquipe;
  token: string;
};

/**
 * Fiches des gardiens de l'équipe en cours, sous la saisie des joueurs
 * (ateliers en parallèle : gammes chronométrées et vitesse sur la piste).
 */
export default function FichesGardiens({ passage, token }: Props) {
  if (passage.gardiens.length === 0) return null;
  const complet = gardiensPassageComplet(passage.gardiens);
  return (
    <section data-testid="fiches-gardiens" className="space-y-2">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Gardiens</h2>
        <span
          data-testid="gardiens-passage-complet"
          data-complet={complet}
          className={`text-xs ${complet ? "text-emerald-500" : "text-[var(--tdm-attenue)]"}`}
        >
          {complet ? "Gardiens : passage complet" : "Gardiens : 2 temps ou absent requis pour terminer"}
        </span>
      </header>
      {passage.gardiens.map((fiche) => (
        <FicheGardien
          key={fiche.taJoueurId}
          taEquipeId={passage.equipe.taEquipeId}
          fiche={fiche}
          saisieOuverte={passage.saisieOuverte}
          token={token}
        />
      ))}
    </section>
  );
}
