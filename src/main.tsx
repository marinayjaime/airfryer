import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './estilos/app.css';

// Versión publicada, para poder comprobarla sin enseñarla en pantalla.
document.documentElement.dataset.version = __SELLO__;

const raiz = document.getElementById('raiz');
if (raiz) {
  createRoot(raiz).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
