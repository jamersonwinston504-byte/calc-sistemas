import JSZip from 'jszip';
import {
  collection, doc, getDoc, getDocs, limit, query, serverTimestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { normalizeDocumentoFiscal } from '../calculadoras/utils';
import type { Cliente, ModeloObrigacao, ObrigacaoRecorrencia } from '../types';

type Linha = Record<string, string>;

export interface PreviaImportacaoObrigacoes {
  clientes: number;
  modelos: number;
  vinculos: number;
  substituicoesDas: number;
  vinculosJoseRodrigoIgnorados: number;
}

export interface ResultadoImportacaoObrigacoes extends PreviaImportacaoObrigacoes {
  importacaoId: string;
  modelosCriados: number;
  modelosAtualizados: number;
  vinculosCriadosOuAtualizados: number;
  vinculosRemovidos: number;
  clientesNaoEncontrados: string[];
  modelosNaoEncontrados: string[];
}

export interface ImpactoImportacaoObrigacoes {
  modelosCriar: string[];
  modelosAtualizar: string[];
  vinculosCriar: string[];
  vinculosAtualizar: string[];
  vinculosRemover: string[];
  clientesNaoEncontrados: string[];
  modelosNaoEncontrados: string[];
}

export interface ImportacaoReversivel {
  id: string;
  nomeArquivo: string;
  criadoEm?: Date;
  modelosCriados: number;
  modelosAtualizados: number;
  vinculosAlterados: number;
  vinculosRemovidos: number;
}

interface CadastroPlanilha {
  clientes: Linha[];
  modelos: Linha[];
  vinculos: Linha[];
}

const normalizar = (valor: unknown) => String(valor ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase();

const cabecalho = (valor: string) => normalizar(valor).replace(/[^a-z0-9]+/g, ' ').trim();

function campo(linha: Linha, nomes: string[]) {
  for (const nome of nomes) {
    const exato = linha[cabecalho(nome)];
    if (exato !== undefined && exato !== '') return exato.trim();
  }
  const chaves = Object.keys(linha);
  for (const nome of nomes) {
    const procurado = cabecalho(nome);
    const chave = chaves.find(item => item.includes(procurado));
    if (chave && linha[chave]) return linha[chave].trim();
  }
  return '';
}

function nomeObrigacaoOriginal(linha: Linha) {
  return campo(linha, ['obrigação', 'obrigacao', 'título', 'titulo', 'nome da obrigação']);
}

function nomeObrigacao(linha: Linha) {
  const nome = nomeObrigacaoOriginal(linha);
  return normalizar(nome) === 'das' ? 'PGDAS-D' : nome;
}

function nomeCliente(linha: Linha) {
  return campo(linha, ['cliente', 'razão social', 'razao social', 'nome empresarial']);
}

function normalizarDocumento(valor: string, tipo?: 'cpf' | 'cnpj') {
  const somenteDigitos = valor.replace(/\D/g, '');
  const tipoInferido = tipo || (somenteDigitos.length === 11 && !/[A-Za-z]/.test(valor) ? 'cpf' : 'cnpj');
  return normalizeDocumentoFiscal(valor, tipoInferido);
}

function documentoCliente(linha: Linha) {
  return normalizarDocumento(campo(linha, ['cpf/cnpj', 'cnpj/cpf', 'cnpj', 'cpf', 'documento']));
}

function recorrencia(valor: string): ObrigacaoRecorrencia {
  const texto = normalizar(valor);
  if (texto.includes('anual')) return 'anual';
  if (texto.includes('trimestral')) return 'trimestral';
  if (texto.includes('semestral')) return 'semestral';
  if (texto.includes('unica') || texto.includes('única')) return 'nenhuma';
  return 'mensal';
}

function booleano(valor: string) {
  return ['sim', 's', 'true', '1', 'x'].includes(normalizar(valor));
}

function numero(valor: string, padrao: number) {
  const encontrado = Number(String(valor).replace(',', '.').match(/-?\d+(?:\.\d+)?/)?.[0]);
  return Number.isFinite(encontrado) ? encontrado : padrao;
}

function departamento(valor: string) {
  const texto = normalizar(valor);
  if (texto.includes('pessoal') || texto === 'dp') return 'Pessoal';
  if (texto.includes('contab')) return 'Contábil';
  if (texto.includes('societ') || texto.includes('legal')) return 'Societário/Legal';
  return 'Fiscal';
}

function tipoObrigacao(valor: string): ModeloObrigacao['tipoObrigacao'] {
  const texto = normalizar(valor);
  if (texto.includes('pagamento') || texto.includes('guia')) return 'Pagamento';
  if (texto.includes('cadastr')) return 'Cadastral';
  if (texto.includes('declar')) return 'Declaração';
  if (texto.includes('entrega')) return 'Entrega';
  return 'Outros';
}

function regraVencimento(valor: string): NonNullable<ModeloObrigacao['configVencimento']>['regra'] {
  const texto = normalizar(valor);
  if (texto.includes('ultimo dia') && texto.includes('subsequente')) return 'ultimo_dia_mes_subsequente';
  if (texto.includes('ultimo dia')) return 'ultimo_dia_mes_atual';
  if (texto.includes('segundo') || texto.includes('2 mes')) return 'segundo_mes_subsequente';
  if (texto.includes('subsequente') || texto.includes('seguinte')) return 'mes_subsequente';
  return 'mes_atual';
}

function ajusteDiaNaoUtil(valor: string): NonNullable<ModeloObrigacao['configVencimento']>['ajusteFDS'] {
  const texto = normalizar(valor);
  if (texto.includes('posterg') || texto.includes('proximo') || texto.includes('posterior')) return 'postergar';
  if (texto.includes('mant')) return 'manter';
  return 'antecipar';
}

function checklist(valor: string) {
  return valor.split(/\r?\n|;|\|/).map(item => item.trim()).filter(Boolean).map((texto, index) => ({
    id: `importado-${index + 1}`,
    texto,
    concluido: false,
  }));
}

function competencia(valor: string) {
  const texto = valor.trim();
  let match = texto.match(/^(\d{4})[-/]?(\d{2})$/);
  if (match) return `${match[1]}-${match[2]}`;
  match = texto.match(/^(\d{1,2})[/-](\d{4})$/);
  if (match) return `${match[2]}-${match[1].padStart(2, '0')}`;
  return new Date().toISOString().slice(0, 7);
}

function colunaDaCelula(referencia: string) {
  const letras = referencia.replace(/\d/g, '');
  return [...letras].reduce((total, letra) => total * 26 + letra.charCodeAt(0) - 64, 0) - 1;
}

async function lerCadastro(file: File): Promise<CadastroPlanilha> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();
  const xml = async (path: string) => {
    const entrada = zip.file(path);
    if (!entrada) throw new Error(`Arquivo interno ausente: ${path}`);
    return parser.parseFromString(await entrada.async('string'), 'application/xml');
  };

  const compartilhadas: string[] = [];
  if (zip.file('xl/sharedStrings.xml')) {
    const shared = await xml('xl/sharedStrings.xml');
    shared.querySelectorAll('si').forEach(item => {
      compartilhadas.push([...item.querySelectorAll('t')].map(t => t.textContent ?? '').join(''));
    });
  }

  const workbook = await xml('xl/workbook.xml');
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const destinos = new Map<string, string>();
  rels.querySelectorAll('Relationship').forEach(rel => {
    destinos.set(rel.getAttribute('Id') ?? '', rel.getAttribute('Target') ?? '');
  });

  const porNome = new Map<string, Linha[]>();
  for (const sheet of [...workbook.querySelectorAll('sheet')]) {
    const nome = sheet.getAttribute('name') ?? '';
    const relId = sheet.getAttribute('r:id')
      ?? sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
      ?? '';
    const target = destinos.get(relId);
    if (!target) continue;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const planilha = await xml(path);
    const rows = [...planilha.querySelectorAll('sheetData row')].map(row => {
      const valores: string[] = [];
      row.querySelectorAll('c').forEach(cell => {
        const indice = colunaDaCelula(cell.getAttribute('r') ?? 'A1');
        const tipo = cell.getAttribute('t');
        const bruto = cell.querySelector('v')?.textContent ?? '';
        valores[indice] = tipo === 's'
          ? compartilhadas[Number(bruto)] ?? ''
          : tipo === 'inlineStr'
            ? [...cell.querySelectorAll('is t')].map(t => t.textContent ?? '').join('')
            : bruto;
      });
      return { numero: Number(row.getAttribute('r') || 0), valores };
    });
    const header = rows.find(row => row.numero === 5)?.valores ?? [];
    const dados = rows.filter(row => row.numero > 5).map(row => Object.fromEntries(
      header.map((nomeColuna, index) => [cabecalho(nomeColuna), String(row.valores[index] ?? '').trim()])
    )).filter(row => Object.values(row).some(Boolean));
    porNome.set(normalizar(nome), dados);
  }

  return {
    clientes: porNome.get('clientes') ?? [],
    modelos: porNome.get('obrigacoes') ?? [],
    vinculos: porNome.get('vinculos') ?? [],
  };
}

function ignorarVinculoJoseRodrigo(linha: Linha) {
  const cliente = normalizar(nomeCliente(linha));
  const obrigacao = normalizar(nomeObrigacao(linha));
  return cliente.includes('jose rodrigo') && ['defis', 'pgdas-d'].includes(obrigacao);
}

export async function analisarCadastroObrigacoes(file: File): Promise<PreviaImportacaoObrigacoes> {
  const cadastro = await lerCadastro(file);
  return {
    clientes: cadastro.clientes.length,
    modelos: cadastro.modelos.length,
    vinculos: cadastro.vinculos.length,
    substituicoesDas: cadastro.vinculos.filter(linha => normalizar(nomeObrigacaoOriginal(linha)) === 'das').length,
    vinculosJoseRodrigoIgnorados: cadastro.vinculos.filter(ignorarVinculoJoseRodrigo).length,
  };
}

async function carregarContextoAtual(officeId: string) {
  const [clientesSnap, modelosSnap, vinculosSnap] = await Promise.all([
    getDocs(query(collection(db, 'clientes'), where('userId', '==', officeId))),
    getDocs(query(collection(db, 'modelos_obrigacoes'), where('userId', '==', officeId))),
    getDocs(query(collection(db, 'vinculos_obrigacoes'), where('userId', '==', officeId))),
  ]);
  const clientes = clientesSnap.docs.map(item => ({ id: item.id, ...item.data() } as Cliente));
  const modelos = modelosSnap.docs.map(item => ({ id: item.id, ...item.data() } as ModeloObrigacao));
  return {
    clientes,
    modelos,
    modelosSnap,
    vinculosSnap,
    porDocumento: new Map(clientes.map(cliente => [
      normalizarDocumento(cliente.cpf || cliente.cnpj || '', cliente.cpf ? 'cpf' : 'cnpj'), cliente,
    ]).filter(([documento]) => Boolean(documento)) as [string, Cliente][]),
    porNomeCliente: new Map(clientes.map(cliente => [normalizar(cliente.nome_empresa), cliente])),
    porTitulo: new Map(modelos.map(modelo => [normalizar(modelo.titulo), modelo])),
    modelosPorIdDoc: new Map(modelosSnap.docs.map(item => [item.id, item])),
    vinculosPorId: new Map(vinculosSnap.docs.map(item => [item.id, item])),
  };
}

export async function compararCadastroObrigacoes(params: {
  file: File;
  officeId: string;
}): Promise<ImpactoImportacaoObrigacoes> {
  const cadastro = await lerCadastro(params.file);
  const contexto = await carregarContextoAtual(params.officeId);
  const modelosCriar: string[] = [];
  const modelosAtualizar: string[] = [];
  const modelosPlanejados = new Map(contexto.porTitulo);

  for (const linha of cadastro.modelos) {
    const titulo = nomeObrigacao(linha);
    if (!titulo) continue;
    const atual = contexto.porTitulo.get(normalizar(titulo));
    if (atual) {
      modelosAtualizar.push(titulo);
    } else {
      modelosCriar.push(titulo);
      modelosPlanejados.set(normalizar(titulo), {
        id: `novo:${normalizar(titulo)}`,
        userId: params.officeId,
        titulo,
        prioridade: 'media',
        checklist: [],
        recorrencia: recorrencia(campo(linha, ['recorrência', 'recorrencia', 'periodicidade'])),
      });
    }
  }

  const vinculosCriar: string[] = [];
  const vinculosAtualizar: string[] = [];
  const clientesNaoEncontrados = new Set<string>();
  const modelosNaoEncontrados = new Set<string>();
  for (const linha of cadastro.vinculos) {
    if (ignorarVinculoJoseRodrigo(linha)) continue;
    const cliente = contexto.porDocumento.get(documentoCliente(linha))
      ?? contexto.porNomeCliente.get(normalizar(nomeCliente(linha)));
    const modelo = modelosPlanejados.get(normalizar(nomeObrigacao(linha)));
    if (!cliente) { clientesNaoEncontrados.add(nomeCliente(linha) || documentoCliente(linha)); continue; }
    if (!modelo) { modelosNaoEncontrados.add(nomeObrigacao(linha)); continue; }
    const rotulo = `${cliente.nome_empresa} — ${modelo.titulo}`;
    if (modelo.id.startsWith('novo:') || !contexto.vinculosPorId.has(`${cliente.id}_${modelo.id}`)) {
      vinculosCriar.push(rotulo);
    } else {
      vinculosAtualizar.push(rotulo);
    }
  }

  const vinculosRemover: string[] = [];
  const jose = contexto.clientes.find(cliente => normalizar(cliente.nome_empresa).includes('jose rodrigo'));
  if (jose) {
    const titulosPorId = new Map(contexto.modelos.map(modelo => [modelo.id, modelo.titulo]));
    contexto.vinculosSnap.docs.forEach(item => {
      const vinculo = item.data();
      const titulo = titulosPorId.get(vinculo.modeloId) || '';
      if (vinculo.clienteId === jose.id && ['defis', 'pgdas-d'].includes(normalizar(titulo))) {
        vinculosRemover.push(`${jose.nome_empresa} — ${titulo}`);
      }
    });
  }

  return {
    modelosCriar,
    modelosAtualizar,
    vinculosCriar,
    vinculosAtualizar,
    vinculosRemover,
    clientesNaoEncontrados: [...clientesNaoEncontrados].filter(Boolean),
    modelosNaoEncontrados: [...modelosNaoEncontrados].filter(Boolean),
  };
}

async function executarEmLotes(operacoes: ((batch: ReturnType<typeof writeBatch>) => void)[]) {
  for (let inicio = 0; inicio < operacoes.length; inicio += 400) {
    const batch = writeBatch(db);
    operacoes.slice(inicio, inicio + 400).forEach(operacao => operacao(batch));
    await batch.commit();
  }
}

interface ItemBackup {
  colecao: 'modelos_obrigacoes' | 'vinculos_obrigacoes';
  documentoId: string;
  existia: boolean;
  dados?: Record<string, unknown>;
}

async function salvarItensBackup(importacaoId: string, itens: ItemBackup[]) {
  const unicos = new Map(itens.map(item => [`${item.colecao}__${item.documentoId}`, item]));
  const operacoes = [...unicos.entries()].map(([id, item]) => (batch: ReturnType<typeof writeBatch>) => {
    batch.set(doc(db, 'importacoes_obrigacoes', importacaoId, 'itens', id), item);
  });
  await executarEmLotes(operacoes);
}

export async function importarCadastroObrigacoes(params: {
  file: File;
  officeId: string;
  responsavelId: string;
}): Promise<ResultadoImportacaoObrigacoes> {
  const { file, officeId, responsavelId } = params;
  const cadastro = await lerCadastro(file);
  const previa = await analisarCadastroObrigacoes(file);
  const contexto = await carregarContextoAtual(officeId);
  const { clientes, porDocumento, porNomeCliente, vinculosSnap } = contexto;
  const modelosAtuais = contexto.modelos;
  const porTitulo = new Map(contexto.porTitulo);
  const importacaoRef = doc(collection(db, 'importacoes_obrigacoes'));
  const inicioBatch = writeBatch(db);
  inicioBatch.set(importacaoRef, {
    userId: officeId,
    nomeArquivo: file.name,
    status: 'preparando',
    criadoEm: serverTimestamp(),
    responsavelId,
  });
  await inicioBatch.commit();
  const operacoesModelos: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
  const backupModelos: ItemBackup[] = [];
  let modelosCriados = 0;
  let modelosAtualizados = 0;

  for (const linha of cadastro.modelos) {
    const titulo = nomeObrigacao(linha);
    if (!titulo) continue;
    const atual = porTitulo.get(normalizar(titulo));
    const referencia = atual ? doc(db, 'modelos_obrigacoes', atual.id) : doc(collection(db, 'modelos_obrigacoes'));
    const documentoAtual = atual ? contexto.modelosPorIdDoc.get(atual.id) : undefined;
    backupModelos.push({
      colecao: 'modelos_obrigacoes',
      documentoId: referencia.id,
      existia: Boolean(documentoAtual),
      ...(documentoAtual ? { dados: documentoAtual.data() } : {}),
    });
    const dia = numero(campo(linha, ['dia fixo', 'dia base', 'dia vencimento']), 20);
    const margem = numero(campo(linha, ['meta interna (dias úteis antes)', 'margem', 'folga', 'dias de antecedência']), 0);
    const mesesOffset = numero(campo(linha, ['meses da competência até o vencimento', 'meses offset']), 0);
    const mesVencimentoAnual = numero(campo(linha, ['mês de vencimento anual', 'mes de vencimento anual']), 0);
    const payload = {
      userId: officeId,
      titulo,
      apelido: campo(linha, ['apelido', 'sigla']) || titulo.slice(0, 18),
      descricao: campo(linha, ['descrição', 'descricao']),
      prioridade: 'media',
      recorrencia: recorrencia(campo(linha, ['recorrência', 'recorrencia', 'periodicidade'])),
      checklist: checklist(campo(linha, ['checklist / etapas', 'checklist', 'etapas'])),
      tipoObrigacao: tipoObrigacao(campo(linha, ['natureza', 'tipo'])),
      departamentoPrincipal: departamento(campo(linha, ['departamento', 'setor'])),
      exibirPortalCliente: booleano(campo(linha, ['exibir portal', 'portal do cliente'])),
      geraGuiaPagamento: booleano(campo(linha, ['gera guia', 'guia de pagamento'])),
      configVencimento: {
        diaBase: Math.min(31, Math.max(1, dia)),
        regra: regraVencimento(campo(linha, ['regra de vencimento', 'regra de competência'])),
        ajusteFDS: ajusteDiaNaoUtil(campo(linha, ['ajuste em dia não útil', 'ajuste dia nao util'])),
        marginDays: Math.max(0, margem),
        mesesOffset: Math.max(0, mesesOffset),
        ...(mesVencimentoAnual >= 1 && mesVencimentoAnual <= 12 ? { mesVencimentoAnual } : {}),
      },
      responsavelPadraoId: responsavelId,
      updatedAt: serverTimestamp(),
      ...(!atual ? { createdAt: serverTimestamp() } : {}),
    };
    operacoesModelos.push(batch => batch.set(referencia, payload, { merge: true }));
    porTitulo.set(normalizar(titulo), { ...(atual ?? {}), ...payload, id: referencia.id } as unknown as ModeloObrigacao);
    atual ? modelosAtualizados++ : modelosCriados++;
  }
  await salvarItensBackup(importacaoRef.id, backupModelos);
  await executarEmLotes(operacoesModelos);

  const clientesNaoEncontrados = new Set<string>();
  const modelosNaoEncontrados = new Set<string>();
  const operacoesVinculos: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];
  const backupVinculos: ItemBackup[] = [];
  let vinculosCriadosOuAtualizados = 0;
  for (const linha of cadastro.vinculos) {
    if (ignorarVinculoJoseRodrigo(linha)) continue;
    const cliente = porDocumento.get(documentoCliente(linha)) ?? porNomeCliente.get(normalizar(nomeCliente(linha)));
    const modelo = porTitulo.get(normalizar(nomeObrigacao(linha)));
    if (!cliente) { clientesNaoEncontrados.add(nomeCliente(linha) || documentoCliente(linha)); continue; }
    if (!modelo) { modelosNaoEncontrados.add(nomeObrigacao(linha)); continue; }
    const id = `${cliente.id}_${modelo.id}`;
    const referencia = doc(db, 'vinculos_obrigacoes', id);
    const vinculoAtual = contexto.vinculosPorId.get(id);
    backupVinculos.push({
      colecao: 'vinculos_obrigacoes',
      documentoId: id,
      existia: Boolean(vinculoAtual),
      ...(vinculoAtual ? { dados: vinculoAtual.data() } : {}),
    });
    const payload = {
      userId: officeId,
      clienteId: cliente.id,
      modeloId: modelo.id,
      status: normalizar(campo(linha, ['situação', 'situacao', 'status'])) === 'inativo' ? 'inativo' : 'ativo',
      dataVinculo: serverTimestamp(),
      responsavelEspecificoId: responsavelId,
      autoGenerate: true,
      recorrencia: modelo.recorrencia ?? 'mensal',
      startMonth: competencia(campo(linha, ['competência inicial', 'competencia inicial', 'início', 'inicio'])),
      observacaoImportacao: campo(linha, ['exceção/observação', 'excecao/observacao', 'observação', 'observacao']),
      updatedAt: serverTimestamp(),
    };
    operacoesVinculos.push(batch => batch.set(referencia, payload, { merge: true }));
    vinculosCriadosOuAtualizados++;
  }

  let vinculosRemovidos = 0;
  const jose = clientes.find(cliente => normalizar(cliente.nome_empresa).includes('jose rodrigo'));
  if (jose) {
    const idsModelosRemovidos = new Set(modelosAtuais
      .filter(modelo => ['defis', 'pgdas-d'].includes(normalizar(modelo.titulo)))
      .map(modelo => modelo.id));
    vinculosSnap.docs.forEach(item => {
      const vinculo = item.data();
      if (vinculo.clienteId === jose.id && idsModelosRemovidos.has(vinculo.modeloId)) {
        backupVinculos.push({
          colecao: 'vinculos_obrigacoes',
          documentoId: item.id,
          existia: true,
          dados: item.data(),
        });
        operacoesVinculos.push(batch => batch.delete(item.ref));
        vinculosRemovidos++;
      }
    });
  }
  await salvarItensBackup(importacaoRef.id, backupVinculos);
  await executarEmLotes(operacoesVinculos);

  const conclusaoBatch = writeBatch(db);
  conclusaoBatch.set(importacaoRef, {
    status: 'concluida',
    concluidoEm: serverTimestamp(),
    modelosCriados,
    modelosAtualizados,
    vinculosAlterados: vinculosCriadosOuAtualizados,
    vinculosRemovidos,
  }, { merge: true });
  await conclusaoBatch.commit();

  return {
    ...previa,
    importacaoId: importacaoRef.id,
    modelosCriados,
    modelosAtualizados,
    vinculosCriadosOuAtualizados,
    vinculosRemovidos,
    clientesNaoEncontrados: [...clientesNaoEncontrados].filter(Boolean),
    modelosNaoEncontrados: [...modelosNaoEncontrados].filter(Boolean),
  };
}

