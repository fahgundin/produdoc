import { montarApp } from './composicao';
import { carregarDadosFicticios } from './dados-ficticios';

const { app, dependencias } = montarApp();
await carregarDadosFicticios(dependencias.repositorio);
await app.listen({ port: Number(process.env.PORTA ?? 3333), host: '0.0.0.0' });
