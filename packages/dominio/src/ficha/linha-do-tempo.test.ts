import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { FichaFamilia } from './ficha-familia';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const ficha = () => {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: t0,
  });
  const { modelo, requisitos } = catalogoInicialDeMT(f.criadaEm);
  f.montarChecklist(modelo, requisitos, f.criadaEm);
  return f;
};

describe('linha do tempo da ficha (#21)', () => {
  describe('mensagens', () => {
    it('guarda a mensagem recebida (texto ou transcrição) com autor agricultor e data', () => {
      const f = ficha();
      f.registrarMensagemRecebida({ texto: 'Bom dia', formato: 'texto', encaminhada: false }, t1);
      f.registrarMensagemRecebida(
        { texto: 'tenho o CAR', formato: 'transcricao', encaminhada: false },
        t2,
      );
      expect(f.eventos.slice(1)).toEqual([
        {
          tipo: 'mensagem-recebida',
          em: t1,
          autor: 'agricultor',
          formato: 'texto',
          texto: 'Bom dia',
          encaminhada: false,
        },
        {
          tipo: 'mensagem-recebida',
          em: t2,
          autor: 'agricultor',
          formato: 'transcricao',
          texto: 'tenho o CAR',
          encaminhada: false,
        },
      ]);
      expect(f.atualizadaEm).toEqual(t2);
    });

    it('guarda a mensagem automática enviada, com autor sistema', () => {
      const f = ficha();
      f.registrarMensagemAutomatica('O próximo passo é o CPF', t1);
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'mensagem-enviada',
        em: t1,
        autor: 'sistema',
        texto: 'O próximo passo é o CPF',
        automatica: true,
      });
    });

    it('guarda a resposta de uma pessoa com o autor e sem espaços sobrando', () => {
      const f = ficha();
      f.responderAoAgricultor('  Posso ajudar!  ', 'tecnico-1', t1);
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'mensagem-enviada',
        em: t1,
        autor: 'tecnico-1',
        texto: 'Posso ajudar!',
        automatica: false,
      });
    });

    it.each([
      ['   ', 'tecnico-1', 'MENSAGEM_VAZIA'],
      ['x'.repeat(4097), 'tecnico-1', 'MENSAGEM_LONGA_DEMAIS'],
      ['oi', ' ', 'AUTOR_OBRIGATORIO'],
    ])('recusa resposta inválida %#', (texto, autor, codigo) => {
      expect(() => ficha().responderAoAgricultor(texto, autor, t1)).toThrow(erro(codigo));
    });
  });

  describe('LGPD: CPF digitado em mensagem nunca fica na linha do tempo', () => {
    it('mascara o CPF da mensagem recebida (texto e transcrição) e da resposta automática', () => {
      const f = ficha();
      f.registrarMensagemRecebida(
        { texto: 'meu cpf é 529.982.247-25', formato: 'texto', encaminhada: false },
        t1,
      );
      f.registrarMensagemRecebida(
        { texto: 'meu cpf é 52998224725', formato: 'transcricao', encaminhada: false },
        t1,
      );
      f.registrarMensagemAutomatica('Recebi o CPF 529 982 247 25', t1);
      const textos = f.eventos.flatMap((e) => ('texto' in e ? [e.texto] : []));
      expect(textos).toEqual([
        'meu cpf é ***.982.247-**',
        'meu cpf é ***.982.247-**',
        'Recebi o CPF ***.982.247-**',
      ]);
      expect(JSON.stringify(f.foto())).not.toContain('52998224725');
    });

    it('mascara o CPF na resposta do intermediário, mas devolve o texto original para enviar', () => {
      const f = ficha();
      const enviado = f.responderAoAgricultor('Confirme o CPF 529.982.247-25', 'tecnico-1', t1);
      expect(enviado).toBe('Confirme o CPF 529.982.247-25');
      expect(f.eventos.at(-1)).toMatchObject({ texto: 'Confirme o CPF ***.982.247-**' });
    });
  });

  describe('mensagem do WhatsApp entregue duas vezes', () => {
    it('guarda o id externo e reconhece uma entrega repetida', () => {
      const f = ficha();
      f.registrarMensagemRecebida(
        { texto: 'oi', formato: 'texto', encaminhada: false, idExterno: 'wamid.1' },
        t1,
      );
      expect(f.eventos.at(-1)).toMatchObject({ idExterno: 'wamid.1' });
      expect(f.jaRegistrouMensagem('wamid.1')).toBe(true);
      expect(f.jaRegistrouMensagem('wamid.2')).toBe(false);
    });
  });

  describe('mensagem encaminhada para pessoa fica em destaque até alguém responder', () => {
    const encaminhar = (f: FichaFamilia, em: Date) =>
      f.registrarMensagemRecebida({ texto: 'ajuda', formato: 'texto', encaminhada: true }, em);

    it('sem mensagem encaminhada, não há destaque', () => {
      const f = ficha();
      f.registrarMensagemRecebida({ texto: 'oi', formato: 'texto', encaminhada: false }, t1);
      expect(f.aguardandoResposta).toBe(false);
    });

    it('destaca depois de encaminhar e mantém mesmo com resposta automática do bot', () => {
      const f = ficha();
      encaminhar(f, t1);
      f.registrarMensagemAutomatica('Vou chamar uma pessoa', t1);
      expect(f.aguardandoResposta).toBe(true);
    });

    it('a resposta de uma pessoa encerra o destaque', () => {
      const f = ficha();
      encaminhar(f, t1);
      f.responderAoAgricultor('Já estou vendo', 'tecnico-1', t2);
      expect(f.aguardandoResposta).toBe(false);
    });

    it('novo pedido de ajuda depois da resposta volta a destacar', () => {
      const f = ficha();
      encaminhar(f, t1);
      f.responderAoAgricultor('Já estou vendo', 'tecnico-1', t1);
      encaminhar(f, t2);
      expect(f.aguardandoResposta).toBe(true);
    });

    it('mensagem comum depois do pedido de ajuda não encerra o destaque', () => {
      const f = ficha();
      encaminhar(f, t1);
      f.registrarMensagemRecebida({ texto: 'oi?', formato: 'texto', encaminhada: false }, t2);
      expect(f.aguardandoResposta).toBe(true);
    });
  });

  describe('documentos', () => {
    it('registra a mudança de situação com autor, de, para e observação', () => {
      const f = ficha();
      f.atualizarDocumento('car', 'irregular', t1, ' CAR suspenso ', 'tecnico-1');
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'documento-alterado',
        em: t1,
        autor: 'tecnico-1',
        documento: 'car',
        de: 'pendente',
        para: 'irregular',
        observacao: 'CAR suspenso',
      });
    });

    it('sem autor informado, o autor é o sistema', () => {
      const f = ficha();
      f.atualizarDocumento('cpf', 'enviado', t1);
      expect(f.eventos.at(-1)).toMatchObject({ autor: 'sistema', para: 'enviado' });
    });

    it('repetir a mesma situação e observação não polui a linha do tempo', () => {
      const f = ficha();
      f.atualizarDocumento('cpf', 'enviado', t1, undefined, 'tecnico-1');
      const total = f.eventos.length;
      f.atualizarDocumento('cpf', 'enviado', t2, undefined, 'tecnico-1');
      expect(f.eventos).toHaveLength(total);
    });

    it('recusa autor vazio', () => {
      expect(() => ficha().atualizarDocumento('cpf', 'enviado', t1, undefined, ' ')).toThrow(
        erro('AUTOR_OBRIGATORIO'),
      );
    });
  });

  describe('dados cadastrais', () => {
    it('registra só o nome do campo (nunca o valor) e quem informou', () => {
      const f = ficha();
      f.registrarDado('comunidade', 'Chapada', 'intermediario', t1, undefined, 'tecnico-1');
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'dado-alterado',
        em: t1,
        autor: 'tecnico-1',
        campo: 'comunidade',
        acao: 'registrado',
      });
    });

    it('registra a conferência de um dado que veio do agricultor', () => {
      const f = ficha();
      f.registrarDado('comunidade', 'Chapada', 'audio', t1);
      expect(f.eventos.at(-1)).toMatchObject({ autor: 'agricultor', acao: 'registrado' });
      f.confirmarDado('comunidade', 'intermediario', t2, 'tecnico-1');
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'dado-alterado',
        em: t2,
        autor: 'tecnico-1',
        campo: 'comunidade',
        acao: 'confirmado',
      });
    });
  });

  it('foto e restaurar preservam os novos eventos', () => {
    const f = ficha();
    f.registrarMensagemRecebida({ texto: 'ajuda', formato: 'texto', encaminhada: true }, t1);
    f.responderAoAgricultor('Oi', 'tecnico-1', t2);
    f.atualizarDocumento('cpf', 'enviado', t2, undefined, 'tecnico-1');
    f.registrarDado('comunidade', 'Chapada', 'intermediario', t2, undefined, 'tecnico-1');
    const volta = FichaFamilia.restaurar(f.foto());
    expect(volta.foto()).toEqual(f.foto());
    expect(volta.aguardandoResposta).toBe(false);
  });
});
