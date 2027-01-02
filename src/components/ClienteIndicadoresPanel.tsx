import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowLeftRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileText,
  ListChecks,
  Loader2,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { db } from '../services/firebase';
import type {
  Cliente,
  IndicadorEmpresaMensal,
  LancamentoDreItem,
  NaturezaDreLancamento,
  SerieMensalIndicador,
  TributoReceitaItem,
} from '../types';
import {
  processarArquivosParaIndicadores,
  salvarIndicadorManual,
  salvarLancamentosDre,
} from '../services/indicadoresEmpresaService';

interface ClienteIndicadoresPanelProps {
  cliente: Cliente;
  officeUserId: string;
}

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_LONGOS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const CORES_GRAFICO = [
  'var(--m3-primary)',
  '#137333',
  '#B06000',
  '#7B1FA2',
  '#007B83',
  '#C5221F',
];

const CATEGORIAS_SUGERIDAS: Record<NaturezaDreLancamento, string[]> = {
  custo: [
    'Mercadorias e insumos',
    'Serviços terceirizados (CSP)',
    'Frete sobre compras',
    'Embalagens e materiais diretos',
    'Outros custos diretos',
  ],
  despesa: [
    'Aluguel e ocupação',
    'Energia e telecomunicações',
    'Software e tecnologia',
    'Honorários e consultoria',
    'Marketing e publicidade',
    'Material de uso e consumo',
    'Manutenção e serviços gerais',
    'Despesas financeiras e taxas',
    'Despesas com veículos',
    'Serviços administrativos',
  ],
  receita_extra: [
    'Rendimentos financeiros',
    'Outras receitas operacionais',
    'Recuperação de despesas',
  ],
  deducao: [
    'Devoluções de vendas',
    'Descontos e abatimentos',
    'Taxas de cartão / intermediação',
  ],
};

const LABEL_NATUREZA: Record<NaturezaDreLancamento, string> = {
  custo: 'Custo direto',
  despesa: 'Despesa operacional',
  receita_extra: 'Outra receita',
  deducao: 'Dedução / Devolução',
};

const LABEL_ORIGEM: Record<LancamentoDreItem['origem'], string> = {
  nfe_entrada: 'NF-e entrada',
  nfse_entrada: 'NFS-e tomada',
  planilha: 'Planilha',
  pdf: 'Relatório PDF',
  manual: 'Manual',
};

function fmtBRL(v: number | undefined | null): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return 'R$ 0,00';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtPct(v: number | undefined | null, casas = 2): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '0,00%';
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}

function fmtCompCurta(comp: string): string {
  const m = comp.match(/^(\d{4})-(\d{2})$/);
  if (!m) return comp;
  const mesIdx = Number(m[2]) - 1;
  return `${MESES_CURTOS[mesIdx] || m[2]}/${m[1].slice(2)}`;
}

function fmtCompLonga(comp: string): string {
  const m = comp.match(/^(\d{4})-(\d{2})$/);
  if (!m) return comp;
  const mesIdx = Number(m[2]) - 1;
  return `${MESES_LONGOS[mesIdx] || m[2]} de ${m[1]}`;
}

function fmtCompAnterior(comp: string): string {
  const m = comp.match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  let ano = Number(m[1]);
  let mes = Number(m[2]) - 1;
  if (mes < 1) {
    mes = 12;
    ano -= 1;
  }
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

function numParaTextoInput(v: number | undefined): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '';
  return String(v).replace('.', ',');
}

function textoInputParaNum(raw: string): number | undefined {
  const limpo = raw.trim().replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!limpo) return undefined;
  const norm = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const n = Number(norm);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}

function textoInputParaInt(raw: string): number | undefined {
  const limpo = raw.replace(/\D/g, '');
  if (!limpo) return undefined;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : undefined;
}

function agruparPorCategoria(itens: LancamentoDreItem[]): Array<{ categoria: string; valor: number; qtd: number }> {
  const mapa = new Map<string, { valor: number; qtd: number }>();
  for (const it of itens) {
    const atual = mapa.get(it.categoria) || { valor: 0, qtd: 0 };
    atual.valor = Math.round((atual.valor + (it.valor || 0)) * 100) / 100;
    atual.qtd += 1;
    mapa.set(it.categoria, atual);
  }
  return Array.from(mapa.entries())
    .map(([categoria, d]) => ({ categoria, ...d }))
    .sort((a, b) => b.valor - a.valor);
}

interface FormManualState {
  competencia: string;
  faturamentoBruto: string;
  impostosReceitaTotal: string;
  folhaBruta: string;
  folhaLiquida: string;
  proLabore: string;
  inssFolha: string;
  fgtsFolha: string;
  irrfFolha: string;
  qtdEmpregados: string;
  qtdSocios: string;
  nfseQuantidade: string;
  nfseValor: string;
  nfeQuantidade: string;
  nfeValor: string;
  nfeEntradaQuantidade: string;
  nfeEntradaValor: string;
  nfseEntradaQuantidade: string;
  nfseEntradaValor: string;
  fatorR: string;
  rbt12: string;
  rba: string;
}

function criarFormDeRegistro(reg: IndicadorEmpresaMensal | undefined, compPadrao: string): FormManualState {
  return {
    competencia: reg?.competencia || compPadrao,
    faturamentoBruto: numParaTextoInput(reg?.faturamentoBruto),
    impostosReceitaTotal: numParaTextoInput(reg?.impostosReceitaTotal),
    folhaBruta: numParaTextoInput(reg?.folhaBruta),
    folhaLiquida: numParaTextoInput(reg?.folhaLiquida),
    proLabore: numParaTextoInput(reg?.proLabore),
    inssFolha: numParaTextoInput(reg?.inssFolha),
    fgtsFolha: numParaTextoInput(reg?.fgtsFolha),
    irrfFolha: numParaTextoInput(reg?.irrfFolha),
    qtdEmpregados: reg?.qtdEmpregados !== undefined ? String(reg.qtdEmpregados) : '',
    qtdSocios: reg?.qtdSocios !== undefined ? String(reg.qtdSocios) : '',
    nfseQuantidade: reg?.nfseQuantidade !== undefined ? String(reg.nfseQuantidade) : '',
    nfseValor: numParaTextoInput(reg?.nfseValor),
    nfeQuantidade: reg?.nfeQuantidade !== undefined ? String(reg.nfeQuantidade) : '',
    nfeValor: numParaTextoInput(reg?.nfeValor),
    nfeEntradaQuantidade: reg?.nfeEntradaQuantidade !== undefined ? String(reg.nfeEntradaQuantidade) : '',
    nfeEntradaValor: numParaTextoInput(reg?.nfeEntradaValor),
    nfseEntradaQuantidade: reg?.nfseEntradaQuantidade !== undefined ? String(reg.nfseEntradaQuantidade) : '',
    nfseEntradaValor: numParaTextoInput(reg?.nfseEntradaValor),
    fatorR: numParaTextoInput(reg?.fatorR),
    rbt12: numParaTextoInput(reg?.rbt12),
    rba: numParaTextoInput(reg?.rba),
  };
}

