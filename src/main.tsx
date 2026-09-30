import {StrictMode} from 'react';
import axios from 'axios';
import { API_BASE } from './lib/api';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { renderSeoRoute } from './components/seo';
import { CookieConsent } from './components/legal/CookieConsent';

if (API_BASE) {
  axios.defaults.baseURL = API_BASE;
}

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
