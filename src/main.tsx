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
axios.defaults.withCredentials = true;
// Attach the Firebase ID token (and admin header) so /api/data/races returns the paid/admin card.
axios.interceptors.request.use(async (config) => {
  const url = String(config.url || '');
  if (url.startsWith('/api/') || (API_BASE && url.startsWith(API_BASE))) {
    const setH = (k: string, v: string) => {
      const h: any = config.headers || {};
      if (typeof h.set === 'function') h.set(k, v);
      else h[k] = v;
      config.headers = h;
    };
    try {
      const { auth } = await import('./lib/firebase');
      const tok = await auth.currentUser?.getIdToken();
      if (tok) setH('Authorization', `Bearer ${tok}`);
    } catch { /* guest */ }
    try {
      const adm = localStorage.getItem('gallopx_admin_token');
      if (adm) setH('X-GallopX-Admin', adm);
    } catch { /* */ }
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
