import {
  Cpf,
  emAndamento,
  municipiosDeMTNoTexto,
  nomeCompletoNoTexto,
  type AtendimentoSemCar,
  type FichaFamilia,
  type OrigemDoDado,
  type RelacaoComATerra,
  type RespostaSobrePapel,
} from '@produdoc/dominio';
import { escolhaDoMenu } from './escolha-do-menu';
import { simOuNao } from './sim-ou-nao';
import * as T from './textos';

export interface RespostaDoRoteiro {
  texto: string;
  /** Precisa de uma pessoa: a ficha fica em destaque na fila. */
  encaminhada?: boolean;
  /** É a gravação do plano: só se diz "salvei" depois que ela der certo. */
  salvaPlano?: boolean;
}

/** Menos palavras que isso é só a resposta; mais que isso é uma história, que também é lida. */
export const PALAVRAS_DE_HISTORIA_NO_ROTEIRO = 12;

const SEM_CAR =
  /(n[aã]o tenho|nunca fiz|ainda n[aã]o (tenho|fiz)|n[aã]o fiz|estou sem|t[oô] sem)( o| meu)? (car(?!\p{L})|cadastro ambiental)/iu;
const PEDE_PESSOA = /(?<!\p{L})(ajuda|socorro|falar com algu[eé]m|medo)(?!\p{L})/iu;
const NAO_ENTENDI = /n[aã]o entendi|como assim/i;
const NAO_SABE = /(?<!\p{L})(n[aã]o sei|sei n[aã]o|n[aã]o lembro)(?!\p{L})/iu;
const NAO_TEM = /(?<!\p{L})(n[aã]o tenho|n[aã]o tem|nenhum|nada|sem)(?!\p{L})|^\s*n[aã]o[\s.!]*$/iu;
const TEM = /(?<!\p{L})(tenho|tem|est[aá] aqui|t[aá] aqui)(?!\p{L})/iu;
const PAPEL = /declara[cç][aã]o|escritura|contrato|recibo|t[ií]tulo|matr[ií]cula/i;
const JA_FIZERAM = /perdi|fizeram|escrit[oó]rio|sem o n[uú]mero|j[aá] fiz|fez (pra|para)/i;
const REPRESENTA =
  /(ajudando|em nome d[eo]|[eé] (para|pro|pra)) (o |a )?(meu|minha) (pai|m[aã]e|av[oô]|tio|tia|irm[aã]o?|vizinh[oa])/i;
const RECUSA_CPF = /n[aã]o (quero|vou|posso).*(cpf|informar|passar|dizer)|sem cpf/i;
const VARIAS = /(duas|tr[eê]s|v[aá]rias|mais de uma) (propriedades|terras|ch[aá]caras|s[ií]tios)/i;
const OUTRA_UF =
  /(?<!\p{L})(mato grosso do sul|goi[aá]s|rond[oô]nia|par[aá]|amazonas|tocantins|s[aã]o paulo|minas gerais|paran[aá]|bahia|acre)(?!\p{L})/iu;
const PERGUNTAS_LIVRES: readonly [RegExp, string][] = [
  [/(preciso|tem que).*mandar/i, T.NAO_PRECISA_MANDAR],
  [/(manda|envia|liga|fala)r?\b.*(por|pra) mim|voc[eê] (manda|envia|liga)/i, T.NAO_FACO_O_CONTATO],
  [/quanto (custa|[eé]|fica|demora)|qual.*(pre[cç]o|prazo)/i, T.SEM_CUSTO_NEM_PRAZO],
  [/mais (perto|pr[oó]xim)/i, T.SEM_UNIDADE_MAIS_PROXIMA],
  [/car (j[aá] )?(est[aá]|t[aá]) (sendo )?feito/i, T.CAR_AINDA_NAO],
];

export const dizQueNaoTemCar = (texto: string) => SEM_CAR.test(texto);

const palavras = (texto: string) => texto.trim().split(/\s+/).length;

function papel(texto: string): RespostaSobrePapel | undefined {
  if (NAO_SABE.test(texto)) return 'nao-sabe';
  if (NAO_TEM.test(texto) || simOuNao(texto) === 'nao') return 'nao-tem';
  return simOuNao(texto) === 'sim' || TEM.test(texto) || PAPEL.test(texto) ? 'tem' : undefined;
}

