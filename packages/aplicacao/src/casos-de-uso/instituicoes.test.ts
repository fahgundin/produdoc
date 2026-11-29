import { FichaFamilia, Instituicao, Usuario, type DadosDaInstituicao } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import type { Ator } from '../acesso';
import { cenario } from '../testes/cenario';
import {
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
} from '../testes';
import {
  CadastrarInstituicao,
  ConsultarMinhaInstituicao,
  ListarInstituicoes,
  mensagemDeConvite,
  ReencaminharLead,
} from './instituicoes';

const admin: Ator = {
  usuarioId: 'admin-1',
  instituicaoId: 'coop-1',
  papel: 'administrador-da-instituicao',
};
const tecnico: Ator = { usuarioId: 'tec-1', instituicaoId: 'coop-1', papel: 'intermediario' };
const colega: Ator = { usuarioId: 'tec-3', instituicaoId: 'coop-1', papel: 'intermediario' };

const dados = (mudancas: Partial<DadosDaInstituicao> = {}): DadosDaInstituicao => ({
  nome: 'Cooperativa Exemplo',
  tipo: 'cooperativa-de-credito',
  municipios: ['Poconé'],
  apelidos: ['a cooperativa'],
  intermediarios: [],
  ...mudancas,
});

const usuario = (id: string, instituicaoId: string, ativo = true) => {
  const u = Usuario.criar({
    id,
    nome: `Pessoa ${id}`,
    email: `${id}@exemplo.org`,
    instituicaoId,
    papel: 'intermediario',
    senhaCifrada: 'x',
  });
  if (!ativo) u.desativar();
  return u;
};

async function montarCadastro() {
  const base = cenario();
  const instituicoes = new RepositorioDeInstituicoesEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  await usuarios.salvar(usuario('tec-1', 'coop-1'));
  await usuarios.salvar(usuario('tec-2', 'empaer-1'));
  await usuarios.salvar(usuario('tec-inativo', 'coop-1', false));
  const ids = new GeradorDeIdSequencial();
  const cadastrar = new CadastrarInstituicao(instituicoes, usuarios, ids, base.relogio);
  return { ...base, instituicoes, usuarios, ids, cadastrar };
}

describe('CadastrarInstituicao', () => {
  it('o administrador cadastra a própria instituição, com código de convite', async () => {
    const { cadastrar, instituicoes } = await montarCadastro();
    const criada = await cadastrar.executar(admin, dados());
    expect(criada.id).toBe('coop-1');
    expect(criada.codigoDeConvite).toBe('PD-FICHA1');
    expect((await instituicoes.buscarPorCodigo('PD-FICHA1'))?.nome).toBe('Cooperativa Exemplo');
  });

  it('alterar mantém o código e troca os dados', async () => {
    const { cadastrar } = await montarCadastro();
    const criada = await cadastrar.executar(admin, dados());
    const alterada = await cadastrar.executar(admin, dados({ nome: 'Novo Nome' }));
    expect(alterada.nome).toBe('Novo Nome');
    expect(alterada.codigoDeConvite).toBe(criada.codigoDeConvite);
  });

  it('gera outro código se o primeiro já é de outra instituição', async () => {
    const { cadastrar, instituicoes, relogio } = await montarCadastro();
    await instituicoes.salvar(Instituicao.criar('outra', dados(), 'PD-FICHA1', relogio.agora()));
    expect((await cadastrar.executar(admin, dados())).codigoDeConvite).toBe('PD-FICHA2');
  });

  it('desiste depois de cinco códigos ocupados', async () => {
    const { cadastrar, instituicoes, relogio } = await montarCadastro();
    for (let n = 1; n <= 5; n += 1) {
      await instituicoes.salvar(
        Instituicao.criar(`o${n}`, dados(), `PD-FICHA${n}`, relogio.agora()),
      );
    }
    await expect(cadastrar.executar(admin, dados())).rejects.toMatchObject({
      codigo: 'CODIGO_INDISPONIVEL',
    });
  });

  it('só o administrador cadastra', async () => {
    const { cadastrar } = await montarCadastro();
    await expect(cadastrar.executar(tecnico, dados())).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
  });

  it('pessoa com login precisa ser colega ativo da mesma instituição', async () => {
    const { cadastrar } = await montarCadastro();
    const com = (usuarioId: string) =>
      dados({ intermediarios: [{ nome: 'Pessoa', apelidos: [], usuarioId }] });
    await expect(cadastrar.executar(admin, com('tec-1'))).resolves.toBeInstanceOf(Instituicao);
    for (const id of ['tec-2', 'tec-inativo', 'nao-existe']) {
      await expect(cadastrar.executar(admin, com(id))).rejects.toMatchObject({
        codigo: 'INTERMEDIARIO_INVALIDO',
      });
    }
    await expect(
      cadastrar.executar(admin, dados({ intermediarios: [{ nome: 'Sem login', apelidos: [] }] })),
    ).resolves.toBeInstanceOf(Instituicao);
  });
});

describe('ConsultarMinhaInstituicao e ListarInstituicoes', () => {
  it('devolve o cadastro de quem está logado ou avisa que não há', async () => {
    const { cadastrar, instituicoes } = await montarCadastro();
    const consultar = new ConsultarMinhaInstituicao(instituicoes);
    await expect(consultar.executar(tecnico)).rejects.toMatchObject({
      codigo: 'INSTITUICAO_NAO_CADASTRADA',
    });
    await cadastrar.executar(admin, dados());
    expect((await consultar.executar(tecnico)).nome).toBe('Cooperativa Exemplo');
    expect((await new ListarInstituicoes(instituicoes).executar()).map((i) => i.id)).toEqual([
      'coop-1',
    ]);
  });

  it('o texto do convite leva o código', () => {
    expect(mensagemDeConvite('PD-FICHA1')).toBe(
      'Olá! Quero fazer meu cadastro. Código de convite: PD-FICHA1',
    );
  });
});

