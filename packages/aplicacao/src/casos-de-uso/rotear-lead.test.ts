import { FichaFamilia, Instituicao, Usuario, type DadosDaInstituicao } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import {
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
} from '../testes';
import { RotearLead } from './rotear-lead';

const AGORA = new Date('2026-11-29T12:00:00Z');

const instituicao = (id: string, codigo: string, d: Partial<DadosDaInstituicao>) =>
  Instituicao.criar(
    id,
    { nome: id, tipo: 'ater', municipios: [], apelidos: [], intermediarios: [], ...d },
    codigo,
    AGORA,
  );

const usuario = (id: string, instituicaoId: string) =>
  Usuario.criar({
    id,
    nome: `Pessoa ${id}`,
    email: `${id}@exemplo.org`,
    instituicaoId,
    papel: 'intermediario',
    senhaCifrada: 'x',
  });

function lead(opcoes: { falas?: string[]; municipio?: string; consentiu?: boolean } = {}) {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Agricultor(a)',
    telefone: '65999990001',
    municipio: opcoes.municipio ?? '',
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
  });
  if (opcoes.consentiu !== false) {
    f.registrarConsentimento({ aceito: true, em: AGORA, versao: 'v', canal: 'whatsapp' });
  }
  for (const texto of opcoes.falas ?? []) {
    f.registrarMensagemRecebida({ texto, formato: 'texto', encaminhada: false }, AGORA);
  }
  f.mudarEtapa('em-validacao', 'sistema', AGORA);
  f.mudarEtapa('novo-lead', 'sistema', AGORA);
  return f;
}

async function montar(ficha: FichaFamilia, opcoes: { mensageiroFalha?: boolean } = {}) {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const instituicoes = new RepositorioDeInstituicoesEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const mensageiro = new MensageiroEspiao();
  if (opcoes.mensageiroFalha) {
    mensageiro.enviarTexto = async () => {
      throw new Error('fora do ar');
    };
  }
  await usuarios.salvar(usuario('tec-1', 'empaer-pocone'));
  await usuarios.salvar(usuario('tec-2', 'outra'));
  for (const i of [
    instituicao('sicredi-pocone', 'PD-AAAA01', {
      nome: 'Sicredi Poconé',
      apelidos: ['Sicredi'],
      municipios: ['Poconé'],
    }),
    instituicao('sicredi-caceres', 'PD-AAAA02', {
      nome: 'Sicredi Cáceres',
      apelidos: ['Sicredi'],
      municipios: ['Cáceres'],
    }),
    instituicao('empaer-pocone', 'PD-AAAA03', {
      nome: 'Empaer Poconé',
      apelidos: ['Empaer'],
      municipios: ['Poconé', 'Nossa Senhora do Livramento'],
      intermediarios: [
        { nome: 'Técnico Exemplo', apelidos: [], usuarioId: 'tec-1' },
        { nome: 'Técnica Modelo', apelidos: [], usuarioId: 'tec-2' },
      ],
    }),
  ]) {
    await instituicoes.salvar(i);
  }
  await repositorio.salvar(ficha);
  const caso = new RotearLead(
    repositorio,
    instituicoes,
    usuarios,
    mensageiro,
    new RelogioFixo(AGORA),
  );
  const ler = async () => (await repositorio.buscarPorId('f1'))!;
  return { caso, repositorio, instituicoes, mensageiro, ler };
}

