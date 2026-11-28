import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { criarClienteDebug } from './cliente-debug';
import './estilo.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App api={criarClienteDebug()} />
  </StrictMode>,
);
