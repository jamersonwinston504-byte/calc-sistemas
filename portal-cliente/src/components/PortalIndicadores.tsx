import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { BarChart3, ChevronDown, ChevronRight, FileText, Receipt, TrendingUp } from 'lucide-react';
import { db } from '../services/firebase';
import type {
  IndicadorEmpresaMensal,
  LancamentoDreItem,
  SerieMensalIndicador,
  TributoReceitaItem,
} from '../types';

interface PortalIndicadoresProps {
  clienteId: string;
  nomeEmpresa?: string;
  cnpj?: string;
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

interface PeriodoCalculado {
  label: string;
  faturamento: number;
  outrasReceitas: number;
  outrasDeducoes: number;
  deltaLabel: string | null;
  deltaPositivo: boolean;
  rba?: number;
  rbaa?: number;
  rbt12?: number;
  limiteSimples: number;
  sublimiteSimples: number;
  fatorR?: number;
  anexoSimples?: string;
  folha12m?: number;
  regimeTributario?: string;
  impostosReceitaTotal: number;
  impostosReceitaItens: TributoReceitaItem[];
  folhaBruta: number;
  folhaLiquida: number;
  proLabore: number;
  salarios: number;
  inssFolha: number;
  fgtsFolha: number;
  irrfFolha: number;
  qtdEmpregados?: number;
  qtdSocios?: number;
  nfseQuantidade: number;
  nfseValor: number;
  nfeQuantidade: number;
  nfeValor: number;
  nfeEntradaQuantidade: number;
  nfeEntradaValor: number;
  nfseEntradaQuantidade: number;
  nfseEntradaValor: number;
  custosDiretosTotal: number;
  despesasOperacionaisTotal: number;
  lancamentosDre: LancamentoDreItem[];
  temDadosNotasEmitidas: boolean;
  temDadosNotasEntrada: boolean;
  temDadosFolha: boolean;
}

export default function PortalIndicadores({ clienteId, nomeEmpresa, cnpj }: PortalIndicadoresProps) {
  const [registros, setRegistros] = useState<IndicadorEmpresaMensal[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroPermissao, setErroPermissao] = useState(false);
  const [periodoAtivo, setPeriodoAtivo] = useState<string>('');
  const [mesFocado, setMesFocado] = useState<string>('');
  const [dreExpandido, setDreExpandido] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!clienteId) {
      setRegistros([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    setErroPermissao(false);

    const q = query(
      collection(db, 'indicadores_empresa'),
      where('clienteId', '==', clienteId),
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
        console.error('Erro ao carregar indicadores da empresa:', err);
        setErroPermissao(err?.code === 'permission-denied');
        setRegistros([]);
        setCarregando(false);
      },
    );

    return () => unsub();
  }, [clienteId]);

  useEffect(() => {
    if (registros.length === 0) return;
    setPeriodoAtivo(prev => {
      if (prev === '12m') return prev;
      if (prev && registros.some(r => r.competencia === prev)) return prev;
      return registros[0].competencia;
    });
  }, [registros]);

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

  const dadosPeriodo = useMemo<PeriodoCalculado | null>(() => {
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
      const itens = Array.from(mapaTributos.entries())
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
        regimeTributario: maisRecente.regimeTributario,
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
      regimeTributario: reg.regimeTributario,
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
  }, [registros, periodoAtivo, serieMensal]);

  const competenciasPills = useMemo(() => registros.slice(0, 3).map(r => r.competencia).reverse(), [registros]);
  const competenciasExtras = useMemo(() => registros.slice(3).map(r => r.competencia), [registros]);

  if (carregando) {
    return (
      <div className="min-h-64 flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-[var(--m3-primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (erroPermissao) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-2">
        <div className="w-11 h-11 rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-primary)] flex items-center justify-center mx-auto">
          <BarChart3 size={20} />
        </div>
        <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Indicadores em ativação</h3>
        <p className="text-xs text-[var(--m3-on-surface-variant)] max-w-md mx-auto">
          O painel de indicadores está sendo habilitado pelo escritório. Tente novamente em instantes.
        </p>
      </div>
    );
  }

