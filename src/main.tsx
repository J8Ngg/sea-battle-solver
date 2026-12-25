import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// The footer remains usable as native HTML even when the app fails to load.
const about = document.querySelector<HTMLDetailsElement>('#about');
if (about) {
  const key = 'sea-battle-solver:about-open';
  let lastOpen = false;
  try {
    lastOpen = localStorage.getItem(key) === 'true';
    if (lastOpen) about.open = true;
  } catch {
    // Storage may be disabled. The disclosure still works for this visit.
  }

  // Opening a bookmarked instruction should not change the saved preference.
  const revealInstructions = () => {
    if (location.hash !== '#help' && location.hash !== '#model') return;
    const section = about.querySelector<HTMLDetailsElement>(location.hash);
    if (!section) return;
    lastOpen = true;
    about.open = true;
    section.open = true;
    section.scrollIntoView();
  };
  const savePreference = () => {
    if (about.open === lastOpen) return;
    lastOpen = about.open;
    try {
      localStorage.setItem(key, String(about.open));
    } catch {
      // Do not interrupt play if this optional preference cannot be saved.
    }
  };
  revealInstructions();
  savePreference(); // The visitor may have opened the guide while the app loaded.
  window.addEventListener('hashchange', revealInstructions);
  // Native toggle events can still be queued when a fast reload starts.
  // Commit the actual open attribute at the end of the current task.
  new MutationObserver(savePreference).observe(about, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('pagehide', savePreference);
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Saving observations does not depend on offline shell availability.
      console.info('Offline shell unavailable; game saves still use browser storage.');
    });
  });
}
