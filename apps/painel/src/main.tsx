import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { criarClienteHttp } from './servicos/cliente-api';
import './estilo.css';

/** Só em desenvolvimento: atalhos para os logins de demonstração (ver README). */
const LOGINS_DE_DEMONSTRACAO = import.meta.env.DEV
  ? [
      'tecnica@cooperativa-exemplo.org',
      'gestora@cooperativa-exemplo.org',
      'tecnico@empaer-exemplo.org',
    ]
  : [];

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App
      api={criarClienteHttp({ armazenamento: window.sessionStorage })}
      loginsDeDemonstracao={LOGINS_DE_DEMONSTRACAO}
      fichaInicial={new URLSearchParams(window.location.search).get('ficha')}
    />
  </StrictMode>,
);
