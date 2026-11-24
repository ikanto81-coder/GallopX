import {StrictMode} from 'react';
import axios from 'axios';
import { API_BASE } from './lib/api';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './contrast-aa.css';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { renderSeoRoute } from './components/seo';
import { CookieConsent } from './components/legal/CookieConsent';

if (API_BASE) {
  axios.defaults.baseURL = API_BASE;
}
// Attach the Firebase ID token to our own /api calls so the server can apply tier limits.
axios.interceptors.request.use(async (config) => {
  const url = String(config.url || '');
  if (url.startsWith('/api/') || (API_BASE && url.startsWith(API_BASE))) {
    try {
      const { auth } = await import('./lib/firebase');
      const tok = await auth.currentUser?.getIdToken();
      if (tok) config.headers.set('Authorization', `Bearer ${tok}`);
    } catch { /* guest */ }
  }
  return config;
});

const seoPage = renderSeoRoute(window.location.pathname);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      {seoPage ? (
        seoPage
      ) : (
        <AuthProvider>
          <App />
        </AuthProvider>
      )}
      <CookieConsent />
    </LanguageProvider>
  </StrictMode>,
);
