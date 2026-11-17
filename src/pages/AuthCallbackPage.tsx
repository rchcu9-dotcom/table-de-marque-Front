import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { consumeRedirectPath } from '../auth/postLoginRedirect';
import { marquerArriveeStatut } from '../auth/arriveeStatutInscription';
import { fetchMaCandidature } from '../api/inscription';
import Spinner from '../components/ds/Spinner';

const PAGE_INSCRIPTION = '/inscription';

/**
 * Page de callback OAuth — reçoit ?token= depuis le backend,
 * stocke le JWT, met à jour le contexte Auth, invalide le cache profil,
 * puis redirige :
 * - vers /inscription (son statut) si le référent a une candidature,
 *   quelle que soit la page d'où il s'est connecté ;
 * - sinon vers la page d'origine (mémorisée avant /connexion).
 */
export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setAuthToken } = useAuth();

  // StrictMode rejoue l'effet : le chemin mémorisé est consommé à la première
  // exécution, la seconde le perdrait (le ref survit au remontage simulé).
  const demarre = useRef(false);

  useEffect(() => {
    if (demarre.current) return;
    demarre.current = true;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const cheminMemorise = consumeRedirectPath(PAGE_INSCRIPTION);

    async function destination(): Promise<string> {
      if (!token) return cheminMemorise;
      try {
        if (await fetchMaCandidature(token)) return PAGE_INSCRIPTION;
      } catch {
        // Candidature injoignable : on ne bloque pas la connexion pour autant.
      }
      return cheminMemorise;
    }

    if (token) {
      setAuthToken(token);
      // Invalide le cache profil pour forcer un rechargement post-login
      void queryClient.invalidateQueries({ queryKey: ['inscription', 'profil'] });
      void queryClient.invalidateQueries({ queryKey: ['inscription', 'ma-candidature'] });
    }

    void destination().then((chemin) => {
      if (chemin === PAGE_INSCRIPTION) marquerArriveeStatut();
      void navigate(chemin, { replace: true });
    });
    // setAuthToken est stable (définie hors du render cycle), navigate aussi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <Spinner />;
}