  if (!dadosPeriodo) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Indicadores</h2>
          {(nomeEmpresa || cnpj) && (
            <p className="text-xs text-[#747775] tabular-nums mt-0.5">
              {[nomeEmpresa, cnpj ? `CNPJ ${cnpj}` : null].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="rounded-2xl bg-white p-10 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-3">
          <div className="w-12 h-12 rounded-full bg-[var(--m3-surface-low)] text-[var(--m3-primary)] flex items-center justify-center mx-auto">
            <BarChart3 size={22} />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhum indicador disponível ainda</h3>
            <p className="text-xs text-[var(--m3-on-surface-variant)] max-w-md mx-auto leading-relaxed">
              Assim que o escritório anexar as declarações do Simples Nacional, resumos da folha ou notas fiscais da empresa, os dados de faturamento, impostos, evolução mensal e Mini DRE aparecerão aqui.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const impFolhaTotal = Math.round((dadosPeriodo.inssFolha + dadosPeriodo.fgtsFolha + dadosPeriodo.irrfFolha) * 100) / 100;
  const cargaTotal = Math.round((dadosPeriodo.impostosReceitaTotal + impFolhaTotal) * 100) / 100;
  const pctRec = dadosPeriodo.faturamento > 0 ? (dadosPeriodo.impostosReceitaTotal / dadosPeriodo.faturamento) * 100 : 0;
  const pctFolhaSobreFolha = dadosPeriodo.folhaBruta > 0 ? (impFolhaTotal / dadosPeriodo.folhaBruta) * 100 : 0;
  const pctFolhaSobreFat = dadosPeriodo.faturamento > 0 ? (impFolhaTotal / dadosPeriodo.faturamento) * 100 : 0;
  const pctCargaTotal = dadosPeriodo.faturamento > 0 ? (cargaTotal / dadosPeriodo.faturamento) * 100 : 0;

  // ── Cálculo da Mini DRE Gerencial ──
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

  const toggleDre = (key: string) => setDreExpandido(prev => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-5 pb-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Indicadores</h2>
          <p className="text-xs text-[#747775] tabular-nums mt-0.5 truncate">
            {[
              nomeEmpresa,
              cnpj ? `CNPJ ${cnpj}` : null,
              dadosPeriodo.regimeTributario
                ? `${dadosPeriodo.regimeTributario}${dadosPeriodo.anexoSimples ? ` (${dadosPeriodo.anexoSimples})` : ''}`
                : null,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>

        {/* Seletor de Competência */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div
            role="tablist"
            className="inline-flex items-center gap-1 rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-x-auto max-w-full"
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
                  className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap tabular-nums ${
                    ativo
                      ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                      : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
                  }`}
                >
                  {fmtCompCurta(comp)}
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              aria-selected={periodoAtivo === '12m'}
              onClick={() => setPeriodoAtivo('12m')}
              className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap ${
                periodoAtivo === '12m'
                  ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-semibold'
                  : 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)] font-medium'
              }`}
            >
              Acumulado 12m
            </button>
          </div>

          {competenciasExtras.length > 0 && (
            <select
              value={competenciasExtras.includes(periodoAtivo) ? periodoAtivo : ''}
              onChange={e => { if (e.target.value) setPeriodoAtivo(e.target.value); }}
              aria-label="Outras competências"
              className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-[var(--m3-on-surface-variant)] shadow-[0_1px_3px_rgba(15,23,42,0.04)] outline-none cursor-pointer"
            >
              <option value="">Outros meses</option>
              {competenciasExtras.map(c => (
                <option key={c} value={c}>{fmtCompCurta(c)}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Faixa Unificada de KPIs */}
      <section className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
          <div className="p-5">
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
            <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
              {fmtBRL(dadosPeriodo.faturamento)}
            </p>
            <p className="mt-1 text-xs text-[#747775] tabular-nums">
              {dadosPeriodo.rba !== undefined ? `Acumulado no ano: ${fmtBRL(dadosPeriodo.rba)}` : dadosPeriodo.label}
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#747775]">Impostos sobre receita</span>
              <span className="rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--m3-on-primary-container)]">
                {fmtPct(pctRec)}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
              {fmtBRL(dadosPeriodo.impostosReceitaTotal)}
            </p>
            <p className="mt-1 text-xs text-[#747775]">Alíquota efetiva sobre a receita</p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#747775]">Impostos sobre folha</span>
              <span className="rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--m3-on-primary-container)]">
                {fmtPct(pctFolhaSobreFolha)}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
              {fmtBRL(impFolhaTotal)}
            </p>
            <p className="mt-1 text-xs text-[#747775] tabular-nums">
              INSS + FGTS · {fmtPct(pctFolhaSobreFat)} do faturamento
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#747775]">Carga tributária total</span>
              <span className="rounded-full bg-[var(--m3-surface-low)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--m3-on-surface)]">
                {fmtPct(pctCargaTotal)}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--m3-on-surface)] tabular-nums">
              {fmtBRL(cargaTotal)}
            </p>
            <p className="mt-1 text-xs text-[#747775] tabular-nums">
              Receita ({fmtPct(pctRec)}) + Folha ({fmtPct(pctFolhaSobreFat)})
            </p>
          </div>
        </div>
      </section>

      {/* Mini DRE Gerencial */}
      <section className="rounded-2xl bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#eef2f6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Mini DRE gerencial</h3>
            <p className="text-xs text-[#747775]">
              Demonstração consolidada de receitas, impostos, custos, folha e despesas ({dadosPeriodo.label})
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tabular-nums self-start sm:self-auto ${
            resultadoLiquidoDre >= 0
              ? 'bg-[#E6F4EA] text-[#137333]'
              : 'bg-[#FCE8E6] text-[#B3261E]'
          }`}>
            {resultadoLiquidoDre >= 0 ? 'Resultado positivo' : 'Resultado negativo'}: {fmtBRL(resultadoLiquidoDre)}
            {receitaBrutaDre > 0 && ` (${fmtPct(pctSobreReceita(resultadoLiquidoDre), 1)})`}
          </span>
        </div>

        <div className="divide-y divide-[#eef2f6] text-xs">
          {/* (+) Receita Bruta */}
          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="font-semibold text-[var(--m3-on-surface)]">(+) Receita bruta</span>
              {dadosPeriodo.outrasReceitas > 0 && (
                <span className="ml-2 text-[11px] text-[#747775] tabular-nums">
                  (Faturamento {fmtBRL(dadosPeriodo.faturamento)} + Outras {fmtBRL(dadosPeriodo.outrasReceitas)})
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 shrink-0 tabular-nums">
              <span className="text-[#747775] w-14 text-right">100,0%</span>
              <span className="font-semibold text-[var(--m3-on-surface)] w-28 text-right">{fmtBRL(receitaBrutaDre)}</span>
            </div>
          </div>

          {/* (-) Impostos sobre receita e deduções */}
          <div className="px-5 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="text-[var(--m3-on-surface-variant)]">(-) Impostos sobre receita e deduções</span>
              {dadosPeriodo.outrasDeducoes > 0 && (
                <span className="ml-2 text-[11px] text-[#747775] tabular-nums">
                  (Inclui {fmtBRL(dadosPeriodo.outrasDeducoes)} em devoluções/deduções)
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 shrink-0 tabular-nums">
              <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(deducoesDre), 1)}</span>
              <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(deducoesDre)}</span>
            </div>
          </div>

          {/* (=) Receita Líquida */}
          <div className="px-5 py-3 bg-[var(--m3-surface)] flex items-center justify-between gap-4">
            <span className="font-semibold text-[var(--m3-on-surface)]">(=) Receita líquida</span>
            <div className="flex items-center gap-4 shrink-0 tabular-nums">
              <span className="text-[#747775] font-medium w-14 text-right">{fmtPct(pctSobreReceita(receitaLiquidaDre), 1)}</span>
              <span className="font-bold text-[var(--m3-on-surface)] w-28 text-right">{fmtBRL(receitaLiquidaDre)}</span>
            </div>
          </div>

          {/* (-) Custos Diretos (expansível) */}
          <div>
            <button
              type="button"
              onClick={() => custosPorCat.length > 0 && toggleDre('custos')}
              className={`w-full px-5 py-3 flex items-center justify-between gap-4 text-left ${
                custosPorCat.length > 0 ? 'hover:bg-[var(--m3-surface)]/70 cursor-pointer' : 'cursor-default'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[var(--m3-on-surface-variant)]">
                {custosPorCat.length > 0 ? (
                  dreExpandido.custos ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                ) : (
                  <span className="w-3.5" />
                )}
                <span>(-) Custos diretos (CMV / CSP)</span>
                {custosPorCat.length > 0 && (
                  <span className="text-[11px] text-[#747775]">({custosPorCat.length} {custosPorCat.length === 1 ? 'categoria' : 'categorias'})</span>
                )}
              </span>
              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(custosDiretosDre), 1)}</span>
                <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(custosDiretosDre)}</span>
              </div>
            </button>
            {dreExpandido.custos && custosPorCat.length > 0 && (
              <div className="bg-[var(--m3-surface)]/60 px-10 py-2 space-y-1.5 border-t border-[#eef2f6]">
                {custosPorCat.map(cat => (
                  <div key={cat.categoria} className="flex items-center justify-between gap-3 text-[11.5px] tabular-nums">
                    <span className="text-[#5F6368]">
                      {cat.categoria} <span className="text-[#8E9196]">({cat.qtd} {cat.qtd === 1 ? 'item' : 'itens'})</span>
                    </span>
                    <span className="font-medium text-[var(--m3-on-surface)]">{fmtBRL(cat.valor)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* (=) Lucro Bruto */}
          <div className="px-5 py-3 bg-[var(--m3-surface)] flex items-center justify-between gap-4">
            <span className="font-semibold text-[var(--m3-on-surface)]">(=) Lucro bruto</span>
            <div className="flex items-center gap-4 shrink-0 tabular-nums">
              <span className="text-[#747775] font-medium w-14 text-right">{fmtPct(pctSobreReceita(lucroBrutoDre), 1)}</span>
              <span className="font-bold text-[var(--m3-on-surface)] w-28 text-right">{fmtBRL(lucroBrutoDre)}</span>
            </div>
          </div>

          {/* (-) Folha de Pagamento e Encargos */}
          <div>
            <button
              type="button"
              onClick={() => folhaTotalDre > 0 && toggleDre('folha')}
              className={`w-full px-5 py-3 flex items-center justify-between gap-4 text-left ${
                folhaTotalDre > 0 ? 'hover:bg-[var(--m3-surface)]/70 cursor-pointer' : 'cursor-default'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[var(--m3-on-surface-variant)]">
                {folhaTotalDre > 0 ? (
                  dreExpandido.folha ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                ) : (
                  <span className="w-3.5" />
                )}
                <span>(-) Folha de pagamento e encargos</span>
              </span>
              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(folhaTotalDre), 1)}</span>
                <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(folhaTotalDre)}</span>
              </div>
            </button>
            {dreExpandido.folha && folhaTotalDre > 0 && (
              <div className="bg-[var(--m3-surface)]/60 px-10 py-2 space-y-1.5 border-t border-[#eef2f6] text-[11.5px] tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[#5F6368]">Folha bruta (salários + pró-labore)</span>
                  <span className="font-medium text-[var(--m3-on-surface)]">{fmtBRL(dadosPeriodo.folhaBruta)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#5F6368]">Encargos sobre folha (INSS + FGTS{dadosPeriodo.irrfFolha > 0 ? ' + IRRF' : ''})</span>
                  <span className="font-medium text-[var(--m3-on-surface)]">{fmtBRL(impFolhaTotal)}</span>
                </div>
              </div>
            )}
          </div>

          {/* (-) Despesas Operacionais (expansível) */}
          <div>
            <button
              type="button"
              onClick={() => despesasPorCat.length > 0 && toggleDre('despesas')}
              className={`w-full px-5 py-3 flex items-center justify-between gap-4 text-left ${
                despesasPorCat.length > 0 ? 'hover:bg-[var(--m3-surface)]/70 cursor-pointer' : 'cursor-default'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[var(--m3-on-surface-variant)]">
                {despesasPorCat.length > 0 ? (
                  dreExpandido.despesas ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                ) : (
                  <span className="w-3.5" />
                )}
                <span>(-) Despesas operacionais</span>
                {despesasPorCat.length > 0 && (
                  <span className="text-[11px] text-[#747775]">({despesasPorCat.length} {despesasPorCat.length === 1 ? 'categoria' : 'categorias'})</span>
                )}
              </span>
              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                <span className="text-[#747775] w-14 text-right">{fmtPct(pctSobreReceita(despesasOpDre), 1)}</span>
                <span className="font-medium text-[#B3261E] w-28 text-right">- {fmtBRL(despesasOpDre)}</span>
              </div>
            </button>
            {dreExpandido.despesas && despesasPorCat.length > 0 && (
              <div className="bg-[var(--m3-surface)]/60 px-10 py-2 space-y-1.5 border-t border-[#eef2f6]">
                {despesasPorCat.map(cat => (
                  <div key={cat.categoria} className="flex items-center justify-between gap-3 text-[11.5px] tabular-nums">
                    <span className="text-[#5F6368]">
                      {cat.categoria} <span className="text-[#8E9196]">({cat.qtd} {cat.qtd === 1 ? 'item' : 'itens'})</span>
                    </span>
                    <span className="font-medium text-[var(--m3-on-surface)]">{fmtBRL(cat.valor)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* (=) Resultado Operacional Líquido */}
          <div className={`px-5 py-3.5 flex items-center justify-between gap-4 ${
            resultadoLiquidoDre >= 0 ? 'bg-[#E6F4EA]/55' : 'bg-[#FCE8E6]/55'
          }`}>
            <span className="text-sm font-bold text-[var(--m3-on-surface)]">(=) Resultado operacional líquido</span>
            <div className="flex items-center gap-4 shrink-0 tabular-nums">
              <span className={`text-xs font-bold w-14 text-right ${
                resultadoLiquidoDre >= 0 ? 'text-[#137333]' : 'text-[#B3261E]'
              }`}>
                {fmtPct(pctSobreReceita(resultadoLiquidoDre), 1)}
              </span>
              <span className={`text-base font-bold w-28 text-right ${
                resultadoLiquidoDre >= 0 ? 'text-[#137333]' : 'text-[#B3261E]'
              }`}>
                {fmtBRL(resultadoLiquidoDre)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Grid Principal: Evolução 12 Meses + Notas Fiscais & Termômetros */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                Evolução mensal — Faturamento vs Folha de salários
              </h3>
              <p className="text-xs text-[#747775]">
                Passe o mouse ou clique em um mês para ver os valores
              </p>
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
                <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
                  <span className="font-semibold text-[var(--m3-on-surface)]">{fmtCompLonga(pontoFocado.competencia)}</span>
                  <div className="flex flex-wrap items-center gap-4 text-[var(--m3-on-surface-variant)]">
                    <span>
                      Faturamento: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(pontoFocado.faturamento)}</strong>
                    </span>
                    {pontoFocado.folha !== undefined && (
                      <>
                        <span>
                          Folha: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(pontoFocado.folha)}</strong>
                        </span>
                        {pontoFocado.faturamento > 0 && (
                          <span>
                            Folha / Faturamento:{' '}
                            <strong className="text-[var(--m3-on-surface)]">
                              {fmtPct((pontoFocado.folha / pontoFocado.faturamento) * 100, 1)}
                            </strong>
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="w-full overflow-x-auto pb-1">
                <div className="min-w-[460px] h-52 flex items-end justify-between gap-1.5 pt-4 px-1 border-b border-[#eef2f6]">
                  {serieMensal.map(item => {
                    const ativo = pontoFocado?.competencia === item.competencia;
                    const hFat = Math.max(6, Math.round(((item.faturamento || 0) / maxSerie) * 160));
                    const hFolha = item.folha && item.folha > 0
                      ? Math.max(5, Math.round((item.folha / maxSerie) * 160))
                      : 0;
                    return (
                      <button
                        key={item.competencia}
                        type="button"
                        onMouseEnter={() => setMesFocado(item.competencia)}
                        onClick={() => setMesFocado(item.competencia)}
                        className={`flex-1 flex flex-col items-center justify-end gap-1.5 rounded-t-xl px-1 py-1 transition-colors cursor-pointer ${
                          ativo ? 'bg-[var(--m3-surface-low)]' : 'hover:bg-[var(--m3-surface)]'
                        }`}
                      >
                        <div className="w-full flex items-end justify-center gap-1 h-[165px]">
                          <div
                            className="w-3 sm:w-3.5 rounded-t-md bg-[var(--m3-primary)] transition-all duration-300"
                            style={{ height: `${hFat}px`, opacity: ativo ? 1 : 0.72 }}
                          />
                          {hFolha > 0 && (
                            <div
                              className="w-2 sm:w-2.5 rounded-t-md bg-[#137333] transition-all duration-300"
                              style={{ height: `${hFolha}px`, opacity: ativo ? 1 : 0.7 }}
                            />
                          )}
                        </div>
                        <span className={`text-[11px] tabular-nums whitespace-nowrap ${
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
                  <p className="mt-0.5 text-sm font-bold text-[var(--m3-on-surface)] tabular-nums">
                    {fmtBRL(mediaMensal12m)}
                  </p>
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
            <div className="py-12 text-center text-xs text-[#747775]">
              Histórico mensal ainda sem lançamentos suficientes para o gráfico.
            </div>
          )}
        </section>

        {/* Coluna Direita: Notas Fiscais (Emitidas + Entradas) + Termômetros */}
        <div className="lg:col-span-4 space-y-5">
          <section className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Notas fiscais do período</h3>
                <p className="text-xs text-[#747775]">NF-e de saída, NFS-e prestadas e entradas</p>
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
                  <div className="flex items-center justify-between text-xs text-[#747775] tabular-nums">
                    <span>
                      Ticket médio: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(ticketMedio)}</strong>
                    </span>
                    <span>{pctServNotas}% serviços · {pctProdNotas}% saídas</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-4 text-center space-y-1">
                <Receipt size={16} className="mx-auto text-[#747775]" />
                <p className="text-xs font-medium text-[var(--m3-on-surface)]">Sem notas emitidas importadas</p>
              </div>
            )}

            {dadosPeriodo.temDadosNotasEntrada && (
              <div className="pt-3 border-t border-[#eef2f6] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--m3-on-surface)]">Notas de entrada (compras / tomadas)</span>
                  <span className="text-[#747775] tabular-nums font-medium">
                    {totalNotasEntrada.toLocaleString('pt-BR')} {totalNotasEntrada === 1 ? 'nota' : 'notas'}
                  </span>
                </div>
                <div className="grid grid-cols-2 divide-x divide-[#eef2f6] rounded-xl bg-[var(--m3-surface-low)] p-3 text-xs">
                  <div className="pr-3 space-y-0.5">
                    <span className="text-[#747775] block">NF-e (Entradas)</span>
                    <p className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums">
                      {dadosPeriodo.nfeEntradaQuantidade.toLocaleString('pt-BR')}
                    </p>
                    <span className="text-[#747775] tabular-nums block">{fmtBRL(dadosPeriodo.nfeEntradaValor)}</span>
                  </div>
                  <div className="pl-3 space-y-0.5">
                    <span className="text-[#747775] block">NFS-e (Tomadas)</span>
                    <p className="text-base font-bold text-[var(--m3-on-surface)] tabular-nums">
                      {dadosPeriodo.nfseEntradaQuantidade.toLocaleString('pt-BR')}
                    </p>
                    <span className="text-[#747775] tabular-nums block">{fmtBRL(dadosPeriodo.nfseEntradaValor)}</span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Termômetros Fiscais */}
          {mostrarTermometros && (
            <section className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Termômetros fiscais</h3>
                <TrendingUp size={15} className="text-[#747775]" />
              </div>

              {dadosPeriodo.fatorR !== undefined && (
                <div className={`space-y-2 ${dadosPeriodo.rbt12 !== undefined ? 'pb-4 border-b border-[#eef2f6]' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--m3-on-surface)]">Fator R (Simples Nacional)</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                      dadosPeriodo.fatorR >= 28 ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#FEF7E0] text-[#B06000]'
                    }`}>
                      {fmtPct(dadosPeriodo.fatorR, 1)}
                      {dadosPeriodo.anexoSimples ? ` · ${dadosPeriodo.anexoSimples}` : ''}
                    </span>
                  </div>
                  <div className="relative h-2.5 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (dadosPeriodo.fatorR / 50) * 100)}%`,
                        background: dadosPeriodo.fatorR >= 28 ? '#137333' : '#E37400',
                      }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#1F1F1F]"
                      style={{ left: '56%' }}
                      title="Mínimo de 28% para Anexo III"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#747775] tabular-nums">
                    <span>
                      {dadosPeriodo.folha12m !== undefined ? (
                        <>Folha 12m: <strong className="text-[var(--m3-on-surface)]">{fmtBRL(dadosPeriodo.folha12m)}</strong></>
                      ) : 'Referência 12 meses'}
                    </span>
                    <span>Meta: ≥ 28%</span>
                  </div>
                  <p className="text-xs text-[#747775] leading-relaxed">
                    {dadosPeriodo.fatorR >= 28
                      ? `Acima dos 28% mínimos (+${(dadosPeriodo.fatorR - 28).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p. de folga). Mantém tributação reduzida no Anexo III.`
                      : `Abaixo dos 28% mínimos (${(28 - dadosPeriodo.fatorR).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p. para atingir o Anexo III).`}
                  </p>
                </div>
              )}

              {dadosPeriodo.rbt12 !== undefined && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--m3-on-surface)]">Limite Simples (RBT12)</span>
                    <span className={`text-xs font-bold tabular-nums ${
                      pctLimiteSimples >= 80 ? 'text-[#B3261E]' : 'text-[var(--m3-primary)]'
                    }`}>
                      {fmtPct(pctLimiteSimples, 1)} do teto
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, pctLimiteSimples)}%`,
                        background: pctLimiteSimples >= 80 ? '#B3261E' : 'var(--m3-primary)',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#747775] tabular-nums">
                    <span>{fmtBRL(dadosPeriodo.rbt12)}</span>
                    <span>Teto: R$ {(dadosPeriodo.limiteSimples / 1_000_000).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}M</span>
                  </div>
                  <p className="text-xs text-[#747775] tabular-nums">
                    Sublimite ISS/ICMS (R$ {(dadosPeriodo.sublimiteSimples / 1_000_000).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}M):{' '}
                    <strong className="text-[var(--m3-on-surface)]">{fmtPct(pctSublimite, 1)} utilizado</strong>
                    {pctSublimite < 80 ? ' · Faixa segura.' : ' · Atenção ao sublimite.'}
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Grid Inferior: Composição dos Impostos sobre Receita + Resumo da Folha */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                Composição dos impostos sobre receita
              </h3>
              <p className="text-xs text-[#747775]">Participação por tributo e peso sobre o faturamento</p>
            </div>
            <span className="text-sm font-bold text-[var(--m3-on-surface)] tabular-nums shrink-0">
              {fmtBRL(dadosPeriodo.impostosReceitaTotal)}
            </span>
          </div>

          {dadosPeriodo.impostosReceitaItens.length > 0 ? (
            <div className="space-y-3">
              {dadosPeriodo.impostosReceitaItens.map((item, idx) => {
                const share = dadosPeriodo.impostosReceitaTotal > 0
                  ? (item.valor / dadosPeriodo.impostosReceitaTotal) * 100
                  : 0;
                const pctFat = dadosPeriodo.faturamento > 0
                  ? (item.valor / dadosPeriodo.faturamento) * 100
                  : 0;
                return (
                  <div key={item.nome} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--m3-on-surface)]">{item.nome}</span>
                      <span className="tabular-nums text-right">
                        <strong className="text-[var(--m3-on-surface)]">{fmtBRL(item.valor)}</strong>
                        <span className="text-[#747775] ml-1.5">
                          ({share.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                          {dadosPeriodo.faturamento > 0 ? ` · ${fmtPct(pctFat)} fat.` : ''})
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, share)}%`,
                          background: CORES_GRAFICO[idx % CORES_GRAFICO.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-6 text-center space-y-1">
              <FileText size={18} className="mx-auto text-[#747775]" />
              <p className="text-xs text-[#747775]">
                Detalhamento por tributo ainda não disponível nesta competência.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                Resumo da folha e impostos sobre folha
              </h3>
              <p className="text-xs text-[#747775]">Salários, pró-labore e encargos trabalhistas</p>
            </div>
            {colabParts.length > 0 && (
              <span className="rounded-full bg-[var(--m3-primary-container)] px-2.5 py-0.5 text-xs font-semibold text-[var(--m3-on-primary-container)] tabular-nums shrink-0">
                {colabParts.join(' · ')}
              </span>
            )}
          </div>

          {dadosPeriodo.temDadosFolha ? (
            <>
              <div className="grid grid-cols-3 divide-x divide-[#eef2f6] rounded-xl bg-[var(--m3-surface-low)] p-3 text-xs">
                <div className="pr-2">
                  <span className="text-[#747775] block">Folha bruta</span>
                  <strong className="mt-0.5 block text-sm text-[var(--m3-on-surface)] tabular-nums">
                    {fmtBRL(dadosPeriodo.folhaBruta)}
                  </strong>
                </div>
                <div className="px-2">
                  <span className="text-[#747775] block">Folha líquida</span>
                  <strong className="mt-0.5 block text-sm text-[var(--m3-on-surface)] tabular-nums">
                    {fmtBRL(dadosPeriodo.folhaLiquida)}
                  </strong>
                </div>
                <div className="pl-2">
                  <span className="text-[#747775] block">Encargos / Folha</span>
                  <strong className="mt-0.5 block text-sm text-[var(--m3-primary)] tabular-nums">
                    {fmtPct(pctFolhaSobreFolha)}
                  </strong>
                </div>
              </div>

              {itensFolhaBarras.length > 0 && (
                <div className="space-y-3">
                  {itensFolhaBarras.map(item => {
                    const base = dadosPeriodo.folhaBruta > 0 ? dadosPeriodo.folhaBruta : Math.max(impFolhaTotal, 1);
                    const pct = (item.valor / base) * 100;
                    return (
                      <div key={item.nome} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[var(--m3-on-surface)]">{item.nome}</span>
                          <span className="tabular-nums text-right">
                            <strong className="text-[var(--m3-on-surface)]">{fmtBRL(item.valor)}</strong>
                            {dadosPeriodo.folhaBruta > 0 && (
                              <span className="text-[#747775] ml-1.5">({fmtPct(pct)} da folha)</span>
                            )}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--m3-surface-low)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(100, pct)}%`, background: item.cor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl bg-[var(--m3-surface-low)] px-4 py-6 text-center space-y-1">
              <FileText size={18} className="mx-auto text-[#747775]" />
              <p className="text-xs text-[#747775]">
                Resumo da folha e encargos ainda não disponíveis nesta competência.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