export async function buscarUltimaImportacaoReversivel(officeId: string): Promise<ImportacaoReversivel | null> {
  const snap = await getDocs(query(
    collection(db, 'importacoes_obrigacoes'),
    where('userId', '==', officeId),
    limit(30),
  ));
  const candidatas = snap.docs
    .map(item => ({ id: item.id, ...item.data() }))
    .filter((item: any) => item.status === 'concluida')
    .sort((a: any, b: any) => (b.concluidoEm?.toMillis?.() || 0) - (a.concluidoEm?.toMillis?.() || 0));
  const ultima: any = candidatas[0];
  if (!ultima) return null;
  return {
    id: ultima.id,
    nomeArquivo: ultima.nomeArquivo || 'Planilha de obrigações',
    criadoEm: ultima.concluidoEm?.toDate?.() || ultima.criadoEm?.toDate?.(),
    modelosCriados: ultima.modelosCriados || 0,
    modelosAtualizados: ultima.modelosAtualizados || 0,
    vinculosAlterados: ultima.vinculosAlterados || 0,
    vinculosRemovidos: ultima.vinculosRemovidos || 0,
  };
}

export async function desfazerImportacaoObrigacoes(importacaoId: string, officeId: string) {
  const importacaoRef = doc(db, 'importacoes_obrigacoes', importacaoId);
  const importacaoSnap = await getDoc(importacaoRef);
  if (!importacaoSnap.exists()) throw new Error('Backup da importação não encontrado.');
  const importacao = importacaoSnap.data();
  if (importacao.userId !== officeId) throw new Error('Esta importação pertence a outro escritório.');
  if (importacao.status !== 'concluida') throw new Error('Esta importação não pode mais ser desfeita.');

  const itensSnap = await getDocs(collection(db, 'importacoes_obrigacoes', importacaoId, 'itens'));
  if (itensSnap.empty) throw new Error('O backup desta importação está vazio.');
  const operacoes = itensSnap.docs.map(item => (batch: ReturnType<typeof writeBatch>) => {
    const backup = item.data() as ItemBackup;
    const referencia = doc(db, backup.colecao, backup.documentoId);
    if (backup.existia && backup.dados) batch.set(referencia, backup.dados);
    else batch.delete(referencia);
  });
  await executarEmLotes(operacoes);

  const conclusao = writeBatch(db);
  conclusao.set(importacaoRef, {
    status: 'desfeita',
    desfeitaEm: serverTimestamp(),
  }, { merge: true });
  await conclusao.commit();
}
