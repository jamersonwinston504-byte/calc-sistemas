import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  BarChart3,
  Check,
  Edit3,
  FileText,
  Loader2,
  Receipt,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { db } from '../services/firebase';
import type {
  Cliente,
  IndicadorEmpresaMensal,
  SerieMensalIndicador,
  TributoReceitaItem,
} from '../types';
import {
  processarArquivosParaIndicadores,
  salvarIndicadorManual,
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
  const [mesFocado, setMesFocado] = useState<string>('');
  const [importando, setImportando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [editandoManual, setEditandoManual] = useState(false);
  const [salvandoManual, setSalvandoManual] = useState(false);
  const [formManual, setFormManual] = useState<FormManualState>(() =>
    criarFormDeRegistro(undefined, new Date().toISOString().slice(0, 7)),
  );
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

  const abrirEdicaoManual = () => {
    const compRef = (periodoAtivo && periodoAtivo !== '12m' ? periodoAtivo : registros[0]?.competencia)
      || new Date().toISOString().slice(0, 7);
    const regRef = registros.find(r => r.competencia === compRef);
    setFormManual(criarFormDeRegistro(regRef, compRef));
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
        lancarErro: true,
      });

      if (res.competenciasAtualizadas.length === 0) {
        toast.error('Nenhum dado reconhecido nesses arquivos. Envie PGDAS-D, DAS, Resumo da Folha ou XML/ZIP/planilha/PDF de NF-e e NFS-e.');
      } else {
        const compLabel = res.competenciasAtualizadas.map(fmtCompCurta).join(', ');
        toast.success(`Indicadores atualizados (${compLabel}) via ${res.fontes.join(', ')}.`);
        setPeriodoAtivo(res.competenciasAtualizadas[res.competenciasAtualizadas.length - 1]);
      }
    } catch (err: any) {
      console.error('Erro ao importar arquivos de indicadores:', err);
      if (err?.code === 'permission-denied') {
        toast.error('Permissão pendente no Firestore. Publique as regras (firestore.rules) para gravar indicadores.');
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
        temDadosNotas: nfseQuantidade > 0 || nfeQuantidade > 0 || nfseValor > 0 || nfeValor > 0,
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
    const folhaBruta = reg.folhaBruta || 0;
    const inssFolha = reg.inssFolha || 0;
    const fgtsFolha = reg.fgtsFolha || 0;

    return {
      label: fmtCompLonga(reg.competencia),
      faturamento,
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
      temDadosNotas: nfseQtd > 0 || nfeQtd > 0 || nfseVal > 0 || nfeVal > 0,
      temDadosFolha: folhaBruta > 0 || inssFolha > 0 || fgtsFolha > 0,
    };
  }, [registros, periodoAtivo, serieMensal, cliente.regime_tributario]);

  const competenciasPills = useMemo(() => registros.slice(0, 3).map(r => r.competencia).reverse(), [registros]);
  const competenciasExtras = useMemo(() => registros.slice(3).map(r => r.competencia), [registros]);

  const inputCls = 'w-full rounded-xl bg-[var(--m3-surface-low)] border border-transparent px-3 py-2 text-xs font-medium text-[var(--m3-on-surface)] tabular-nums outline-none focus:bg-white focus:border-[var(--m3-primary)]/40 focus:ring-2 focus:ring-[var(--m3-primary)]/15 transition-all';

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

      {/* Barra superior: períodos + ações do contador */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
                    className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap tabular-nums ${
                      ativo
                        ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] font-medium'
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
                    ? 'bg-white text-[var(--m3-primary)] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] font-medium'
                }`}
              >
                Acumulado 12m
              </button>
            </div>
          )}

          {competenciasExtras.length > 0 && (
            <select
              value={competenciasExtras.includes(periodoAtivo) ? periodoAtivo : ''}
              onChange={e => { if (e.target.value) setPeriodoAtivo(e.target.value); }}
              className="rounded-full bg-[var(--m3-surface-low)] px-3.5 py-1.5 text-xs font-medium text-[var(--m3-on-surface-variant)] outline-none cursor-pointer"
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
            {importando ? 'Lendo arquivos...' : 'Importar arquivos (PDF, XML, ZIP, Excel)'}
          </button>
          <button
            type="button"
            onClick={() => (editandoManual ? setEditandoManual(false) : abrirEdicaoManual())}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-surface-low)] hover:bg-[#e5eaf2] text-[var(--m3-on-surface)] px-4 py-2 text-xs font-semibold transition-all cursor-pointer"
          >
            {editandoManual ? <X size={14} /> : <Edit3 size={14} />}
            {editandoManual ? 'Fechar edição' : 'Editar / lançar manual'}
          </button>
        </div>
      </div>

      {/* Formulário de edição manual inline */}
      {editandoManual && (
        <form
          onSubmit={handleSalvarManual}
          className="rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] ring-1 ring-[#eef2f6] space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#eef2f6]">
            <div>
              <h4 className="text-sm font-semibold text-[var(--m3-on-surface)]">
                Lançar ou ajustar indicadores manualmente
              </h4>
              <p className="text-xs text-[#747775]">
                Os valores salvos ficam imediatamente visíveis na aba Indicadores do Portal do Cliente.
              </p>
            </div>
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
                  if (regExistente) {
                    setFormManual(criarFormDeRegistro(regExistente, novaComp));
                  } else {
                    setFormManual(prev => ({ ...prev, competencia: novaComp }));
                  }
                }}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Faturamento bruto (R$)</label>
              <input
                type="text"
                value={formManual.faturamentoBruto}
                onChange={e => setFormManual(p => ({ ...p, faturamentoBruto: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Impostos s/ receita (R$)</label>
              <input
                type="text"
                value={formManual.impostosReceitaTotal}
                onChange={e => setFormManual(p => ({ ...p, impostosReceitaTotal: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Fator R (%)</label>
              <input
                type="text"
                value={formManual.fatorR}
                onChange={e => setFormManual(p => ({ ...p, fatorR: e.target.value }))}
                placeholder="Ex.: 31,0"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NFS-e Serviços (qtd)</label>
              <input
                type="text"
                inputMode="numeric"
                value={formManual.nfseQuantidade}
                onChange={e => setFormManual(p => ({ ...p, nfseQuantidade: e.target.value }))}
                placeholder="0"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NFS-e Serviços (R$)</label>
              <input
                type="text"
                value={formManual.nfseValor}
                onChange={e => setFormManual(p => ({ ...p, nfseValor: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NF-e Saídas (qtd)</label>
              <input
                type="text"
                inputMode="numeric"
                value={formManual.nfeQuantidade}
                onChange={e => setFormManual(p => ({ ...p, nfeQuantidade: e.target.value }))}
                placeholder="0"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">NF-e Saídas (R$)</label>
              <input
                type="text"
                value={formManual.nfeValor}
                onChange={e => setFormManual(p => ({ ...p, nfeValor: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Folha bruta (R$)</label>
              <input
                type="text"
                value={formManual.folhaBruta}
                onChange={e => setFormManual(p => ({ ...p, folhaBruta: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Folha líquida (R$)</label>
              <input
                type="text"
                value={formManual.folhaLiquida}
                onChange={e => setFormManual(p => ({ ...p, folhaLiquida: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Pró-labore (R$)</label>
              <input
                type="text"
                value={formManual.proLabore}
                onChange={e => setFormManual(p => ({ ...p, proLabore: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">INSS folha (R$)</label>
              <input
                type="text"
                value={formManual.inssFolha}
                onChange={e => setFormManual(p => ({ ...p, inssFolha: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">FGTS (R$)</label>
              <input
                type="text"
                value={formManual.fgtsFolha}
                onChange={e => setFormManual(p => ({ ...p, fgtsFolha: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Empregados (qtd)</label>
              <input
                type="text"
                inputMode="numeric"
                value={formManual.qtdEmpregados}
                onChange={e => setFormManual(p => ({ ...p, qtdEmpregados: e.target.value }))}
                placeholder="0"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Sócios (qtd)</label>
              <input
                type="text"
                inputMode="numeric"
                value={formManual.qtdSocios}
                onChange={e => setFormManual(p => ({ ...p, qtdSocios: e.target.value }))}
                placeholder="0"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">RBT12 acumulado (R$)</label>
              <input
                type="text"
                value={formManual.rbt12}
                onChange={e => setFormManual(p => ({ ...p, rbt12: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5F6368] mb-1">Acumulado ano RBA (R$)</label>
              <input
                type="text"
                value={formManual.rba}
                onChange={e => setFormManual(p => ({ ...p, rba: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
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
              Arraste aqui ou clique para importar PGDAS-D, DAS, Resumo da Folha ou arquivos XML / ZIP / Excel / PDF de NF-e e NFS-e. Os indicadores também são atualizados ao anexar obrigações no sistema.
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

          const totalNotas = dadosPeriodo.nfseQuantidade + dadosPeriodo.nfeQuantidade;
          const totalValorNotas = dadosPeriodo.nfseValor + dadosPeriodo.nfeValor;
          const ticketMedio = totalNotas > 0 ? totalValorNotas / totalNotas : 0;
          const pctServNotas = totalNotas > 0 ? Math.round((dadosPeriodo.nfseQuantidade / totalNotas) * 100) : 0;
          const pctProdNotas = totalNotas > 0 ? 100 - pctServNotas : 0;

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
            <div className="space-y-5">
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
                  {/* Notas Fiscais */}
                  <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] ring-1 ring-[#eef2f6] space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Notas fiscais emitidas</h3>
                        <p className="text-[11px] text-[#747775]">NF-e de saída e NFS-e de serviço prestado</p>
                      </div>
                      <span className="rounded-full bg-[var(--m3-primary-container)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--m3-on-primary-container)] shrink-0">
                        {totalNotas.toLocaleString('pt-BR')} {totalNotas === 1 ? 'nota' : 'notas'}
                      </span>
                    </div>

                    {dadosPeriodo.temDadosNotas ? (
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
                        className="w-full rounded-xl bg-[var(--m3-surface-low)] hover:bg-[var(--m3-primary-container)]/35 px-3 py-4 text-center space-y-1 transition-colors cursor-pointer"
                      >
                        <Receipt size={16} className="mx-auto text-[var(--m3-primary)]" />
                        <p className="text-xs font-medium text-[var(--m3-on-surface)]">Importar notas desta competência</p>
                        <p className="text-[11px] text-[#747775]">XML, ZIP, Excel/CSV ou relatório PDF</p>
                      </button>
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
