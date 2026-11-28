import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { criarClienteHttp } from './servicos/cliente-api';
import './estilo.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App api={criarClienteHttp()} />
  </StrictMode>,
);
