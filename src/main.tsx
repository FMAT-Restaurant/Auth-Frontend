import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Inter se sirve desde el propio sitio (sin Google Fonts): sin peticiones a
// terceros y sin hojas externas que no admiten Subresource Integrity.
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
