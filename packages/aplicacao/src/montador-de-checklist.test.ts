import { FichaFamilia, ModeloDeChecklist, Requisito } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { INSTANTE, catalogoComSeed } from './testes/cenario';
import { MontadorDeChecklist } from './montador-de-checklist';
import { RepositorioDeRequisitosEmMemoria } from './testes/dubles';

const ficha = (uf = 'MT') =>
  FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf,
    origem: 'painel',
    agora: INSTANTE,
  });

describe('MontadorDeChecklist', () => {
  it('requisito inativo no catálogo não entra em checklist novo', async () => {
    const catalogo = await catalogoComSeed();
    const car = await catalogo.buscarPorId('car');
    car?.alterarSituacao('inativo', 'adm', INSTANTE);
    if (car) await catalogo.salvar(car);

    const f = ficha();
    const incluidos = await new MontadorDeChecklist(catalogo).aplicar(f, INSTANTE, 'sistema');
    expect(incluidos).toHaveLength(6);
    expect(f.checklist.item('car')).toBeUndefined();
  });

  it('requisito do modelo que sumiu do catálogo é ignorado', async () => {
    const catalogo = await catalogoComSeed();
    const modelo = await catalogo.buscarModeloPorId('mt-documentos-basicos');
    modelo?.revisar({ requisitoIds: ['cpf'] }, 'adm', INSTANTE);
    if (modelo) await catalogo.salvarModelo(modelo);
    const f = ficha();
    expect(await new MontadorDeChecklist(catalogo).aplicar(f, INSTANTE, 'sistema')).toEqual([
      'cpf',
    ]);
  });

  it('recusa a aplicação explícita de um modelo inativo', async () => {
    const catalogo = await catalogoComSeed();
    const modelo = (await catalogo.buscarModeloPorId('mt-documentos-basicos'))!;
    modelo.alterarSituacao('inativo', 'adm', INSTANTE);
    await catalogo.salvarModelo(modelo);
    await expect(
      new MontadorDeChecklist(catalogo).aplicar(ficha(), INSTANTE, 'adm', modelo.id),
    ).rejects.toMatchObject({ codigo: 'MODELO_INATIVO' });
  });

  it('modelo inativo não é escolhido sozinho', async () => {
    const catalogo = await catalogoComSeed();
    const modelo = await catalogo.buscarModeloPorId('mt-documentos-basicos');
    modelo?.alterarSituacao('inativo', 'adm', INSTANTE);
    if (modelo) await catalogo.salvarModelo(modelo);
    expect(await new MontadorDeChecklist(catalogo).aplicar(ficha(), INSTANTE, 'sistema')).toEqual(
      [],
    );
  });

  it('as regras de aplicabilidade filtram o modelo pelo perfil da ficha', async () => {
    const catalogo = new RepositorioDeRequisitosEmMemoria();
    const requisito = (id: string, regras: Requisito['dados']['regras']) =>
      Requisito.criar({
        id,
        nome: id,
        nomeSimples: id,
        descricao: '',
        camada: 3,
        linkDeReferencia: 'https://exemplo.org/norma',
        regras,
        revisadoPor: 'adm',
        agora: INSTANTE,
      });
    await catalogo.salvar(requisito('terra', []));
    await catalogo.salvar(requisito('contrato-arrendamento', [{ tiposDePosse: ['arrendada'] }]));
    await catalogo.salvarModelo(
      ModeloDeChecklist.criar({
        id: 'm',
        nome: 'M',
        descricao: '',
        uf: 'MT',
        requisitoIds: ['terra', 'contrato-arrendamento'],
        revisadoPor: 'adm',
        agora: INSTANTE,
      }),
    );
    const f = ficha();
    f.registrarDado('tipoDePosse', 'arrendada', 'intermediario', INSTANTE);
    await new MontadorDeChecklist(catalogo).aplicar(f, INSTANTE, 'sistema');
    expect(f.checklist.itens.map((i) => i.id)).toEqual(['terra', 'contrato-arrendamento']);
  });
});
