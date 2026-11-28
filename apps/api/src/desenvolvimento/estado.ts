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

/** Conversas simuladas: o que o "agricultor" mandou e o que o sistema respondeu (últimas `limite`). */
export class Conversas {
  private readonly mensagens: MensagemDaConversa[] = [];

  constructor(private readonly limite = 500) {}

  registrar(m: MensagemDaConversa): MensagemDaConversa {
    this.mensagens.push(m);
    if (this.mensagens.length > this.limite)
      this.mensagens.splice(0, this.mensagens.length - this.limite);
    return m;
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
