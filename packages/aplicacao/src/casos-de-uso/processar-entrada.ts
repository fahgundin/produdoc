import { Telefone } from '@produdoc/dominio';
import { FilaPorChave } from '../fila-por-chave';
import type { CaixaDeEntrada } from '../portas/caixa-de-entrada';
import type { Relogio } from '../portas/relogio';
import { proximaTentativa, type PoliticaDeTentativas } from '../politica-de-tentativas';
import type {
  AtenderMensagemWhatsApp,
  MensagemRecebida,
  ResultadoDoAtendimento,
} from './atender-mensagem-whatsapp';

export type ResultadoDaEntrada =
  | { chave: string; estado: 'concluida'; resultado: ResultadoDoAtendimento }
  | { chave: string; estado: 'falhou' | 'esgotada'; erro: string }
  /** Outra execução já levou a entrada, ou ainda não venceu a espera. */
  | { chave: string; estado: 'indisponivel' };

/**
 * Processa as mensagens da caixa de entrada (#47).
 * - `receber` grava a mensagem (idempotente pela `chave`) e é o que o webhook faz antes de responder 200;
 * - `processar` leva uma entrada ao atendimento. Falha vira nova tentativa com espera crescente e, ao
 *   acabar o limite, `esgotada` (fica registrada para recuperação operacional, nunca some);
 * - `processarPendentes` recupera o que um reinício deixou preso e processa o que está vencido, com
 *   falhas independentes;
 * - webhook e worker passam pela mesma fila (#117): um telefone por vez, em ordem, e telefones
 *   diferentes juntos, até `simultaneas`. A entrada só é reivindicada quando chega a vez dela.
 * Reentrega da mesma mensagem não cria outra ficha: a chave é a mesma e o atendimento também ignora
 * o `id` já registrado na ficha.
 */
export class ProcessarEntrada {
  private readonly fila: FilaPorChave;

  constructor(
    private readonly caixa: CaixaDeEntrada,
    private readonly atender: Pick<AtenderMensagemWhatsApp, 'executar'>,
    private readonly relogio: Relogio,
    private readonly politica: PoliticaDeTentativas,
    simultaneas = 1,
  ) {
    this.fila = new FilaPorChave(simultaneas);
  }

  receber(chave: string, mensagem: MensagemRecebida): Promise<'nova' | 'repetida'> {
    return this.caixa.registrar(chave, mensagem, this.relogio.agora());
  }

  /**
   * Com `telefone`, entra na fila na hora da chamada, o que preserva a ordem de quem chama; sem ele, o
   * remetente é buscado na caixa.
   */
  async processar(chave: string, telefone?: string): Promise<ResultadoDaEntrada> {
    const remetente = telefone ?? (await this.caixa.remetente(chave));
    if (!remetente) return { chave, estado: 'indisponivel' };
    return this.naVez(chave, remetente);
  }

  private naVez(chave: string, telefone: string): Promise<ResultadoDaEntrada> {
    // `formas[0]` junta o mesmo celular com e sem o nono dígito.
    return this.fila.executar(Telefone.formasDe(telefone)[0]!, () => this.atenderEntrada(chave));
  }

  private async atenderEntrada(chave: string): Promise<ResultadoDaEntrada> {
    const entrada = await this.caixa.reivindicar(chave, this.relogio.agora());
    if (!entrada?.mensagem) return { chave, estado: 'indisponivel' };
    try {
      const resultado = await this.atender.executar(entrada.mensagem);
      await this.caixa.concluir(chave, this.relogio.agora());
      return { chave, estado: 'concluida', resultado };
    } catch (erro) {
      // Só o tipo do erro: a mensagem do driver ou do provedor pode trazer telefone ou trecho da fala.
      const tipo = erro instanceof Error ? erro.name : 'desconhecido';
      const agora = this.relogio.agora();
      const proxima = proximaTentativa(this.politica, entrada.tentativas, agora);
      await this.caixa.falhar(chave, tipo, proxima, agora);
      return { chave, estado: proxima ? 'falhou' : 'esgotada', erro: tipo };
    }
  }

  async processarPendentes(limite = 20): Promise<ResultadoDaEntrada[]> {
    const agora = this.relogio.agora();
    await this.caixa.recuperarInterrompidas(
      new Date(agora.getTime() - this.politica.travaMs),
      this.politica.maxTentativas,
      agora,
    );
    const emCurso: Promise<ResultadoDaEntrada>[] = [];
    for (const chave of await this.caixa.pendentes(this.relogio.agora(), limite)) {
      // Um de cada vez até entrar na fila, para manter a ordem de chegada de cada telefone.
      const telefone = await this.caixa.remetente(chave);
      if (!telefone) continue;
      const execucao = this.naVez(chave, telefone);
      execucao.catch(() => undefined);
      emCurso.push(execucao);
    }
    // Espera todas antes de repassar um erro: a varredura seguinte não pode começar por cima.
    const fins = await Promise.allSettled(emCurso);
    return fins.map((fim) => {
      if (fim.status === 'rejected') throw fim.reason;
      return fim.value;
    });
  }
}