function relacao(texto: string): RelacaoComATerra | undefined {
  if (/assentament|assentad|coletiv|comunit[aá]ri/i.test(texto)) return 'assentamento';
  if (/arrend|alug/i.test(texto)) return 'arrendada';
  if (/(?<!\p{L})posse/iu.test(texto)) return 'posse';
  return /(?<!\p{L})([eé] minha|sou (o )?don[oa]|pr[oó]pria|[eé] nossa)/iu.test(texto)
    ? 'propria'
    : undefined;
}

/**
 * Conduz o roteiro de quem não tem CAR (#96). Só regras fixas e texto curado: nada vai a modelo.
 * Altera a ficha (quem chama grava). `undefined`: a mensagem segue o atendimento comum (nome, CPF,
 * SIM ou NÃO da identificação, pedido de uma pessoa, "minha ficha").
 */
export function conduzirSemCar(
  ficha: FichaFamilia,
  texto: string,
  origem: OrigemDoDado,
  agora: Date,
): RespostaDoRoteiro | undefined {
  const atual = ficha.atendimentoSemCar;
  if (!emAndamento(atual)) {
    if (atual?.etapa === 'concluido') {
      const livre = PERGUNTAS_LIVRES.find(([r]) => r.test(texto));
      return livre ? { texto: livre[1] } : undefined;
    }
    if (!dizQueNaoTemCar(texto)) return undefined;
    ficha.iniciarAtendimentoSemCar(true, agora);
    ficha.encerrarDevolutiva(agora);
    ficha.pedirServico('fazer-car', false, agora);
    // Uma história longa ainda é lida pelo atendimento comum.
    return palavras(texto) >= PALAVRAS_DE_HISTORIA_NO_ROTEIRO
      ? undefined
      : { texto: `${T.SEM_CAR_ENTENDIDO} ${T.textoDoProximoPasso(ficha)}` };
  }

  const mudar = (mudancas: Partial<AtendimentoSemCar>) =>
    ficha.atualizarAtendimentoSemCar(mudancas, agora);
  const seguir = (antes = '', separador = ' '): RespostaDoRoteiro => ({
    texto: [antes.trim(), T.textoDoProximoPasso(ficha)].filter(Boolean).join(separador),
  });

  if (atual.perguntouSePausa) {
    const resposta = simOuNao(texto);
    mudar({ perguntouSePausa: false, pausado: resposta === 'sim' });
    return resposta === 'sim' ? { texto: T.CHAMANDO_O_TECNICO, encaminhada: true } : seguir();
  }
  if (NAO_ENTENDI.test(texto)) return { texto: T.explicacaoSemCar(ficha, atual) };
  if (PEDE_PESSOA.test(texto) || /\bminha ficha\b/i.test(texto)) return undefined;
  const livre = PERGUNTAS_LIVRES.find(([r]) => r.test(texto));
  if (livre) return seguir(livre[1]);
  if (REPRESENTA.test(texto)) return { texto: T.REPRESENTACAO, encaminhada: true };
  if (escolhaDoMenu(texto)?.endsWith('-caf')) {
    mudar({ perguntouSePausa: true });
    return { texto: T.querPausar('CAF') };
  }

  if (ficha.precisaInformarNome) {
    const soUm = /^\s*(\p{Lu}\p{L}{2,})[\s.!]*$/u.exec(texto)?.[1];
    // Com um sobrenome qualquer, só um nome de verdade passa: "Sim" e "Oi" não.
    return soUm && nomeCompletoNoTexto(`${soUm} Silva`)
      ? { texto: T.pedidoDoNomeCompleto(soUm) }
      : undefined;
  }

  if (atual.etapa === 'municipio') {
    if (OUTRA_UF.test(texto)) {
      mudar({ etapa: 'encerrado', encerramento: 'outra-uf' });
      return { texto: T.OUTRA_UF, encaminhada: true };
    }
    const [municipio, ...outros] = municipiosDeMTNoTexto(texto);
    if (!municipio) return { texto: T.PEDIDO_DO_MUNICIPIO_DA_LOCALIDADE };
    if (outros.length) return { texto: T.municipioAmbiguo([municipio, ...outros]) };
    ficha.informarMunicipio(municipio, agora);
    mudar({ etapa: 'imovel' });
    return seguir(T.aPropriedadeFicaEm(municipio));
  }

  if (ficha.precisaConfirmarIdentificacao) return undefined;
  if (!ficha.identificada && !atual.cpfRecusado) {
    if (!RECUSA_CPF.test(texto)) return undefined;
    mudar({ cpfRecusado: true });
    return seguir(T.SEM_CPF);
  }

  switch (atual.etapa) {
    case 'imovel': {
      if (NAO_SABE.test(texto)) return { texto: T.COMO_IDENTIFICA_O_LOCAL };
      if (VARIAS.test(texto)) return { texto: T.UMA_PROPRIEDADE_POR_VEZ };
      const imovel = Cpf.mascararEmTexto(texto.trim().replace(/[.!]+$/, '')).slice(0, 120);
      mudar({ etapa: 'confirmar-imovel', imovel });
      return seguir();
    }
    case 'confirmar-imovel': {
      const resposta = simOuNao(texto);
      if (resposta === 'sim') mudar({ etapa: atual.semCarRelatado ? 'nunca-fez' : 'tem-car' });
      if (resposta === 'nao') mudar({ etapa: 'imovel' });
      return seguir();
    }
    case 'tem-car': {
      if (simOuNao(texto) === 'nao' || NAO_SABE.test(texto) || dizQueNaoTemCar(texto)) {
        mudar({ etapa: 'nunca-fez', semCarRelatado: true });
        return seguir();
      }
      if (simOuNao(texto) !== 'sim' && !TEM.test(texto)) return seguir();
      mudar({ etapa: 'encerrado', encerramento: 'cadastro-existente' });
      return { texto: T.RECUPERAR_CADASTRO, encaminhada: true };
    }
    case 'nunca-fez': {
      if (/nunca|n[aã]o fiz/i.test(texto)) {
        mudar({ etapa: 'relacao', semCarRelatado: true });
        return seguir(T.VOU_AJUDAR_A_ORGANIZAR, '\n\n');
      }
      if (!JA_FIZERAM.test(texto)) return seguir();
      mudar({ etapa: 'encerrado', encerramento: 'cadastro-existente' });
      return { texto: T.RECUPERAR_CADASTRO, encaminhada: true };
    }
    case 'relacao': {
      const como = relacao(texto);
      if (!como) {
        return NAO_SABE.test(texto) ? { texto: T.explicacaoSemCar(ficha, atual) } : seguir();
      }
      if (!ficha.dados.campo('tipoDePosse')) {
        ficha.registrarDado('tipoDePosse', como, origem, agora);
      }
      // Assentamento e uso coletivo não seguem o procedimento geral.
      if (como === 'assentamento') {
        mudar({ etapa: 'confirmar-plano', relacao: como });
        return seguir(T.PRECISA_DE_ORIENTACAO_ESPECIFICA, '\n\n');
      }
      // Quem já disse o papel que tem não é perguntado de novo.
      const nome = PAPEL.exec(texto)?.[0]?.toLowerCase();
      mudar(
        nome && !NAO_TEM.test(texto)
          ? { etapa: 'mapa', relacao: como, documentoDaTerra: 'tem', nomeDoDocumento: nome }
          : { etapa: 'documento-da-terra', relacao: como },
      );
      return seguir(T.ENTENDI);
    }
    case 'documento-da-terra': {
      const resposta = papel(texto);
      if (!resposta) return seguir();
      const nome = PAPEL.exec(texto)?.[0]?.toLowerCase();
      mudar({
        etapa: 'mapa',
        documentoDaTerra: resposta,
        ...(resposta === 'tem' && nome ? { nomeDoDocumento: nome } : {}),
      });
      return seguir(
        resposta === 'tem' ? T.anoteiOPapel(ficha.atendimentoSemCar!) : T.SEM_PAPEL_DA_TERRA,
      );
    }
    case 'mapa': {
      const resposta = papel(texto);
      if (!resposta) return seguir();
      mudar({ etapa: 'identificacao', mapa: resposta });
      return seguir(resposta === 'tem' ? '' : T.SEM_MAPA, '\n\n');
    }
    case 'identificacao': {
      const resposta = papel(texto);
      if (!resposta) return seguir();
      mudar({ etapa: 'confirmar-plano', identificacao: resposta });
      return seguir();
    }
    case 'confirmar-plano': {
      const resposta = simOuNao(texto);
      if (resposta === 'nao') {
        mudar({ etapa: 'relacao' });
        return seguir(T.PEDIDO_DE_CORRECAO_DA_IDENTIFICACAO);
      }
      if (resposta !== 'sim') return seguir();
      mudar({
        etapa: 'concluido',
        planoConfirmadoEm: agora,
        versaoDaOrientacao: T.VERSAO_DA_ORIENTACAO_SEM_CAR,
      });
      return {
        texto: `${T.SALVEI_O_PLANO}\n\n${T.resumoSemCar(ficha, ficha.atendimentoSemCar!)}`,
        // Os relatos precisam de conferência: a ficha entra na fila.
        encaminhada: true,
        salvaPlano: true,
      };
    }
    default:
      return undefined;
  }
}
