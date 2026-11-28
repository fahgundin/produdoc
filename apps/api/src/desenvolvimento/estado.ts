/** Estado em memória do painel de debug (#32). Só existe com o debug habilitado. */

/** Falhas simuladas, ligadas e desligadas pelo painel de debug. */
export class Simulacoes {
  falhaNoEnvio = false;
  transcricaoIndisponivel = false;
}

export interface MensagemDaConversa {
  telefone: string;
  direcao: 'recebida' | 'enviada';
  texto: string;
  em: Date;
  correlacao?: string;
}

/** Conversas simuladas: o que o "agricultor" mandou e o que o sistema respondeu. */
export class Conversas {
  private readonly mensagens: MensagemDaConversa[] = [];

  registrar(m: MensagemDaConversa): MensagemDaConversa {
    this.mensagens.push(m);
    return m;
  }

  /** Marca com a correlação as mensagens registradas a partir de `desde` (índice). */
  correlacionar(desde: number, correlacao: string) {
    for (const m of this.mensagens.slice(desde)) m.correlacao ??= correlacao;
  }

  get tamanho() {
    return this.mensagens.length;
  }

  doTelefone(telefone: string): MensagemDaConversa[] {
    return this.mensagens.filter((m) => m.telefone === telefone).map((m) => ({ ...m }));
  }

  telefones(): string[] {
    return [...new Set(this.mensagens.map((m) => m.telefone))];
  }
}

/** O que as rotas de debug precisam do transcritor de desenvolvimento (implementado na saída). */
export interface RegistroDeAudioSimulado {
  registrarAudio(textoFalado: string): string;
}
