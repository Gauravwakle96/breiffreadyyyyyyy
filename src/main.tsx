import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Safely suppress third-party browser extension errors (e.g. extension attempting to reassign window.fetch getter)
window.addEventListener('error', (event) => {
  if (
    event.filename?.includes('chrome-extension://') ||
    event.message?.includes('Cannot set property fetch') ||
    event.message?.includes('has only a getter')
  ) {
    event.preventDefault();
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (
    event.reason?.message?.includes('Cannot set property fetch') ||
    event.reason?.message?.includes('has only a getter')
  ) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