export default function ClienteIndicadoresPanel({ cliente, officeUserId }: ClienteIndicadoresPanelProps) {
  const [registros, setRegistros] = useState<IndicadorEmpresaMensal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroPermissao, setErroPermissao] = useState(false);
  const [periodoAtivo, setPeriodoAtivo] = useState<string>('');
  const [subAba, setSubAba] = useState<'visao' | 'conciliacao'>('visao');
  const [mesFocado, setMesFocado] = useState<string>('');
  const [dreExpandido, setDreExpandido] = useState<Record<string, boolean>>({});
  const [importando, setImportando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [editandoManual, setEditandoManual] = useState(false);
  const [salvandoManual, setSalvandoManual] = useState(false);
  const [formManual, setFormManual] = useState<FormManualState>(() =>
    criarFormDeRegistro(undefined, new Date().toISOString().slice(0, 7)),
  );

  // Estado da Conciliação & Mini DRE
  const [filtroNatureza, setFiltroNatureza] = useState<'todos' | NaturezaDreLancamento>('todos');
  const [salvandoDre, setSalvandoDre] = useState(false);
  const [editandoItemId, setEditandoItemId] = useState<string | null>(null);
  const [itemEditForm, setItemEditForm] = useState<{
    descricao: string;
    categoria: string;
    natureza: NaturezaDreLancamento;
    valor: string;
  }>({ descricao: '', categoria: '', natureza: 'despesa', valor: '' });

  const [novoItemForm, setNovoItemForm] = useState<{
    competencia: string;
    natureza: NaturezaDreLancamento;
    categoria: string;
    descricao: string;
    valor: string;
  }>({
    competencia: new Date().toISOString().slice(0, 7),
    natureza: 'despesa',
    categoria: 'Aluguel e ocupação',
    descricao: '',
    valor: '',
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!cliente.id || !officeUserId) {
      setRegistros([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    setErroPermissao(false);

    const q = query(
      collection(db, 'indicadores_empresa'),
      where('userId', '==', officeUserId),
      where('clienteId', '==', cliente.id),
    );

    const unsub = onSnapshot(
      q,
      snap => {
        const list = snap.docs
          .map(d => ({ id: d.id, ...d.data() } as IndicadorEmpresaMensal))
          .filter(item => Boolean(item.competencia))
          .sort((a, b) => b.competencia.localeCompare(a.competencia));
        setRegistros(list);
        setCarregando(false);
      },
      err => {
        console.error('Erro ao carregar indicadores do cliente:', err);
        setErroPermissao(err?.code === 'permission-denied');
        setRegistros([]);
        setCarregando(false);
      },
    );

    return () => unsub();
  }, [cliente.id, officeUserId]);

  useEffect(() => {
    if (registros.length === 0) return;
    setPeriodoAtivo(prev => {
      if (prev === '12m') return prev;
      if (prev && registros.some(r => r.competencia === prev)) return prev;
      return registros[0].competencia;
    });
  }, [registros]);

  // Mantém a competência do formulário de novo lançamento sincronizada com o mês selecionado
  useEffect(() => {
    const comp = periodoAtivo && periodoAtivo !== '12m'
      ? periodoAtivo
      : registros[0]?.competencia || new Date().toISOString().slice(0, 7);
    setNovoItemForm(prev => (prev.competencia === comp ? prev : { ...prev, competencia: comp }));
  }, [periodoAtivo, registros]);

  const serieMensal = useMemo<SerieMensalIndicador[]>(() => {
    const mapa = new Map<string, SerieMensalIndicador>();
    const asc = [...registros].sort((a, b) => a.competencia.localeCompare(b.competencia));
    for (const reg of asc) {
      for (const p of reg.historicoMensal || []) {
        const atual = mapa.get(p.competencia);
        mapa.set(p.competencia, {
          competencia: p.competencia,
          faturamento: p.faturamento ?? atual?.faturamento ?? 0,
          ...(p.folha !== undefined ? { folha: p.folha } : atual?.folha !== undefined ? { folha: atual.folha } : {}),
        });
      }
    }
    for (const reg of asc) {
      const atual = mapa.get(reg.competencia);
      if (reg.faturamentoBruto !== undefined || reg.folhaBruta !== undefined) {
        mapa.set(reg.competencia, {
          competencia: reg.competencia,
          faturamento: reg.faturamentoBruto ?? atual?.faturamento ?? 0,
          ...(reg.folhaBruta !== undefined
            ? { folha: reg.folhaBruta }
            : atual?.folha !== undefined
              ? { folha: atual.folha }
              : {}),
        });
      }
    }
    return Array.from(mapa.values())
      .sort((a, b) => a.competencia.localeCompare(b.competencia))
      .slice(-12);
  }, [registros]);

  useEffect(() => {
    if (serieMensal.length === 0) return;
    if (periodoAtivo && periodoAtivo !== '12m' && serieMensal.some(s => s.competencia === periodoAtivo)) {
      setMesFocado(periodoAtivo);
    } else if (!mesFocado || !serieMensal.some(s => s.competencia === mesFocado)) {
      setMesFocado(serieMensal[serieMensal.length - 1].competencia);
    }
  }, [serieMensal, periodoAtivo, mesFocado]);

  const competenciaEditavel = (periodoAtivo && periodoAtivo !== '12m' ? periodoAtivo : registros[0]?.competencia)
    || new Date().toISOString().slice(0, 7);
  const registroEditavel = registros.find(r => r.competencia === competenciaEditavel);
  const lancamentosEditaveis = registroEditavel?.lancamentosDre || [];

  const abrirEdicaoManual = () => {
    setFormManual(criarFormDeRegistro(registroEditavel, competenciaEditavel));
    setEditandoManual(true);
  };

  const handleImportarArquivos = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setImportando(true);
    try {
      const compFallback = periodoAtivo && periodoAtivo !== '12m'
        ? periodoAtivo
        : new Date().toISOString().slice(0, 7);
      const res = await processarArquivosParaIndicadores({
        userId: officeUserId,
        clienteId: cliente.id,
        files,
        competenciaFallback: compFallback,
        regimeTributario: cliente.regime_tributario || undefined,
        cnpjEmpresa: cliente.cnpj || cliente.cpf || undefined,
        lancarErro: true,
      });

      if (res.competenciasAtualizadas.length === 0) {
        toast.error('Nenhum dado reconhecido. Envie PGDAS-D, DAS, Resumo da Folha ou XML/ZIP/Excel/PDF de NF-e e NFS-e (entrada ou saída).');
      } else {
        const compLabel = res.competenciasAtualizadas.map(fmtCompCurta).join(', ');
        toast.success(`Indicadores e conciliação atualizados (${compLabel}) via ${res.fontes.join(', ')}.`);
        setPeriodoAtivo(res.competenciasAtualizadas[res.competenciasAtualizadas.length - 1]);
      }
    } catch (err: any) {
      console.error('Erro ao importar arquivos de indicadores:', err);
      if (err?.code === 'permission-denied') {
        toast.error('Permissão pendente no Firestore. Publique firestore.rules para gravar indicadores.');
      } else {
        toast.error('Não foi possível processar os arquivos selecionados.');
      }
    } finally {
      setImportando(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSalvarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(formManual.competencia)) {
      toast.error('Selecione uma competência válida (AAAA-MM).');
      return;
    }
    setSalvandoManual(true);
    try {
      const fat = textoInputParaNum(formManual.faturamentoBruto);
      const folhaB = textoInputParaNum(formManual.folhaBruta);
      const proLab = textoInputParaNum(formManual.proLabore);
      const salariosCalc = folhaB !== undefined && proLab !== undefined
        ? Math.max(0, Math.round((folhaB - proLab) * 100) / 100)
        : undefined;

      await salvarIndicadorManual({
        userId: officeUserId,
        clienteId: cliente.id,
        competencia: formManual.competencia,
        dados: {
          regimeTributario: cliente.regime_tributario || undefined,
          faturamentoBruto: fat,
          impostosReceitaTotal: textoInputParaNum(formManual.impostosReceitaTotal),
          folhaBruta: folhaB,
          folhaLiquida: textoInputParaNum(formManual.folhaLiquida),
          proLabore: proLab,
          salarios: salariosCalc,
          inssFolha: textoInputParaNum(formManual.inssFolha),
          fgtsFolha: textoInputParaNum(formManual.fgtsFolha),
          irrfFolha: textoInputParaNum(formManual.irrfFolha),
          qtdEmpregados: textoInputParaInt(formManual.qtdEmpregados),
          qtdSocios: textoInputParaInt(formManual.qtdSocios),
          nfseQuantidade: textoInputParaInt(formManual.nfseQuantidade),
          nfseValor: textoInputParaNum(formManual.nfseValor),
          nfeQuantidade: textoInputParaInt(formManual.nfeQuantidade),
          nfeValor: textoInputParaNum(formManual.nfeValor),
          nfeEntradaQuantidade: textoInputParaInt(formManual.nfeEntradaQuantidade),
          nfeEntradaValor: textoInputParaNum(formManual.nfeEntradaValor),
          nfseEntradaQuantidade: textoInputParaInt(formManual.nfseEntradaQuantidade),
          nfseEntradaValor: textoInputParaNum(formManual.nfseEntradaValor),
          fatorR: textoInputParaNum(formManual.fatorR),
          rbt12: textoInputParaNum(formManual.rbt12),
          rba: textoInputParaNum(formManual.rba),
        },
      });
      toast.success(`Indicadores de ${fmtCompCurta(formManual.competencia)} salvos!`);
      setPeriodoAtivo(formManual.competencia);
      setEditandoManual(false);
    } catch (err: any) {
      console.error('Erro ao salvar indicadores manuais:', err);
      toast.error(err?.code === 'permission-denied'
        ? 'Permissão pendente no Firestore. Publique firestore.rules.'
        : 'Não foi possível salvar os indicadores.');
    } finally {
      setSalvandoManual(false);
    }
  };

  // ── Ações da Conciliação & Mini DRE ──
  const persistirLancamentos = async (comp: string, novaLista: LancamentoDreItem[], msgSucesso?: string) => {
    setSalvandoDre(true);
    try {
      await salvarLancamentosDre({
        userId: officeUserId,
        clienteId: cliente.id,
        competencia: comp,
        lancamentos: novaLista,
        regimeTributario: cliente.regime_tributario || undefined,
      });
      if (msgSucesso) toast.success(msgSucesso);
    } catch (err: any) {
      console.error('Erro ao salvar conciliação Mini DRE:', err);
      toast.error('Não foi possível salvar o ajuste na Mini DRE.');
    } finally {
      setSalvandoDre(false);
    }
  };

  const handleAdicionarLancamentoManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = textoInputParaNum(novoItemForm.valor);
    if (!novoItemForm.descricao.trim() || !valor || valor <= 0) {
      toast.error('Informe a descrição e um valor maior que zero.');
      return;
    }
    const compAlvo = novoItemForm.competencia || competenciaEditavel;
    const regAlvo = registros.find(r => r.competencia === compAlvo);
    const atuais = regAlvo?.lancamentosDre || [];

    const novo: LancamentoDreItem = {
      id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      descricao: novoItemForm.descricao.trim(),
      categoria: novoItemForm.categoria.trim() || CATEGORIAS_SUGERIDAS[novoItemForm.natureza][0],
      natureza: novoItemForm.natureza,
      valor,
      origem: 'manual',
      editadoManualmente: true,
    };

    await persistirLancamentos(compAlvo, [...atuais, novo], 'Lançamento adicionado à Mini DRE!');
    setPeriodoAtivo(compAlvo);
    setNovoItemForm(prev => ({ ...prev, descricao: '', valor: '' }));
  };

  const handleAlternarCustoDespesa = async (item: LancamentoDreItem) => {
    const novaNatureza: NaturezaDreLancamento = item.natureza === 'custo' ? 'despesa' : 'custo';
    const novaCategoria = novaNatureza === 'custo'
      ? (item.origem === 'nfse_entrada' ? 'Serviços terceirizados (CSP)' : 'Mercadorias e insumos')
      : (item.origem === 'nfse_entrada' ? 'Serviços administrativos' : 'Material de uso e consumo');

    const atualizados = lancamentosEditaveis.map(it =>
      it.id === item.id
        ? { ...it, natureza: novaNatureza, categoria: novaCategoria, editadoManualmente: true }
        : it,
    );
    await persistirLancamentos(
      competenciaEditavel,
      atualizados,
      `Reclassificado para ${LABEL_NATUREZA[novaNatureza]}.`,
    );
  };

  const handleExcluirLancamento = async (id: string) => {
    const atualizados = lancamentosEditaveis.filter(it => it.id !== id);
    await persistirLancamentos(competenciaEditavel, atualizados, 'Lançamento removido da Mini DRE.');
  };

  const iniciarEdicaoItem = (item: LancamentoDreItem) => {
    setEditandoItemId(item.id);
    setItemEditForm({
      descricao: item.descricao,
      categoria: item.categoria,
      natureza: item.natureza,
      valor: numParaTextoInput(item.valor),
    });
  };

  const salvarEdicaoItem = async (id: string) => {
    const valor = textoInputParaNum(itemEditForm.valor);
    if (!itemEditForm.descricao.trim() || !valor || valor <= 0) {
      toast.error('Informe descrição e valor válido.');
      return;
    }
    const atualizados = lancamentosEditaveis.map(it =>
      it.id === id
        ? {
            ...it,
            descricao: itemEditForm.descricao.trim(),
            categoria: itemEditForm.categoria.trim() || it.categoria,
            natureza: itemEditForm.natureza,
            valor,
            editadoManualmente: true,
          }
        : it,
    );
    await persistirLancamentos(competenciaEditavel, atualizados, 'Lançamento atualizado!');
    setEditandoItemId(null);
  };

  const dadosPeriodo = useMemo(() => {
    if (registros.length === 0) return null;
    const maisRecente = registros[0];

    if (periodoAtivo === '12m') {
      const ultimos12 = registros.slice(0, 12);
      const fatDocs = ultimos12.reduce((acc, r) => acc + (r.faturamentoBruto || 0), 0);
      const fatSerie = serieMensal.reduce((acc, s) => acc + (s.faturamento || 0), 0);
      const faturamento = maisRecente.rbt12 || (ultimos12.length >= 2 ? fatDocs : fatSerie || fatDocs);

      const mapaTributos = new Map<string, number>();
      let impRecTotal = 0;
      for (const r of ultimos12) {
        impRecTotal += r.impostosReceitaTotal || 0;
        for (const t of r.impostosReceitaItens || []) {
          mapaTributos.set(t.nome, Math.round(((mapaTributos.get(t.nome) || 0) + t.valor) * 100) / 100);
        }
      }
      const itens: TributoReceitaItem[] = Array.from(mapaTributos.entries())
        .map(([nome, valor]) => ({ nome, valor }))
        .sort((a, b) => b.valor - a.valor);

      const folhaBruta = ultimos12.reduce((acc, r) => acc + (r.folhaBruta || 0), 0);
      const folhaLiquida = ultimos12.reduce((acc, r) => acc + (r.folhaLiquida || 0), 0);
      const proLabore = ultimos12.reduce((acc, r) => acc + (r.proLabore || 0), 0);
      const salarios = ultimos12.reduce((acc, r) => acc + (r.salarios || 0), 0);
      const inssFolha = ultimos12.reduce((acc, r) => acc + (r.inssFolha || 0), 0);
      const fgtsFolha = ultimos12.reduce((acc, r) => acc + (r.fgtsFolha || 0), 0);
      const irrfFolha = ultimos12.reduce((acc, r) => acc + (r.irrfFolha || 0), 0);
      const nfseQuantidade = ultimos12.reduce((acc, r) => acc + (r.nfseQuantidade || 0), 0);
      const nfseValor = ultimos12.reduce((acc, r) => acc + (r.nfseValor || 0), 0);
      const nfeQuantidade = ultimos12.reduce((acc, r) => acc + (r.nfeQuantidade || 0), 0);
      const nfeValor = ultimos12.reduce((acc, r) => acc + (r.nfeValor || 0), 0);
      const nfeEntradaQuantidade = ultimos12.reduce((acc, r) => acc + (r.nfeEntradaQuantidade || 0), 0);
      const nfeEntradaValor = ultimos12.reduce((acc, r) => acc + (r.nfeEntradaValor || 0), 0);
      const nfseEntradaQuantidade = ultimos12.reduce((acc, r) => acc + (r.nfseEntradaQuantidade || 0), 0);
      const nfseEntradaValor = ultimos12.reduce((acc, r) => acc + (r.nfseEntradaValor || 0), 0);
      const custosDiretosTotal = ultimos12.reduce((acc, r) => acc + (r.custosDiretosTotal || 0), 0);
      const despesasOperacionaisTotal = ultimos12.reduce((acc, r) => acc + (r.despesasOperacionaisTotal || 0), 0);
      const outrasReceitas = ultimos12.reduce((acc, r) => acc + (r.outrasReceitasTotal || 0), 0);
      const outrasDeducoes = ultimos12.reduce((acc, r) => acc + (r.outrasDeducoesTotal || 0), 0);
      const lancamentosDre = ultimos12.flatMap(r => r.lancamentosDre || []);

      let deltaLabel: string | null = null;
      let deltaPositivo = true;
      if (maisRecente.rba && maisRecente.rbaa && maisRecente.rbaa > 0) {
        const diff = ((maisRecente.rba - maisRecente.rbaa) / maisRecente.rbaa) * 100;
        deltaPositivo = diff >= 0;
        deltaLabel = `${diff >= 0 ? '+' : ''}${diff.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% vs ano ant.`;
      }

      return {
        label: 'Acumulado 12 meses',
        faturamento,
        outrasReceitas: Math.round(outrasReceitas * 100) / 100,
        outrasDeducoes: Math.round(outrasDeducoes * 100) / 100,
        deltaLabel,
        deltaPositivo,
        rba: maisRecente.rba,
        rbaa: maisRecente.rbaa,
        rbt12: maisRecente.rbt12 ?? faturamento,
        limiteSimples: maisRecente.limiteSimples || 4800000,
        sublimiteSimples: maisRecente.sublimiteSimples || 3600000,
        fatorR: maisRecente.fatorR,
        anexoSimples: maisRecente.anexoSimples,
        folha12m: maisRecente.folha12m ?? (folhaBruta || undefined),
        regimeTributario: maisRecente.regimeTributario || cliente.regime_tributario || undefined,
        impostosReceitaTotal: Math.round(impRecTotal * 100) / 100,
        impostosReceitaItens: itens,
        folhaBruta: Math.round(folhaBruta * 100) / 100,
        folhaLiquida: Math.round(folhaLiquida * 100) / 100,
        proLabore: Math.round(proLabore * 100) / 100,
        salarios: Math.round(salarios * 100) / 100,
        inssFolha: Math.round(inssFolha * 100) / 100,
        fgtsFolha: Math.round(fgtsFolha * 100) / 100,
        irrfFolha: Math.round(irrfFolha * 100) / 100,
        qtdEmpregados: maisRecente.qtdEmpregados,
        qtdSocios: maisRecente.qtdSocios,
        nfseQuantidade,
        nfseValor: Math.round(nfseValor * 100) / 100,
        nfeQuantidade,
        nfeValor: Math.round(nfeValor * 100) / 100,
        nfeEntradaQuantidade,
        nfeEntradaValor: Math.round(nfeEntradaValor * 100) / 100,
        nfseEntradaQuantidade,
        nfseEntradaValor: Math.round(nfseEntradaValor * 100) / 100,
        custosDiretosTotal: Math.round(custosDiretosTotal * 100) / 100,
        despesasOperacionaisTotal: Math.round(despesasOperacionaisTotal * 100) / 100,
        lancamentosDre,
        temDadosNotasEmitidas: nfseQuantidade > 0 || nfeQuantidade > 0 || nfseValor > 0 || nfeValor > 0,
        temDadosNotasEntrada: nfeEntradaQuantidade > 0 || nfseEntradaQuantidade > 0 || nfeEntradaValor > 0 || nfseEntradaValor > 0,
        temDadosFolha: folhaBruta > 0 || inssFolha > 0 || fgtsFolha > 0,
      };
    }

    const reg = registros.find(r => r.competencia === periodoAtivo) || maisRecente;
    const compAnt = fmtCompAnterior(reg.competencia);
    const regAnt = registros.find(r => r.competencia === compAnt);
    const pontoAnt = serieMensal.find(s => s.competencia === compAnt);
    const fatAnt = regAnt?.faturamentoBruto ?? pontoAnt?.faturamento;
    const faturamento = reg.faturamentoBruto ?? ((reg.nfseValor || 0) + (reg.nfeValor || 0));

    let deltaLabel: string | null = null;
    let deltaPositivo = true;
    if (fatAnt && fatAnt > 0 && faturamento > 0) {
      const diff = ((faturamento - fatAnt) / fatAnt) * 100;
      deltaPositivo = diff >= 0;
      deltaLabel = `${diff >= 0 ? '+' : ''}${diff.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% vs ${fmtCompCurta(compAnt)}`;
    }

    const nfseQtd = reg.nfseQuantidade || 0;
    const nfseVal = reg.nfseValor || 0;
    const nfeQtd = reg.nfeQuantidade || 0;
    const nfeVal = reg.nfeValor || 0;
    const nfeEntQtd = reg.nfeEntradaQuantidade || 0;
    const nfeEntVal = reg.nfeEntradaValor || 0;
    const nfseEntQtd = reg.nfseEntradaQuantidade || 0;
    const nfseEntVal = reg.nfseEntradaValor || 0;
    const folhaBruta = reg.folhaBruta || 0;
    const inssFolha = reg.inssFolha || 0;
    const fgtsFolha = reg.fgtsFolha || 0;

    return {
      label: fmtCompLonga(reg.competencia),
      faturamento,
      outrasReceitas: reg.outrasReceitasTotal || 0,
      outrasDeducoes: reg.outrasDeducoesTotal || 0,
      deltaLabel,
      deltaPositivo,
      rba: reg.rba,
      rbaa: reg.rbaa,
      rbt12: reg.rbt12,
      limiteSimples: reg.limiteSimples || 4800000,
      sublimiteSimples: reg.sublimiteSimples || 3600000,
      fatorR: reg.fatorR,
      anexoSimples: reg.anexoSimples,
      folha12m: reg.folha12m,
      regimeTributario: reg.regimeTributario || cliente.regime_tributario || undefined,
      impostosReceitaTotal: reg.impostosReceitaTotal || 0,
      impostosReceitaItens: reg.impostosReceitaItens || [],
      folhaBruta,
      folhaLiquida: reg.folhaLiquida || 0,
      proLabore: reg.proLabore || 0,
      salarios: reg.salarios ?? (folhaBruta > 0 && reg.proLabore ? Math.max(0, Math.round((folhaBruta - reg.proLabore) * 100) / 100) : 0),
      inssFolha,
      fgtsFolha,
      irrfFolha: reg.irrfFolha || 0,
      qtdEmpregados: reg.qtdEmpregados,
      qtdSocios: reg.qtdSocios,
      nfseQuantidade: nfseQtd,
      nfseValor: nfseVal,
      nfeQuantidade: nfeQtd,
      nfeValor: nfeVal,
      nfeEntradaQuantidade: nfeEntQtd,
      nfeEntradaValor: nfeEntVal,
      nfseEntradaQuantidade: nfseEntQtd,
      nfseEntradaValor: nfseEntVal,
      custosDiretosTotal: reg.custosDiretosTotal || 0,
      despesasOperacionaisTotal: reg.despesasOperacionaisTotal || 0,
      lancamentosDre: reg.lancamentosDre || [],
      temDadosNotasEmitidas: nfseQtd > 0 || nfeQtd > 0 || nfseVal > 0 || nfeVal > 0,
      temDadosNotasEntrada: nfeEntQtd > 0 || nfseEntQtd > 0 || nfeEntVal > 0 || nfseEntVal > 0,
      temDadosFolha: folhaBruta > 0 || inssFolha > 0 || fgtsFolha > 0,
    };
  }, [registros, periodoAtivo, serieMensal, cliente.regime_tributario]);

  const competenciasPills = useMemo(() => registros.slice(0, 3).map(r => r.competencia).reverse(), [registros]);
  const competenciasExtras = useMemo(() => registros.slice(3).map(r => r.competencia), [registros]);

  const lancamentosFiltrados = useMemo(() => {
    if (filtroNatureza === 'todos') return lancamentosEditaveis;
    return lancamentosEditaveis.filter(l => l.natureza === filtroNatureza);
  }, [lancamentosEditaveis, filtroNatureza]);

  const inputCls = 'w-full rounded-xl bg-[var(--m3-surface-low)] border border-transparent px-3 py-2 text-xs font-medium text-[var(--m3-on-surface)] tabular-nums outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 transition-all';

  const toggleDre = (key: string) => setDreExpandido(prev => ({ ...prev, [key]: !prev[key] }));

  return (
    <div
      className={`space-y-5 transition-colors ${arrastando ? 'ring-2 ring-[var(--m3-primary)] rounded-2xl bg-[var(--m3-primary-container)]/15 p-2' : ''}`}
      onDragOver={e => { e.preventDefault(); setArrastando(true); }}
      onDragLeave={e => { if (e.currentTarget === e.target) setArrastando(false); }}
      onDrop={e => {
        e.preventDefault();
        setArrastando(false);
        void handleImportarArquivos(e.dataTransfer.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.xml,.zip,.csv,.xlsx"
        className="hidden"
        onChange={e => void handleImportarArquivos(e.target.files)}
      />

      {/* Barra superior: sub-abas + períodos + ações do contador */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Sub-abas Visão Geral vs Conciliação Mini DRE */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-[#eef2f6]">
              <button
                type="button"
                onClick={() => setSubAba('visao')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-all cursor-pointer ${
                  subAba === 'visao'
                    ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                    : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                }`}
              >
                <BarChart3 size={13} /> Visão geral & Mini DRE
              </button>
              <button
                type="button"
                onClick={() => setSubAba('conciliacao')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-all cursor-pointer ${
                  subAba === 'conciliacao'
                    ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                    : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                }`}
              >
                <ListChecks size={13} /> Conciliação e lançamentos
                {lancamentosEditaveis.length > 0 && (
                  <span className="rounded-full bg-white/80 px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                    {lancamentosEditaveis.length}
                  </span>
                )}
              </button>
            </div>

            {registros.length > 0 && (
              <div
                role="tablist"
                className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] p-1 overflow-x-auto max-w-full"
              >
                {competenciasPills.map(comp => {
                  const ativo = periodoAtivo === comp;
                  return (
                    <button
                      key={comp}
                      type="button"
                      role="tab"
                      aria-selected={ativo}
                      onClick={() => setPeriodoAtivo(comp)}
                      className={`rounded-full px-3 py-1.5 text-xs transition-all whitespace-nowrap tabular-nums cursor-pointer ${
                        ativo
                          ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                          : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] font-medium'
                      }`}
                    >
                      {fmtCompCurta(comp)}
                    </button>
                  );
                })}
                {subAba === 'visao' && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={periodoAtivo === '12m'}
                    onClick={() => setPeriodoAtivo('12m')}
                    className={`rounded-full px-3 py-1.5 text-xs transition-all whitespace-nowrap cursor-pointer ${
                      periodoAtivo === '12m'
                        ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] font-medium'
                    }`}
                  >
                    12m
                  </button>
                )}
              </div>
            )}

            {competenciasExtras.length > 0 && (
              <select
                value={competenciasExtras.includes(periodoAtivo) ? periodoAtivo : ''}
                onChange={e => { if (e.target.value) setPeriodoAtivo(e.target.value); }}
                className="rounded-full bg-[var(--m3-surface-low)] px-3 py-1.5 text-xs font-medium text-[var(--m3-on-surface-variant)] outline-none cursor-pointer"
              >
                <option value="">Outros meses</option>
                {competenciasExtras.map(c => (
                  <option key={c} value={c}>{fmtCompCurta(c)}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={importando}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-primary-container)] hover:brightness-95 text-[var(--m3-on-primary-container)] px-4 py-2 text-xs font-semibold transition-all disabled:opacity-60 cursor-pointer"
            >
              {importando ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {importando ? 'Conciliando arquivos...' : 'Importar arquivos (PDF, XML, ZIP, Excel)'}
            </button>
            <button
              type="button"
              onClick={() => (editandoManual ? setEditandoManual(false) : abrirEdicaoManual())}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-surface-low)] hover:bg-[#e5eaf2] text-[var(--m3-on-surface)] px-4 py-2 text-xs font-semibold transition-all cursor-pointer"
            >
              {editandoManual ? <X size={14} /> : <Edit3 size={14} />}
              {editandoManual ? 'Fechar edição' : 'Editar totais'}
            </button>
          </div>
        </div>
      </div>

      {/* Formulário de edição manual dos totais */}
      {editandoManual && (
        <form
          onSubmit={handleSalvarManual}
          className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-[#eef2f6] space-y-4"
        >
          <div className="pb-2 border-b border-[#eef2f6]">
            <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">
              Ajustar totais da competência
            </h4>
            <p className="text-xs text-[#747775]">
              Para adicionar custos, despesas, aluguéis ou reclassificar notas de entrada, use a aba <strong>Conciliação e lançamentos</strong>.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Competência</label>
              <input
                type="month"
                value={formManual.competencia}
                onChange={e => {
                  const novaComp = e.target.value;
                  const regExistente = registros.find(r => r.competencia === novaComp);
                  if (regExistente) setFormManual(criarFormDeRegistro(regExistente, novaComp));
                  else setFormManual(prev => ({ ...prev, competencia: novaComp }));
                }}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Faturamento bruto (R$)</label>
              <input type="text" value={formManual.faturamentoBruto} onChange={e => setFormManual(p => ({ ...p, faturamentoBruto: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Impostos s/ receita (R$)</label>
              <input type="text" value={formManual.impostosReceitaTotal} onChange={e => setFormManual(p => ({ ...p, impostosReceitaTotal: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Fator R (%)</label>
              <input type="text" value={formManual.fatorR} onChange={e => setFormManual(p => ({ ...p, fatorR: e.target.value }))} placeholder="Ex.: 31,0" className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NFS-e Serviços (qtd)</label>
              <input type="text" inputMode="numeric" value={formManual.nfseQuantidade} onChange={e => setFormManual(p => ({ ...p, nfseQuantidade: e.target.value }))} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NFS-e Serviços (R$)</label>
              <input type="text" value={formManual.nfseValor} onChange={e => setFormManual(p => ({ ...p, nfseValor: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NF-e Saídas (qtd)</label>
              <input type="text" inputMode="numeric" value={formManual.nfeQuantidade} onChange={e => setFormManual(p => ({ ...p, nfeQuantidade: e.target.value }))} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NF-e Saídas (R$)</label>
              <input type="text" value={formManual.nfeValor} onChange={e => setFormManual(p => ({ ...p, nfeValor: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NF-e Entradas (qtd)</label>
              <input type="text" inputMode="numeric" value={formManual.nfeEntradaQuantidade} onChange={e => setFormManual(p => ({ ...p, nfeEntradaQuantidade: e.target.value }))} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NF-e Entradas (R$)</label>
              <input type="text" value={formManual.nfeEntradaValor} onChange={e => setFormManual(p => ({ ...p, nfeEntradaValor: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NFS-e Tomadas (qtd)</label>
              <input type="text" inputMode="numeric" value={formManual.nfseEntradaQuantidade} onChange={e => setFormManual(p => ({ ...p, nfseEntradaQuantidade: e.target.value }))} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NFS-e Tomadas (R$)</label>
              <input type="text" value={formManual.nfseEntradaValor} onChange={e => setFormManual(p => ({ ...p, nfseEntradaValor: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Folha bruta (R$)</label>
              <input type="text" value={formManual.folhaBruta} onChange={e => setFormManual(p => ({ ...p, folhaBruta: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Folha líquida (R$)</label>
              <input type="text" value={formManual.folhaLiquida} onChange={e => setFormManual(p => ({ ...p, folhaLiquida: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Pró-labore (R$)</label>
              <input type="text" value={formManual.proLabore} onChange={e => setFormManual(p => ({ ...p, proLabore: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">INSS folha (R$)</label>
              <input type="text" value={formManual.inssFolha} onChange={e => setFormManual(p => ({ ...p, inssFolha: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">FGTS (R$)</label>
              <input type="text" value={formManual.fgtsFolha} onChange={e => setFormManual(p => ({ ...p, fgtsFolha: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Empregados (qtd)</label>
              <input type="text" inputMode="numeric" value={formManual.qtdEmpregados} onChange={e => setFormManual(p => ({ ...p, qtdEmpregados: e.target.value }))} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Sócios (qtd)</label>
              <input type="text" inputMode="numeric" value={formManual.qtdSocios} onChange={e => setFormManual(p => ({ ...p, qtdSocios: e.target.value }))} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">RBT12 acumulado (R$)</label>
              <input type="text" value={formManual.rbt12} onChange={e => setFormManual(p => ({ ...p, rbt12: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Acumulado ano RBA (R$)</label>
              <input type="text" value={formManual.rba} onChange={e => setFormManual(p => ({ ...p, rba: e.target.value }))} placeholder="0,00" className={inputCls} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditandoManual(false)}
              className="rounded-full px-4 py-2 text-xs font-medium text-[#5F6368] hover:bg-[var(--m3-surface-low)] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvandoManual}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white px-5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {salvandoManual ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Salvar indicadores
            </button>
          </div>
        </form>
      )}

      {carregando ? (
        <div className="py-16 flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-[var(--m3-primary)] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : erroPermissao ? (
        <div className="rounded-2xl bg-[#FEF7E0] p-6 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[#7A4100]">Regras do Firestore ainda não publicadas</p>
          <p className="text-xs text-[#7A4100]/90">
            Execute <code className="px-1.5 py-0.5 rounded bg-white/70 font-mono">firebase deploy --only firestore:rules</code> para ativar a coleção de indicadores.
          </p>
        </div>
      ) : subAba === 'conciliacao' ? (
        /* ── ABA CONCILIAÇÃO E LANÇAMENTOS DA MINI DRE ── */
        <div className="space-y-4">
          {/* Formulário rápido para adicionar lançamento manual */}
          <form
            onSubmit={handleAdicionarLancamentoManual}
            className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                  Adicionar lançamento manual na Mini DRE
                </h4>
                <p className="text-xs text-[#747775]">
                  Inclua despesas sem nota (aluguel, energia, tarifas bancárias, pró-labore extra), custos ou outras receitas.
                </p>
              </div>
              <span className="text-xs font-semibold text-[var(--m3-primary)] tabular-nums">
                Competência: {fmtCompCurta(novoItemForm.competencia)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Competência</label>
                <input
                  type="month"
                  value={novoItemForm.competencia}
                  onChange={e => setNovoItemForm(p => ({ ...p, competencia: e.target.value }))}
                  className={inputCls}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Classificação</label>
                <select
                  value={novoItemForm.natureza}
                  onChange={e => {
                    const nat = e.target.value as NaturezaDreLancamento;
                    setNovoItemForm(p => ({
                      ...p,
                      natureza: nat,
                      categoria: CATEGORIAS_SUGERIDAS[nat][0],
                    }));
                  }}
                  className={inputCls}
                >
                  <option value="custo">Custo direto</option>
                  <option value="despesa">Despesa operacional</option>
                  <option value="receita_extra">Outra receita</option>
                  <option value="deducao">Dedução / Devolução</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Categoria</label>
                <input
                  type="text"
                  list={`cats-${novoItemForm.natureza}`}
                  value={novoItemForm.categoria}
                  onChange={e => setNovoItemForm(p => ({ ...p, categoria: e.target.value }))}
                  placeholder="Ex.: Aluguel e ocupação"
                  className={inputCls}
                />
                <datalist id={`cats-${novoItemForm.natureza}`}>
                  {CATEGORIAS_SUGERIDAS[novoItemForm.natureza].map(cat => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Descrição / Fornecedor</label>
                <input
                  type="text"
                  value={novoItemForm.descricao}
                  onChange={e => setNovoItemForm(p => ({ ...p, descricao: e.target.value }))}
                  placeholder="Ex.: Aluguel sala comercial"
                  className={inputCls}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Valor (R$)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={novoItemForm.valor}
                    onChange={e => setNovoItemForm(p => ({ ...p, valor: e.target.value }))}
                    placeholder="0,00"
                    className={inputCls}
                    required
                  />
                  <button
                    type="submit"
                    disabled={salvandoDre}
                    title="Adicionar lançamento"
                    className="h-9 w-9 shrink-0 rounded-full bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white flex items-center justify-center transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {salvandoDre ? <Loader2 size={14} className="animate-spin" /> : <Plus size={16} />}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Lista de lançamentos conciliados */}
          <section className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#eef2f6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                  Itens conciliados — {fmtCompLonga(competenciaEditavel)}
                </h4>
                <p className="text-xs text-[#747775]">
                  Notas de entrada (NF-e e NFS-e) são separadas automaticamente em Custos ou Despesas. Reclassifique com 1 clique se necessário.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {([
                  { id: 'todos', label: 'Todos' },
                  { id: 'custo', label: 'Custos' },
                  { id: 'despesa', label: 'Despesas' },
                  { id: 'receita_extra', label: 'Receitas' },
                  { id: 'deducao', label: 'Deduções' },
                ] as const).map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroNatureza(f.id)}
                    className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer ${
                      filtroNatureza === f.id
                        ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                        : 'text-[#5F6368] hover:bg-[var(--m3-surface-low)] font-medium'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {lancamentosFiltrados.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Receipt size={20} className="mx-auto text-[#747775]" />
                <p className="text-xs font-medium text-[var(--m3-on-surface)]">
                  Nenhum lançamento conciliado neste filtro
                </p>
                <p className="text-[11px] text-[#747775]">
                  Importe XMLs/ZIP/Excel de notas de entrada (NF-e ou NFS-e tomadas) ou adicione um lançamento manual acima.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#eef2f6]">
                {lancamentosFiltrados.map(item => {
                  const estaEditando = editandoItemId === item.id;
                  return (
                    <div key={item.id} className="px-5 py-3 hover:bg-[var(--m3-surface)]/50 transition-colors">
                      {estaEditando ? (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={itemEditForm.descricao}
                            onChange={e => setItemEditForm(p => ({ ...p, descricao: e.target.value }))}
                            className={`${inputCls} sm:col-span-4`}
                          />
                          <input
                            type="text"
                            value={itemEditForm.categoria}
                            onChange={e => setItemEditForm(p => ({ ...p, categoria: e.target.value }))}
                            className={`${inputCls} sm:col-span-3`}
                          />
                          <select
                            value={itemEditForm.natureza}
                            onChange={e => setItemEditForm(p => ({ ...p, natureza: e.target.value as NaturezaDreLancamento }))}
                            className={`${inputCls} sm:col-span-2`}
                          >
                            <option value="custo">Custo direto</option>
                            <option value="despesa">Despesa</option>
                            <option value="receita_extra">Outra receita</option>
                            <option value="deducao">Dedução</option>
                          </select>
                          <input
                            type="text"
                            value={itemEditForm.valor}
                            onChange={e => setItemEditForm(p => ({ ...p, valor: e.target.value }))}
                            className={`${inputCls} sm:col-span-2`}
                          />
                          <div className="sm:col-span-1 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={salvandoDre}
                              onClick={() => void salvarEdicaoItem(item.id)}
                              className="p-1.5 rounded-full bg-[#E6F4EA] text-[#137333] hover:brightness-95 cursor-pointer"
                              title="Salvar"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditandoItemId(null)}
                              className="p-1.5 rounded-full bg-[var(--m3-surface-low)] text-[#5F6368] hover:brightness-95 cursor-pointer"
                              title="Cancelar"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-[var(--m3-on-surface)] truncate">
                                {item.descricao}
                              </span>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                item.natureza === 'custo'
                                  ? 'bg-[#FEF7E0] text-[#B06000]'
                                  : item.natureza === 'despesa'
                                    ? 'bg-[#FCE8E6] text-[#B3261E]'
                                    : item.natureza === 'receita_extra'
                                      ? 'bg-[#E6F4EA] text-[#137333]'
                                      : 'bg-[var(--m3-surface-low)] text-[#5F6368]'
                              }`}>
                                {LABEL_NATUREZA[item.natureza]}
                              </span>
                              <span className="rounded-full bg-[var(--m3-surface-low)] px-2 py-0.5 text-[10px] font-medium text-[#5F6368]">
                                {LABEL_ORIGEM[item.origem]}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#747775] tabular-nums">
                              {item.categoria}
                              {item.numeroNota ? ` · NF ${item.numeroNota}` : ''}
                              {item.cfop ? ` · CFOP ${item.cfop}` : ''}
                              {item.dataEmissao ? ` · ${item.dataEmissao.split('-').reverse().join('/')}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <strong className="text-xs font-bold text-[var(--m3-on-surface)] tabular-nums mr-1">
                              {fmtBRL(item.valor)}
                            </strong>
                            {(item.natureza === 'custo' || item.natureza === 'despesa') && (
                              <button
                                type="button"
                                disabled={salvandoDre}
                                onClick={() => void handleAlternarCustoDespesa(item)}
                                title={item.natureza === 'custo' ? 'Mover para Despesa operacional' : 'Mover para Custo direto'}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-primary-container)] text-[#5F6368] hover:text-[var(--m3-on-primary-container)] px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer"
                              >
                                <ArrowLeftRight size={11} />
                                {item.natureza === 'custo' ? 'Despesa' : 'Custo'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => iniciarEdicaoItem(item)}
                              title="Editar lançamento"
                              className="p-1.5 rounded-full hover:bg-[var(--m3-surface-low)] text-[#5F6368] hover:text-[var(--m3-primary)] transition-colors cursor-pointer"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={salvandoDre}
                              onClick={() => void handleExcluirLancamento(item.id)}
                              title="Remover lançamento"
                              className="p-1.5 rounded-full hover:bg-[#FCE8E6] text-[#5F6368] hover:text-[#B3261E] transition-colors cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : !dadosPeriodo ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="rounded-2xl border border-dashed border-[#C4C7C5] bg-[var(--m3-surface)] hover:bg-[var(--m3-primary-container)]/20 p-10 text-center space-y-3 cursor-pointer transition-colors"
        >
          <div className="w-12 h-12 rounded-full bg-white text-[var(--m3-primary)] shadow-[0_1px_3px_rgba(15,23,42,0.06)] flex items-center justify-center mx-auto">
            <BarChart3 size={22} />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">
              Ainda sem indicadores para {cliente.nome_empresa}
            </h3>
            <p className="text-xs text-[#747775] max-w-lg mx-auto leading-relaxed">
              Arraste aqui ou clique para importar PGDAS-D, DAS, Resumo da Folha ou arquivos XML / ZIP / Excel / PDF de NF-e e NFS-e (saídas e entradas). O sistema concilia tudo automaticamente e monta a Mini DRE.
            </p>
          </div>
        </div>
      ) : (
        (() => {
          const impFolhaTotal = Math.round((dadosPeriodo.inssFolha + dadosPeriodo.fgtsFolha + dadosPeriodo.irrfFolha) * 100) / 100;
          const cargaTotal = Math.round((dadosPeriodo.impostosReceitaTotal + impFolhaTotal) * 100) / 100;
          const pctRec = dadosPeriodo.faturamento > 0 ? (dadosPeriodo.impostosReceitaTotal / dadosPeriodo.faturamento) * 100 : 0;
          const pctFolhaSobreFolha = dadosPeriodo.folhaBruta > 0 ? (impFolhaTotal / dadosPeriodo.folhaBruta) * 100 : 0;
          const pctFolhaSobreFat = dadosPeriodo.faturamento > 0 ? (impFolhaTotal / dadosPeriodo.faturamento) * 100 : 0;
          const pctCargaTotal = dadosPeriodo.faturamento > 0 ? (cargaTotal / dadosPeriodo.faturamento) * 100 : 0;

          // Mini DRE
          const receitaBrutaDre = Math.round((dadosPeriodo.faturamento + dadosPeriodo.outrasReceitas) * 100) / 100;
          const deducoesDre = Math.round((dadosPeriodo.impostosReceitaTotal + dadosPeriodo.outrasDeducoes) * 100) / 100;
          const receitaLiquidaDre = Math.round((receitaBrutaDre - deducoesDre) * 100) / 100;
          const custosDiretosDre = dadosPeriodo.custosDiretosTotal;
          const lucroBrutoDre = Math.round((receitaLiquidaDre - custosDiretosDre) * 100) / 100;
          const folhaTotalDre = Math.round((dadosPeriodo.folhaBruta + impFolhaTotal) * 100) / 100;
          const despesasOpDre = dadosPeriodo.despesasOperacionaisTotal;
          const resultadoLiquidoDre = Math.round((lucroBrutoDre - folhaTotalDre - despesasOpDre) * 100) / 100;
          const pctSobreReceita = (v: number) => (receitaBrutaDre > 0 ? (v / receitaBrutaDre) * 100 : 0);

          const custosPorCat = agruparPorCategoria(dadosPeriodo.lancamentosDre.filter(l => l.natureza === 'custo'));
          const despesasPorCat = agruparPorCategoria(dadosPeriodo.lancamentosDre.filter(l => l.natureza === 'despesa'));

          const totalNotasEmitidas = dadosPeriodo.nfseQuantidade + dadosPeriodo.nfeQuantidade;
          const totalValorEmitidas = dadosPeriodo.nfseValor + dadosPeriodo.nfeValor;
          const ticketMedio = totalNotasEmitidas > 0 ? totalValorEmitidas / totalNotasEmitidas : 0;
          const pctServNotas = totalNotasEmitidas > 0 ? Math.round((dadosPeriodo.nfseQuantidade / totalNotasEmitidas) * 100) : 0;
          const pctProdNotas = totalNotasEmitidas > 0 ? 100 - pctServNotas : 0;
          const totalNotasEntrada = dadosPeriodo.nfeEntradaQuantidade + dadosPeriodo.nfseEntradaQuantidade;

          const maxSerie = Math.max(...serieMensal.map(s => Math.max(s.faturamento || 0, s.folha || 0)), 1);
          const pontoFocado = serieMensal.find(s => s.competencia === mesFocado) || serieMensal[serieMensal.length - 1];
          const mediaMensal12m = dadosPeriodo.rbt12
            ? dadosPeriodo.rbt12 / 12
            : serieMensal.length > 0
              ? serieMensal.reduce((acc, s) => acc + s.faturamento, 0) / serieMensal.length
              : 0;
          const crescimentoAnual = dadosPeriodo.rba && dadosPeriodo.rbaa && dadosPeriodo.rbaa > 0
            ? ((dadosPeriodo.rba - dadosPeriodo.rbaa) / dadosPeriodo.rbaa) * 100
            : null;

          const mostrarTermometros = Boolean(
            dadosPeriodo.fatorR !== undefined ||
            dadosPeriodo.rbt12 !== undefined ||
            (dadosPeriodo.regimeTributario || '').toLowerCase().includes('simples'),
          );
          const pctLimiteSimples = dadosPeriodo.rbt12 ? (dadosPeriodo.rbt12 / dadosPeriodo.limiteSimples) * 100 : 0;
          const pctSublimite = dadosPeriodo.rbt12 ? (dadosPeriodo.rbt12 / dadosPeriodo.sublimiteSimples) * 100 : 0;

          const colabParts: string[] = [];
          if (dadosPeriodo.qtdEmpregados !== undefined) {
            colabParts.push(`${dadosPeriodo.qtdEmpregados} ${dadosPeriodo.qtdEmpregados === 1 ? 'empregado' : 'empregados'}`);
          }
          if (dadosPeriodo.qtdSocios !== undefined) {
            colabParts.push(`${dadosPeriodo.qtdSocios} ${dadosPeriodo.qtdSocios === 1 ? 'sócio' : 'sócios'}`);
          }

          const itensFolhaBarras = [
            dadosPeriodo.proLabore > 0 ? { nome: 'Pró-labore (sócios)', valor: dadosPeriodo.proLabore, cor: '#137333' } : null,
            dadosPeriodo.salarios > 0 ? { nome: 'Salários, férias e adicionais', valor: dadosPeriodo.salarios, cor: 'var(--m3-primary)' } : null,
            dadosPeriodo.inssFolha > 0 ? { nome: 'INSS sobre folha', valor: dadosPeriodo.inssFolha, cor: '#B06000' } : null,
            dadosPeriodo.fgtsFolha > 0 ? { nome: 'FGTS', valor: dadosPeriodo.fgtsFolha, cor: '#7B1FA2' } : null,
            dadosPeriodo.irrfFolha > 0 ? { nome: 'IRRF sobre folha', valor: dadosPeriodo.irrfFolha, cor: '#C5221F' } : null,
          ].filter((x): x is { nome: string; valor: number; cor: string } => Boolean(x));

          return (
            <div className="space-y-4">
              {/* Faixa Unificada de KPIs */}
              <section className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] ring-1 ring-[#eef2f6] overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#747775]">Faturamento bruto</span>
                      {dadosPeriodo.deltaLabel && (
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          dadosPeriodo.deltaPositivo ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#FEF7E0] text-[#B06000]'
                        }`}>
                          {dadosPeriodo.deltaLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                      {fmtBRL(dadosPeriodo.faturamento)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#747775] tabular-nums">
                      {dadosPeriodo.rba !== undefined ? `Acumulado no ano: ${fmtBRL(dadosPeriodo.rba)}` : dadosPeriodo.label}
                    </p>
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#747775]">Impostos sobre receita</span>
                      <span className="rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--m3-on-primary-container)]">
                        {fmtPct(pctRec)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                      {fmtBRL(dadosPeriodo.impostosReceitaTotal)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#747775]">Alíquota efetiva sobre a receita</p>
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#747775]">Impostos sobre folha</span>
                      <span className="rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--m3-on-primary-container)]">
                        {fmtPct(pctFolhaSobreFolha)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                      {fmtBRL(impFolhaTotal)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#747775] tabular-nums">
                      INSS + FGTS · {fmtPct(pctFolhaSobreFat)} do faturamento
                    </p>
                  </div>

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#747775]">Carga tributária total</span>
                      <span className="rounded-full bg-[var(--m3-surface-low)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--m3-on-surface)]">
                        {fmtPct(pctCargaTotal)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
                      {fmtBRL(cargaTotal)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#747775] tabular-nums">
                      Receita ({fmtPct(pctRec)}) + Folha ({fmtPct(pctFolhaSobreFat)})
                    </p>
                  </div>
                </div>
              </section>

              {/* Mini DRE Gerencial */}
              <section className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#eef2f6] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Mini DRE gerencial</h3>
                    <p className="text-[11px] text-[#747775]">
                      Conciliação de receitas, impostos, custos diretos, folha e despesas operacionais ({dadosPeriodo.label})
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                      resultadoLiquidoDre >= 0 ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#FCE8E6] text-[#B3261E]'
                    }`}>
                      Resultado: {fmtBRL(resultadoLiquidoDre)}
                      {receitaBrutaDre > 0 && ` (${fmtPct(pctSobreReceita(resultadoLiquidoDre), 1)})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubAba('conciliacao')}
                      className="rounded-full bg-[var(--m3-surface-low)] hover:bg-[var(--m3-primary-container)] text-[var(--m3-on-surface)] hover:text-[var(--m3-on-primary-container)] px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      Gerenciar itens
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[#eef2f6] text-xs">
                  <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--m3-on-surface)]">(+) Receita bruta</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className="text-[#747775] w-14 text-right">100,0%</span>
                      <span className="font-semibold text-[var(--m3-on-surface)] w-28 text-right">{fmtBRL(receitaBrutaDre)}</span>
                    </div>
                  </div>

                  <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                    <span className="text-[var(--m3-on-surface-variant)]">(-) Impostos sobre receita e deduções</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(deducoesDre), 1)}</span>
                      <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(deducoesDre)}</span>
                    </div>
                  </div>

                  <div className="px-5 py-2.5 bg-[var(--m3-surface)] flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--m3-on-surface)]">(=) Receita líquida</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className="text-[#747775] font-medium w-14 text-right">{fmtPct(pctSobreReceita(receitaLiquidaDre), 1)}</span>
                      <span className="font-bold text-[var(--m3-on-surface)] w-28 text-right">{fmtBRL(receitaLiquidaDre)}</span>
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => custosPorCat.length > 0 && toggleDre('custos')}
                      className={`w-full px-5 py-2.5 flex items-center justify-between gap-4 text-left ${
                        custosPorCat.length > 0 ? 'hover:bg-[var(--m3-surface)]/70 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[var(--m3-on-surface-variant)]">
                        {custosPorCat.length > 0 ? (dreExpandido.custos ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span className="w-3.5" />}
                        <span>(-) Custos diretos (CMV / CSP)</span>
                        {custosPorCat.length > 0 && <span className="text-[11px] text-[#747775]">({custosPorCat.length} cat.)</span>}
                      </span>
                      <div className="flex items-center gap-4 shrink-0 tabular-nums">
                        <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(custosDiretosDre), 1)}</span>
                        <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(custosDiretosDre)}</span>
                      </div>
                    </button>
                    {dreExpandido.custos && custosPorCat.length > 0 && (
                      <div className="bg-[var(--m3-surface)]/60 px-10 py-2 space-y-1 border-t border-[#eef2f6]">
                        {custosPorCat.map(cat => (
                          <div key={cat.categoria} className="flex items-center justify-between text-[11px] tabular-nums">
                            <span className="text-[#5F6368]">{cat.categoria} ({cat.qtd})</span>
                            <span className="font-medium text-[var(--m3-on-surface)]">{fmtBRL(cat.valor)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-2.5 bg-[var(--m3-surface)] flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--m3-on-surface)]">(=) Lucro bruto</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className="text-[#747775] font-medium w-14 text-right">{fmtPct(pctSobreReceita(lucroBrutoDre), 1)}</span>
                      <span className="font-bold text-[var(--m3-on-surface)] w-28 text-right">{fmtBRL(lucroBrutoDre)}</span>
                    </div>
                  </div>

                  <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                    <span className="pl-5 text-[var(--m3-on-surface-variant)]">(-) Folha de pagamento e encargos</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(folhaTotalDre), 1)}</span>
                      <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(folhaTotalDre)}</span>
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => despesasPorCat.length > 0 && toggleDre('despesas')}
                      className={`w-full px-5 py-2.5 flex items-center justify-between gap-4 text-left ${
                        despesasPorCat.length > 0 ? 'hover:bg-[var(--m3-surface)]/70 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[var(--m3-on-surface-variant)]">
                        {despesasPorCat.length > 0 ? (dreExpandido.despesas ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span className="w-3.5" />}
                        <span>(-) Despesas operacionais</span>
                        {despesasPorCat.length > 0 && <span className="text-[11px] text-[#747775]">({despesasPorCat.length} cat.)</span>}
                      </span>
                      <div className="flex items-center gap-4 shrink-0 tabular-nums">
                        <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(despesasOpDre), 1)}</span>
                        <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(despesasOpDre)}</span>
                      </div>
                    </button>
                    {dreExpandido.despesas && despesasPorCat.length > 0 && (
                      <div className="bg-[var(--m3-surface)]/60 px-10 py-2 space-y-1 border-t border-[#eef2f6]">
                        {despesasPorCat.map(cat => (
                          <div key={cat.categoria} className="flex items-center justify-between text-[11px] tabular-nums">
                            <span className="text-[#5F6368]">{cat.categoria} ({cat.qtd})</span>
                            <span className="font-medium text-[var(--m3-on-surface)]">{fmtBRL(cat.valor)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={`px-5 py-3 flex items-center justify-between gap-4 ${
                    resultadoLiquidoDre >= 0 ? 'bg-[#E6F4EA]/55' : 'bg-[#FCE8E6]/55'
                  }`}>
                    <span className="text-sm font-bold text-[var(--m3-on-surface)]">(=) Resultado operacional líquido</span>
                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                      <span className={`text-xs font-bold w-14 text-right ${resultadoLiquidoDre >= 0 ? 'text-[#137333]' : 'text-[#B3261E]'}`}>
                        {fmtPct(pctSobreReceita(resultadoLiquidoDre), 1)}
                      </span>
                      <span className={`text-base font-bold w-28 text-right ${resultadoLiquidoDre >= 0 ? 'text-[#137333]' : 'text-[#B3261E]'}`}>
                        {fmtBRL(resultadoLiquidoDre)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Meio: Gráfico 12m + Notas & Termômetros */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <section className="lg:col-span-8 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] flex flex-col justify-between space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                        Evolução mensal — Faturamento vs Folha de salários
                      </h3>
                      <p className="text-xs text-[#747775]">Passe o mouse ou clique em um mês</p>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[#747775] shrink-0">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[var(--m3-primary)]" /> Faturamento
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#137333]" /> Folha
                      </span>
                    </div>
                  </div>

                  {serieMensal.length > 0 ? (
                    <>
                      {pontoFocado && (
                        <div className="rounded-xl bg-[var(--m3-surface-low)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                          <span className="font-semibold text-[var(--m3-on-surface)]">{fmtCompLonga(pontoFocado.competencia)}</span>
                          <div className="flex flex-wrap items-center gap-3 text-[var(--m3-on-surface-variant)]">
                            <span>Faturamento: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(pontoFocado.faturamento)}</strong></span>
                            {pontoFocado.folha !== undefined && (
                              <span>Folha: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(pontoFocado.folha)}</strong></span>
                            )}
                          </div>
                        </div>
                      )}
                      <div className="w-full overflow-x-auto pb-1">
                        <div className="min-w-[420px] h-48 flex items-end justify-between gap-1.5 pt-3 px-1 border-b border-[#eef2f6]">
                          {serieMensal.map(item => {
                            const ativo = pontoFocado?.competencia === item.competencia;
                            const hFat = Math.max(6, Math.round(((item.faturamento || 0) / maxSerie) * 145));
                            const hFolha = item.folha && item.folha > 0 ? Math.max(5, Math.round((item.folha / maxSerie) * 145)) : 0;
                            return (
                              <button
                                key={item.competencia}
                                type="button"
                                onMouseEnter={() => setMesFocado(item.competencia)}
                                onClick={() => setMesFocado(item.competencia)}
                                className={`flex-1 flex flex-col items-center justify-end gap-1 rounded-t-xl px-1 py-1 transition-colors cursor-pointer ${
                                  ativo ? 'bg-[var(--m3-surface-low)]' : 'hover:bg-[var(--m3-surface)]'
                                }`}
                              >
                                <div className="w-full flex items-end justify-center gap-1 h-[150px]">
                                  <div
                                    className="w-3 rounded-t-md bg-[var(--m3-primary)] transition-all duration-300"
                                    style={{ height: `${hFat}px`, opacity: ativo ? 1 : 0.72 }}
                                  />
                                  {hFolha > 0 && (
                                    <div
                                      className="w-2 rounded-t-md bg-[#137333] transition-all duration-300"
                                      style={{ height: `${hFolha}px`, opacity: ativo ? 1 : 0.7 }}
                                    />
                                  )}
                                </div>
                                <span className={`text-[10.5px] tabular-nums whitespace-nowrap ${
                                  ativo ? 'font-bold text-[var(--m3-primary)]' : 'text-[#747775]'
                                }`}>
                                  {fmtCompCurta(item.competencia)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 divide-x divide-[#eef2f6] pt-1 text-xs">
                        <div className="pr-3">
                          <p className="text-[#747775]">Média mensal</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--m3-on-surface)] tabular-nums">{fmtBRL(mediaMensal12m)}</p>
                        </div>
                        <div className="px-3">
                          <p className="text-[#747775]">Ano anterior</p>
                          <p className="mt-0.5 text-sm font-bold text-[var(--m3-on-surface)] tabular-nums">
                            {dadosPeriodo.rbaa !== undefined ? fmtBRL(dadosPeriodo.rbaa) : '—'}
                          </p>
                        </div>
                        <div className="pl-3">
                          <p className="text-[#747775]">Crescimento anual</p>
                          <p className={`mt-0.5 text-sm font-bold tabular-nums ${
                            crescimentoAnual === null
                              ? 'text-[var(--m3-on-surface)]'
                              : crescimentoAnual >= 0
                                ? 'text-[#137333]'
                                : 'text-[#B06000]'
                          }`}>
                            {crescimentoAnual !== null
                              ? `${crescimentoAnual >= 0 ? '+' : ''}${crescimentoAnual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
                              : '—'}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-10 text-center text-xs text-[#747775]">
                      Sem série mensal suficiente para exibir o gráfico.
                    </div>
                  )}
                </section>

                <div className="lg:col-span-4 space-y-4">
                  {/* Notas Fiscais (Emitidas + Entradas) */}
                  <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Notas fiscais do período</h3>
                        <p className="text-[11px] text-[#747775]">Emitidas (saídas/serviços) e entradas</p>
                      </div>
                      <span className="rounded-full bg-[var(--m3-primary-container)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--m3-on-primary-container)] shrink-0">
                        {totalNotasEmitidas.toLocaleString('pt-BR')} {totalNotasEmitidas === 1 ? 'emitida' : 'emitidas'}
                      </span>
                    </div>

                    {dadosPeriodo.temDadosNotasEmitidas ? (
                      <>
                        <div className="grid grid-cols-2 divide-x divide-[#eef2f6] rounded-xl bg-[var(--m3-surface-low)] p-3 text-xs">
                          <div className="pr-3 space-y-0.5">
                            <span className="text-[#747775] block">NFS-e (Serviços)</span>
                            <p className="text-lg font-bold text-[var(--m3-on-surface)] tabular-nums">
                              {dadosPeriodo.nfseQuantidade.toLocaleString('pt-BR')}
                            </p>
                            <span className="text-[#747775] tabular-nums block">{fmtBRL(dadosPeriodo.nfseValor)}</span>
                          </div>
                          <div className="pl-3 space-y-0.5">
                            <span className="text-[#747775] block">NF-e (Saídas)</span>
                            <p className="text-lg font-bold text-[var(--m3-on-surface)] tabular-nums">
                              {dadosPeriodo.nfeQuantidade.toLocaleString('pt-BR')}
                            </p>
                            <span className="text-[#747775] tabular-nums block">{fmtBRL(dadosPeriodo.nfeValor)}</span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="h-2 rounded-full overflow-hidden flex bg-[var(--m3-surface-low)]">
                            <div className="h-full bg-[var(--m3-primary)] transition-all duration-300" style={{ width: `${pctServNotas}%` }} />
                            <div className="h-full bg-[#137333] transition-all duration-300" style={{ width: `${pctProdNotas}%` }} />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#747775] tabular-nums">
                            <span>Ticket médio: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(ticketMedio)}</strong></span>
                            <span>{pctServNotas}% serv. · {pctProdNotas}% saídas</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full rounded-xl bg-[var(--m3-surface-low)] hover:bg-[var(--m3-primary-container)]/35 px-3 py-3.5 text-center space-y-1 transition-colors cursor-pointer"
                      >
                        <Receipt size={16} className="mx-auto text-[var(--m3-primary)]" />
                        <p className="text-xs font-medium text-[var(--m3-on-surface)]">Importar notas de saída / entrada</p>
                        <p className="text-[11px] text-[#747775]">XML, ZIP, Excel/CSV ou relatório PDF</p>
                      </button>
                    )}

                    {dadosPeriodo.temDadosNotasEntrada && (
                      <div className="pt-3 border-t border-[#eef2f6] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[var(--m3-on-surface)]">Notas de entrada</span>
                          <span className="text-[#747775] tabular-nums font-medium">
                            {totalNotasEntrada.toLocaleString('pt-BR')} {totalNotasEntrada === 1 ? 'nota' : 'notas'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-[#eef2f6] rounded-xl bg-[var(--m3-surface-low)] p-2.5 text-xs">
                          <div className="pr-2 space-y-0.5">
                            <span className="text-[#747775] block">NF-e (Entradas)</span>
                            <p className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums">
                              {dadosPeriodo.nfeEntradaQuantidade.toLocaleString('pt-BR')}
                            </p>
                            <span className="text-[#747775] tabular-nums block text-[11px]">{fmtBRL(dadosPeriodo.nfeEntradaValor)}</span>
                          </div>
                          <div className="pl-2 space-y-0.5">
                            <span className="text-[#747775] block">NFS-e (Tomadas)</span>
                            <p className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums">
                              {dadosPeriodo.nfseEntradaQuantidade.toLocaleString('pt-BR')}
                            </p>
                            <span className="text-[#747775] tabular-nums block text-[11px]">{fmtBRL(dadosPeriodo.nfseEntradaValor)}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Termômetros */}
                  {mostrarTermometros && (
                    <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Termômetros fiscais</h3>
                        <TrendingUp size={15} className="text-[#747775]" />
                      </div>

                      {dadosPeriodo.fatorR !== undefined && (
                        <div className={`space-y-1.5 ${dadosPeriodo.rbt12 !== undefined ? 'pb-3 border-b border-[#eef2f6]' : ''}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--m3-on-surface)]">Fator R</span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                              dadosPeriodo.fatorR >= 28 ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#FEF7E0] text-[#B06000]'
                            }`}>
                              {fmtPct(dadosPeriodo.fatorR, 1)}{dadosPeriodo.anexoSimples ? ` · ${dadosPeriodo.anexoSimples}` : ''}
                            </span>
                          </div>
                          <div className="relative h-2 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, (dadosPeriodo.fatorR / 50) * 100)}%`,
                                background: dadosPeriodo.fatorR >= 28 ? '#137333' : '#E37400',
                              }}
                            />
                            <div className="absolute top-0 bottom-0 w-0.5 bg-[#1F1F1F]" style={{ left: '56%' }} />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#747775] tabular-nums">
                            <span>{dadosPeriodo.folha12m !== undefined ? `Folha 12m: ${fmtBRL(dadosPeriodo.folha12m)}` : 'Meta Anexo III'}</span>
                            <span>≥ 28%</span>
                          </div>
                        </div>
                      )}

                      {dadosPeriodo.rbt12 !== undefined && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--m3-on-surface)]">Limite Simples (RBT12)</span>
                            <span className={`text-[11px] font-bold tabular-nums ${pctLimiteSimples >= 80 ? 'text-[#B3261E]' : 'text-[var(--m3-primary)]'}`}>
                              {fmtPct(pctLimiteSimples, 1)} do teto
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, pctLimiteSimples)}%`,
                                background: pctLimiteSimples >= 80 ? '#B3261E' : 'var(--m3-primary)',
                              }}
                            />
                          </div>
                          <p className="text-[11px] text-[#747775] tabular-nums">
                            {fmtBRL(dadosPeriodo.rbt12)} · Sublimite ISS/ICMS: <strong className="text-[var(--m3-on-surface)]">{fmtPct(pctSublimite, 1)}</strong>
                          </p>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </div>

              {/* Inferior: Composição DAS + Folha */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Composição dos impostos sobre receita</h3>
                      <p className="text-[11px] text-[#747775]">Participação por tributo e peso sobre o faturamento</p>
                    </div>
                    <span className="text-sm font-bold text-[var(--m3-on-surface)] tabular-nums">{fmtBRL(dadosPeriodo.impostosReceitaTotal)}</span>
                  </div>
                  {dadosPeriodo.impostosReceitaItens.length > 0 ? (
                    <div className="space-y-2.5">
                      {dadosPeriodo.impostosReceitaItens.map((item, idx) => {
                        const share = dadosPeriodo.impostosReceitaTotal > 0 ? (item.valor / dadosPeriodo.impostosReceitaTotal) * 100 : 0;
                        const pctFat = dadosPeriodo.faturamento > 0 ? (item.valor / dadosPeriodo.faturamento) * 100 : 0;
                        return (
                          <div key={item.nome} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[var(--m3-on-surface)]">{item.nome}</span>
                              <span className="tabular-nums">
                                <strong className="text-[var(--m3-on-surface)]">{fmtBRL(item.valor)}</strong>
                                <span className="text-[#747775] ml-1.5">
                                  ({share.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                                  {dadosPeriodo.faturamento > 0 ? ` · ${fmtPct(pctFat)} fat.` : ''})
                                </span>
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${Math.min(100, share)}%`, background: CORES_GRAFICO[idx % CORES_GRAFICO.length] }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-5 text-center text-xs text-[#747775]">
                      <FileText size={16} className="mx-auto mb-1 text-[#747775]" />
                      Detalhamento por tributo não importado nesta competência.
                    </div>
                  )}
                </section>

                <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Resumo da folha e impostos sobre folha</h3>
                      <p className="text-[11px] text-[#747775]">Salários, pró-labore e encargos trabalhistas</p>
                    </div>
                    {colabParts.length > 0 && (
                      <span className="rounded-full bg-[var(--m3-primary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--m3-on-primary-container)] tabular-nums shrink-0">
                        {colabParts.join(' · ')}
                      </span>
                    )}
                  </div>

                  {dadosPeriodo.temDadosFolha ? (
                    <>
                      <div className="grid grid-cols-3 divide-x divide-[#eef2f6] rounded-xl bg-[var(--m3-surface-low)] p-3 text-xs">
                        <div className="pr-2">
                          <span className="text-[#747775] block">Folha bruta</span>
                          <strong className="mt-0.5 block text-sm text-[var(--m3-on-surface)] tabular-nums">{fmtBRL(dadosPeriodo.folhaBruta)}</strong>
                        </div>
                        <div className="px-2">
                          <span className="text-[#747775] block">Folha líquida</span>
                          <strong className="mt-0.5 block text-sm text-[var(--m3-on-surface)] tabular-nums">{fmtBRL(dadosPeriodo.folhaLiquida)}</strong>
                        </div>
                        <div className="pl-2">
                          <span className="text-[#747775] block">Encargos / Folha</span>
                          <strong className="mt-0.5 block text-sm text-[var(--m3-primary)] tabular-nums">{fmtPct(pctFolhaSobreFolha)}</strong>
                        </div>
                      </div>
                      {itensFolhaBarras.length > 0 && (
                        <div className="space-y-2.5">
                          {itensFolhaBarras.map(item => {
                            const base = dadosPeriodo.folhaBruta > 0 ? dadosPeriodo.folhaBruta : Math.max(impFolhaTotal, 1);
                            const pct = (item.valor / base) * 100;
                            return (
                              <div key={item.nome} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-[var(--m3-on-surface)]">{item.nome}</span>
                                  <span className="tabular-nums">
                                    <strong className="text-[var(--m3-on-surface)]">{fmtBRL(item.valor)}</strong>
                                    {dadosPeriodo.folhaBruta > 0 && (
                                      <span className="text-[#747775] ml-1.5">({fmtPct(pct)} da folha)</span>
                                    )}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: item.cor }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-5 text-center text-xs text-[#747775]">
                      <FileText size={16} className="mx-auto mb-1 text-[#747775]" />
                      Resumo da folha não importado nesta competência.
                    </div>
                  )}
                </section>
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
