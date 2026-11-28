import type { Mensageiro, Relogio } from '@produdoc/aplicacao';

export interface ConfigDaEvolution {
  url: string;
  apiKey: string;
  instancia: string;
  /** Máximo de mensagens enviadas em qualquer janela de 60 s (padrão 20). */
  porMinuto?: number;
}

export interface AmbienteDoEnvio {
  relogio: Relogio;
  esperar: (ms: number) => Promise<unknown>;
  /** Número em [0, 1), como `Math.random`. */
  aleatorio: () => number;
}

const JANELA = 60_000;
const PRAZO_DA_RESPOSTA = 30_000;

/**
 * Envio pela Evolution API (docs/integracoes/whatsapp.md). Para o número não se comportar como robô de
 * disparo: uma mensagem por vez, limite por minuto, espera variável proporcional ao texto e nenhum reenvio.
 * Os erros nunca trazem telefone nem texto.
 */
export class MensageiroEvolution implements Mensageiro {
  private fila: Promise<unknown> = Promise.resolve();
  private readonly envios: number[] = [];

  constructor(
    private readonly config: ConfigDaEvolution,
    private readonly ambiente: AmbienteDoEnvio,
  ) {}

  enviarTexto(telefone: string, texto: string): Promise<void> {
    const envio = this.fila.then(() => this.enviar(telefone, texto));
    this.fila = envio.catch(() => undefined);
    return envio;
  }

  private async enviar(telefone: string, texto: string): Promise<void> {
    await this.respeitarLimite();
    // De 1 a 6 s conforme o tamanho, com variação de ±30%: nunca um intervalo fixo.
    const base = Math.min(1_000 + texto.length * 30, 6_000);
    const delay = Math.round(base * (0.7 + this.ambiente.aleatorio() * 0.6));
    const raiz = this.config.url.replace(/\/+$/, '');
    const resposta = await fetch(
      `${raiz}/message/sendText/${encodeURIComponent(this.config.instancia)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: this.config.apiKey },
        body: JSON.stringify({ number: telefone, text: texto, delay }),
        // A Evolution só responde depois da espera pedida.
        signal: AbortSignal.timeout(delay + PRAZO_DA_RESPOSTA),
      },
    );
    await resposta.body?.cancel();
    if (!resposta.ok) throw new Error(`Evolution respondeu HTTP ${resposta.status}`);
  }

  private async respeitarLimite(): Promise<void> {
    const limite = this.config.porMinuto ?? 20;
    const agora = () => this.ambiente.relogio.agora().getTime();
    const vencidos = () => {
      while (this.envios[0] !== undefined && this.envios[0] <= agora() - JANELA)
        this.envios.shift();
    };
    vencidos();
    if (this.envios.length >= limite) {
      await this.ambiente.esperar(this.envios[0]! + JANELA - agora());
      vencidos();
    }
    this.envios.push(agora());
  }
}