describe('RotearLead', () => {
  it('convite: atribui à instituição do QR, registra o motivo e avisa a família', async () => {
    const f = lead({ municipio: 'Poconé' });
    f.registrarConvite('PD-AAAA03', AGORA);
    const { caso, mensageiro, ler } = await montar(f);

    expect(await caso.executar('f1')).toEqual({
      roteado: true,
      motivo: 'convite',
      destino: { instituicaoId: 'empaer-pocone' },
      avisoEnviado: true,
    });
    const ficha = await ler();
    expect(ficha.instituicaoId).toBe('empaer-pocone');
    expect(ficha.eventos).toContainEqual(
      expect.objectContaining({
        tipo: 'ficha-atribuida',
        motivo: 'convite',
        autor: 'sistema',
        observacao: 'Roteamento automático: convite (Empaer Poconé)',
      }),
    );
    const aviso =
      'Seu cadastro foi para Empaer Poconé, em Poconé. Uma pessoa de lá vai falar com você por aqui.';
    expect(mensageiro.enviadas).toEqual([{ telefone: '5565999990001', texto: aviso }]);
    expect(ficha.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-enviada', texto: aviso });
  });

  it('citação de pessoa com login ativo na instituição: chega já com o responsável', async () => {
    const { caso, ler } = await montar(lead({ falas: ['quem me ajuda é o Técnico Exemplo'] }));
    expect(await caso.executar('f1')).toMatchObject({
      roteado: true,
      motivo: 'citacao',
      destino: { instituicaoId: 'empaer-pocone', intermediarioId: 'tec-1' },
    });
    expect((await ler()).intermediarioId).toBe('tec-1');
  });

  it('pessoa citada cujo login é de outra instituição não vira responsável', async () => {
    const { caso, ler } = await montar(lead({ falas: ['falei com a Técnica Modelo'] }));
    expect(await caso.executar('f1')).toMatchObject({
      destino: { instituicaoId: 'empaer-pocone' },
    });
    expect((await ler()).intermediarioId).toBeUndefined();
  });

  it('município: a única instituição que atende lá; o aviso diz o município', async () => {
    const { caso, mensageiro } = await montar(lead({ municipio: 'Nossa Senhora do Livramento' }));
    expect(await caso.executar('f1')).toMatchObject({ roteado: true, motivo: 'municipio' });
    expect(mensageiro.enviadas[0]!.texto).toContain(
      'Empaer Poconé, em Nossa Senhora do Livramento.',
    );
  });

  it('sem critério: fica na fila geral, sem mensagem', async () => {
    const { caso, mensageiro, ler } = await montar(lead({ municipio: 'Poconé' }));
    expect(await caso.executar('f1')).toEqual({ roteado: false, motivo: 'fila-geral' });
    expect(mensageiro.enviadas).toEqual([]);
    expect((await ler()).instituicaoId).toBeUndefined();
  });

  it('marcas do bot na fala não contam como citação', async () => {
    const { caso } = await montar(lead({ falas: ['[áudio sobre a Empaer não entendido]'] }));
    expect(await caso.executar('f1')).toEqual({ roteado: false, motivo: 'fila-geral' });
  });

  it('menção ambígua: pergunta com as opções numeradas e espera a resposta', async () => {
    const { caso, mensageiro, ler } = await montar(lead({ falas: ['sou do Sicredi'] }));
    expect(await caso.executar('f1')).toEqual({ roteado: false, motivo: 'pergunta-enviada' });
    expect(mensageiro.enviadas[0]!.texto).toBe(
      'Você falou de mais de um lugar. Qual deles vai cuidar do seu cadastro? Responda com o número:\n' +
        '1. Sicredi Cáceres (Cáceres)\n2. Sicredi Poconé (Poconé)',
    );
    const ficha = await ler();
    expect(ficha.escolhaDeInstituicao).toEqual(['sicredi-caceres', 'sicredi-pocone']);
    expect(await caso.executar('f1')).toEqual({ roteado: false, motivo: 'aguardando-escolha' });
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('resposta à pergunta pelo número ou pelo nome escolhe a opção', async () => {
    const { caso, ler } = await montar(lead({ falas: ['sou do Sicredi'] }));
    await caso.executar('f1');
    const ficha = await ler();
    expect((await caso.opcaoEscolhida(ficha, '1'))?.id).toBe('sicredi-caceres');
    expect((await caso.opcaoEscolhida(ficha, 'o de Sicredi Poconé'))?.id).toBe('sicredi-pocone');
    expect(await caso.opcaoEscolhida(ficha, '7')).toBeUndefined();
    expect(await caso.opcaoEscolhida(ficha, 'tenho dez hectares')).toBeUndefined();

    const escolhida = (await caso.opcaoEscolhida(ficha, '1'))!;
    expect(await caso.confirmarEscolha('f1', escolhida)).toBe(
      'Seu cadastro foi para Sicredi Cáceres, em Cáceres. Uma pessoa de lá vai falar com você por aqui.',
    );
    const atual = await ler();
    expect(atual.instituicaoId).toBe('sicredi-caceres');
    expect(atual.escolhaDeInstituicao).toEqual([]);
    expect(atual.eventos.at(-1)).toMatchObject({ tipo: 'ficha-atribuida', motivo: 'citacao' });
    // Já roteado: nem escolha nem novo roteamento.
    expect(await caso.opcaoEscolhida(atual, '1')).toBeUndefined();
    expect(await caso.confirmarEscolha('f1', escolhida)).toBeUndefined();
  });

  it('sem pergunta pendente, nada é escolha', async () => {
    const { caso, instituicoes } = await montar(lead());
    const qualquer = (await instituicoes.buscarPorId('sicredi-pocone'))!;
    expect(await caso.opcaoEscolhida(lead(), '1')).toBeUndefined();
    expect(await caso.confirmarEscolha('f1', qualquer)).toBeUndefined();
    expect(await caso.confirmarEscolha('outra', qualquer)).toBeUndefined();
  });

  it('não roteia sem consentimento, fora da caixa de leads, já atribuído ou ficha inexistente', async () => {
    const semAceite = await montar(lead({ consentiu: false, municipio: 'Cáceres' }));
    expect(await semAceite.caso.executar('f1')).toEqual({
      roteado: false,
      motivo: 'sem-consentimento',
    });
    expect(await semAceite.caso.executar('nao-existe')).toEqual({
      roteado: false,
      motivo: 'ficha-nao-encontrada',
    });

    const conferencia = lead({ municipio: 'Cáceres' });
    conferencia.mudarEtapa('em-conferencia', 'tec-1', AGORA);
    expect(await (await montar(conferencia)).caso.executar('f1')).toEqual({
      roteado: false,
      motivo: 'fora-da-caixa-de-leads',
    });

    const atribuido = lead({ municipio: 'Cáceres' });
    atribuido.atribuir({ instituicaoId: 'outra' }, 'tec-2', AGORA);
    expect(await (await montar(atribuido)).caso.executar('f1')).toEqual({
      roteado: false,
      motivo: 'ja-atribuido',
    });
  });

  it('ficha que mudou enquanto a lista era lida não é roteada', async () => {
    const { caso, repositorio, instituicoes } = await montar(lead({ municipio: 'Cáceres' }));
    const listar = instituicoes.listar.bind(instituicoes);
    instituicoes.listar = async () => {
      const ficha = (await repositorio.buscarPorId('f1'))!;
      ficha.assumirLead({ instituicaoId: 'x', intermediarioId: 'tec-9' }, AGORA);
      await repositorio.salvar(ficha);
      return listar();
    };
    expect(await caso.executar('f1')).toEqual({ roteado: false, motivo: 'ficha-mudou' });
  });

  it('falha no envio do aviso não desfaz a atribuição', async () => {
    const { caso, ler } = await montar(lead({ municipio: 'Cáceres' }), { mensageiroFalha: true });
    expect(await caso.executar('f1')).toMatchObject({ roteado: true, avisoEnviado: false });
    expect((await ler()).instituicaoId).toBe('sicredi-caceres');
  });
});
