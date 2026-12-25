import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/kantumruy-pro';
import '@/shared/styles/index.css'; // Before App, so a feature's own styles come later and win.
import '@/shared/i18n';
import App from '@/app/App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
