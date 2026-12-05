import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AnchoredDocsProvider } from './context/AnchoredDocsContext';
import { LanguageProvider } from './i18n/LanguageContext';
import './styles/fonts.css';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <AnchoredDocsProvider>
        <App />
      </AnchoredDocsProvider>
    </LanguageProvider>
  </StrictMode>
);
