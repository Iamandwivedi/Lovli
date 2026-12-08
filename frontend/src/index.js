import React from 'react';
import ReactDOM from 'react-dom/client';
// Plus Jakarta Sans, bundled: the three weights the pages use.
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@/index.css';
import App from '@/App';
import { clearOldSession } from '@/lib/clearOldSession';

// Before anything is drawn: sign out whoever the retired web app left signed in.
clearOldSession();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
