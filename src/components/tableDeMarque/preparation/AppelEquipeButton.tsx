import { useMatchPreparation, useMettreAJourPreparation } from "../../../hooks/useMatchPreparation";
import { formatHeureAppel } from "../../../utils/preparation";

type Props = {
  numMatch: number;
  cote: 1 | 2;
  token: string;
  /** Nom de l'équipe, pour l'accessibilité du bouton. */
  equipeNom?: string;
};

/**
 * Bouton « Appeler » d'une équipe au vestiaire. Absent tant que l'équipe n'est
 * pas connue (place non résolue). Une fois appelée : heure d'appel + « Annuler ».
 */
export default function AppelEquipeButton({ numMatch, cote, token, equipeNom }: Props) {
  const { data: prep } = useMatchPreparation(numMatch, token);
  const { mutate, isPending, isError } = useMettreAJourPreparation(numMatch);

  const equipe = cote === 1 ? prep?.equipe1 : prep?.equipe2;
  if (!equipe?.connue) return null;

  const champ = cote === 1 ? "equipe1Appelee" : "equipe2Appelee";
  const testId = `appel-equipe-${numMatch}-${cote}`;
  const nom = equipeNom ? ` ${equipeNom}` : "";

  const envoyer = (appelee: boolean) => mutate({ payload: { [champ]: appelee }, token });

  if (equipe.appeleeAt) {
    return (
      <span data-testid={testId} data-etat="appelee" className="inline-flex items-center gap-2 text-xs">
        <span className="text-emerald-400 font-medium">
          Appelée {formatHeureAppel(equipe.appeleeAt)}
        </span>
        <button
          type="button"
          onClick={() => envoyer(false)}
          disabled={isPending}
          aria-label={`Annuler l'appel de l'équipe${nom}`}
          className="text-slate-400 hover:text-slate-200 underline disabled:opacity-50"
        >
          Annuler
        </button>
        {isError && <span className="text-red-400">Échec</span>}
      </span>
    );
  }

  return (
    <span data-testid={testId} data-etat="a-appeler" className="inline-flex items-center gap-2 text-xs">
      <button
        type="button"
        onClick={() => envoyer(true)}
        disabled={isPending}
        aria-label={`Appeler l'équipe${nom} au vestiaire`}
        className="px-2 py-1 rounded bg-blue-700 hover:bg-blue-600 text-white font-medium disabled:opacity-50"
      >
        Appeler
      </button>
      {isError && <span className="text-red-400">Échec</span>}
    </span>
  );
}
