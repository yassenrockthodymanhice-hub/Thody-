import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { captureEarlyInstallPrompt } from './utils/pwa';
import './index.css';

// Capture Chromium's beforeinstallprompt before React mounts so it is never missed
captureEarlyInstallPrompt();

// Register Service Worker for offline playability and standalone PWA updates
if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        // Periodically check for updated builds when online
        window.addEventListener('online', () => {
          registration.update().catch(() => {});
        });
      }
    },
    onRegisterError(error) {
      console.warn('Falha ao registar o Service Worker:', error);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