describe('ReencaminharLead', () => {
  async function montarLead(opcoes: { falhaNoEnvio?: boolean; dono?: string } = {}) {
    const base = await montarCadastro();
    const agora = base.relogio.agora();
    await base.instituicoes.salvar(Instituicao.criar('coop-1', dados(), 'PD-COOP1', agora));
    await base.instituicoes.salvar(
      Instituicao.criar(
        'empaer-1',
        dados({ nome: 'Empaer Exemplo', tipo: 'ater', municipios: ['Poconé'] }),
        'PD-EMPA1',
        agora,
      ),
    );
    const f = FichaFamilia.criar({
      id: 'f1',
      nomeResponsavel: 'Agricultor(a)',
      telefone: '65999990001',
      municipio: 'Poconé',
      uf: 'MT',
      origem: 'whatsapp',
      agora,
    });
    f.mudarEtapa('em-validacao', 'sistema', agora);
    f.mudarEtapa('novo-lead', 'sistema', agora);
    f.rotear(
      { instituicaoId: 'coop-1', ...(opcoes.dono ? { intermediarioId: opcoes.dono } : {}) },
      'municipio',
      agora,
    );
    await base.repositorio.salvar(f);
    const mensageiro = new MensageiroEspiao();
    if (opcoes.falhaNoEnvio) {
      mensageiro.enviarTexto = async () => {
        throw new Error('fora do ar');
      };
    }
    const caso = new ReencaminharLead(base.acesso, base.instituicoes, mensageiro, base.relogio);
    return { ...base, caso, mensageiro };
  }

  it('passa o lead a outra instituição, registra o motivo e avisa a família', async () => {
    const { caso, mensageiro, trilha } = await montarLead();
    const { ficha, avisoNaoEnviado } = await caso.executar({
      ator: tecnico,
      fichaId: 'f1',
      instituicaoId: 'empaer-1',
      observacao: 'Atende a comunidade dela',
    });
    expect(avisoNaoEnviado).toBe(false);
    expect(ficha.instituicaoId).toBe('empaer-1');
    expect(ficha.eventos).toContainEqual(
      expect.objectContaining({
        tipo: 'ficha-atribuida',
        motivo: 'reencaminhado',
        autor: 'tec-1',
        observacao: 'Atende a comunidade dela',
      }),
    );
    expect(mensageiro.enviadas[0]!.texto).toBe(
      'Seu cadastro foi para Empaer Exemplo, em Poconé. Uma pessoa de lá vai falar com você por aqui.',
    );
    expect(ficha.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-enviada' });
    expect(trilha.registros).toContainEqual(expect.objectContaining({ acao: 'alterou' }));
  });

  it('falha no aviso não desfaz o reencaminhamento', async () => {
    const { caso, repositorio } = await montarLead({ falhaNoEnvio: true });
    const r = await caso.executar({ ator: tecnico, fichaId: 'f1', instituicaoId: 'empaer-1' });
    expect(r.avisoNaoEnviado).toBe(true);
    expect((await repositorio.buscarPorId('f1'))?.instituicaoId).toBe('empaer-1');
  });

  it('recusa destino não cadastrado, a mesma instituição e lead de outra pessoa', async () => {
    const { caso } = await montarLead({ dono: 'tec-1' });
    await expect(
      caso.executar({ ator: tecnico, fichaId: 'f1', instituicaoId: 'nao-existe' }),
    ).rejects.toMatchObject({ codigo: 'INSTITUICAO_NAO_CADASTRADA' });
    await expect(
      caso.executar({ ator: tecnico, fichaId: 'f1', instituicaoId: 'coop-1' }),
    ).rejects.toMatchObject({ codigo: 'MESMA_INSTITUICAO' });
    await expect(
      caso.executar({ ator: colega, fichaId: 'f1', instituicaoId: 'empaer-1' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    await expect(
      caso.executar({ ator: admin, fichaId: 'f1', instituicaoId: 'empaer-1' }),
    ).resolves.toMatchObject({ avisoNaoEnviado: false });
  });

  it('outra instituição não vê o lead e o da fila geral não se reencaminha', async () => {
    const { caso, repositorio, relogio } = await montarLead();
    const daEmpaer: Ator = {
      usuarioId: 'tec-2',
      instituicaoId: 'empaer-1',
      papel: 'intermediario',
    };
    await expect(
      caso.executar({ ator: daEmpaer, fichaId: 'f1', instituicaoId: 'coop-1' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });

    const geral = FichaFamilia.criar({
      id: 'f2',
      nomeResponsavel: 'Agricultor(a)',
      telefone: '65999990002',
      municipio: '',
      uf: 'MT',
      origem: 'whatsapp',
      agora: relogio.agora(),
    });
    geral.mudarEtapa('em-validacao', 'sistema', relogio.agora());
    geral.mudarEtapa('novo-lead', 'sistema', relogio.agora());
    await repositorio.salvar(geral);
    await expect(
      caso.executar({ ator: tecnico, fichaId: 'f2', instituicaoId: 'empaer-1' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
  });

  it('outra pessoa mexeu no lead ao mesmo tempo: recusa', async () => {
    const { caso, repositorio, acesso } = await montarLead();
    acesso.salvarLead = async () => false;
    await expect(
      caso.executar({ ator: tecnico, fichaId: 'f1', instituicaoId: 'empaer-1' }),
    ).rejects.toMatchObject({ codigo: 'LEAD_INDISPONIVEL' });
    expect((await repositorio.buscarPorId('f1'))?.instituicaoId).toBe('coop-1');
  });
});
