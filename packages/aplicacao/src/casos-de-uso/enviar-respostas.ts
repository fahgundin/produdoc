import type { CaixaDeSaida, NovaResposta } from '../portas/caixa-de-saida';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import { proximaTentativa, type PoliticaDeTentativas } from '../politica-de-tentativas';

export type ResultadoDoEnvio = { enviada: true } | { enviada: false; motivo: string };

/**
 * Envia as respostas ao agricultor passando pela caixa de saída (#47).
 * Primeiro grava a intenção (idempotente pela `chave`), depois tenta o envio. Se o envio falha, a
 * intenção fica `pendente` com a próxima tentativa marcada e `tentarPendentes` a reenvia, sem refazer o
 * atendimento. Só uma resposta enviada entra na linha do tempo da ficha.
 * Garantia: pelo menos uma vez. Se o provedor aceitou mas a resposta se perdeu antes da confirmação, o
 * reenvio pode duplicar a mensagem (ADR 0013).
 */
export class EnviarRespostas {
  constructor(
    private readonly saida: CaixaDeSaida,
    private readonly mensageiro: Mensageiro,
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
    private readonly politica: PoliticaDeTentativas,
  ) {}

  /** Já existe intenção para esta chave (enviada, pendente ou esgotada)? */
  async existe(chave: string): Promise<boolean> {
    return (await this.saida.buscar(chave)) !== undefined;
  }

  async enviar(resposta: NovaResposta): Promise<ResultadoDoEnvio> {
    await this.saida.agendar(resposta, this.relogio.agora());
    const atual = await this.saida.buscar(resposta.chave);
    if (atual?.estado === 'enviada') return { enviada: true };
    return this.tentar(resposta.chave);
  }

  async tentar(chave: string): Promise<ResultadoDoEnvio> {
    const r = await this.saida.reivindicar(chave, this.relogio.agora());
    if (!r) return { enviada: false, motivo: 'resposta indisponível para envio agora' };
    try {
      await this.mensageiro.enviarTexto(r.telefone, r.texto);
    } catch (erro) {
      const agora = this.relogio.agora();
      await this.saida.falhar(
        chave,
        erro instanceof Error ? erro.name : 'desconhecido',
        proximaTentativa(this.politica, r.tentativas, agora),
        agora,
      );
      return { enviada: false, motivo: erro instanceof Error ? erro.message : 'falha no envio' };
    }
    await this.saida.confirmar(chave, this.relogio.agora());
    // A ficha é relida: o painel pode ter gravado durante a chamada de rede. Falhar aqui não desfaz o envio.
    try {
      const ficha = await this.repositorio.buscarPorId(r.fichaId);
      if (ficha) {
        ficha.registrarMensagemAutomatica(r.texto, this.relogio.agora());
        await this.repositorio.salvar(ficha);
      }
    } catch {
      // A resposta saiu e está confirmada; só a linha do tempo ficou sem ela.
    }
    return { enviada: true };
  }

  /** Reenvia o que está pendente e vencido; recupera o que ficou preso em "enviando" por reinício. */
  async tentarPendentes(limite = 20): Promise<{ enviadas: number; falhas: number }> {
    const agora = this.relogio.agora();
    await this.saida.recuperarInterrompidas(
      new Date(agora.getTime() - this.politica.travaMs),
      this.politica.maxTentativas,
      agora,
    );
    let enviadas = 0;
    let falhas = 0;
    for (const chave of await this.saida.pendentes(this.relogio.agora(), limite)) {
      const r = await this.tentar(chave).catch(() => ({ enviada: false }) as const);
      if (r.enviada) enviadas += 1;
      else falhas += 1;
    }
    return { enviadas, falhas };
  }
}
