import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import App from './App';
import './styles/global.css';
import { MatchStreamListener } from './providers/MatchStreamListener';
import { ChallengeStreamListener } from './providers/ChallengeStreamListener';
import { SelectedTeamProvider, SelectedTeamAuthSync } from './providers/SelectedTeamProvider';
import { queryClient } from './queryClient';
import { setupQueryPersistence } from './queryPersist';
import { AuthProvider } from './auth/AuthContext';
import { NotificationsProvider } from './providers/NotificationsProvider';
import { enregistrerServiceWorker } from './push/serviceWorker';

setupQueryPersistence();
void enregistrerServiceWorker();

if (import.meta.env.DEV) {
  // Aid local troubleshooting of env injection
  console.log('VITE_API_BASE_URL =', import.meta.env.VITE_API_BASE_URL);
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <SelectedTeamProvider>
        <MatchStreamListener />
        <ChallengeStreamListener />
        <AuthProvider>
          <SelectedTeamAuthSync />
          <NotificationsProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </NotificationsProvider>
        </AuthProvider>
      </SelectedTeamProvider>
      {/* Spec ux-nav-onglets-debordement-vers-plus R8 : sur demande seulement (le bouton flottant
          masquait l'onglet de droite de la barre du bas), et en haut à gauche. */}
      {import.meta.env.DEV && import.meta.env.VITE_QUERY_DEVTOOLS === 'true' ? (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="top-left" />
      ) : null}
    </QueryClientProvider>
  </React.StrictMode>,
);
