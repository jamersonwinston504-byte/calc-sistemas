import { useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Download, FileCheck2, FileSearch, FileSpreadsheet, FileText, Info,
  Loader2, Scale, ShieldCheck, Upload, XCircle,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import PageHelp from '../components/PageHelp';
import {
  calculateIcmsStAudit, ICMS_ST_BUSINESS_SEGMENTS, parseIcmsStXmlFiles, parseSefazStReport,
  type IcmsStAuditDocument, type SefazStReport,
} from '../services/auditoriaIcmsStService';
import { exportIcmsStAuditExcel, exportIcmsStAuditPdf } from '../services/auditoriaIcmsStExportService';

const currency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numberValue = (value: string) => Number.parseFloat(value.replace(',', '.')) || 0;
type ConfrontationModality = 'icms-st' | 'antecipado' | 'difal' | 'nao-identificada';
type ModalityAmounts = Record<ConfrontationModality, { icms: number; fecoep: number }>;

const emptyModalityAmounts = (): ModalityAmounts => ({
  'icms-st': { icms: 0, fecoep: 0 },
  antecipado: { icms: 0, fecoep: 0 },
  difal: { icms: 0, fecoep: 0 },
  'nao-identificada': { icms: 0, fecoep: 0 },
});

const resultModality = (modalidade: string): ConfrontationModality => {
  if (modalidade === 'icms-st' || modalidade === 'antecipado') return modalidade;
  if (modalidade.startsWith('difal-')) return 'difal';
  return 'nao-identificada';
};

const mergeSefazReports = (reports: SefazStReport[]): SefazStReport | null => {
  if (!reports.length) return null;
  const first = reports[0];
  return {
    arquivo: reports.map(report => report.arquivo).join(' + '),
    responsavel: reports.find(report => report.responsavel && report.responsavel !== 'Não identificado')?.responsavel || first.responsavel,
    documento: reports.find(report => report.documento)?.documento || first.documento,
    competencia: [...new Set(reports.map(report => report.competencia).filter(value => value && value !== 'Não identificada'))].join(' + ') || 'Não identificada',
    totalIcms: reports.reduce((total, report) => total + report.totalIcms, 0),
    totalFecoep: reports.reduce((total, report) => total + report.totalFecoep, 0),
    totalGeral: reports.reduce((total, report) => total + report.totalGeral, 0),
    totalCobrancas: reports.reduce((total, report) => total + (report.totalCobrancas || report.cobrancas.length), 0),
    cobrancas: reports.flatMap(report => report.cobrancas),
    textoExtraido: reports.map(report => report.textoExtraido).join('\n\n'),
  };
};

function UploadCard({
  title, description, accept, multiple, fileLabel, loading, onFiles,
}: {
  title: string;
  description: string;
  accept: string;
  multiple?: boolean;
  fileLabel?: string;
  loading?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <label className="group flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-5 py-6 text-center transition hover:border-blue-400 hover:bg-blue-50/30">
      <input type="file" accept={accept} multiple={multiple} className="hidden" onChange={event => {
        const files = Array.from(event.target.files || []);
        if (files.length) onFiles(files);
        event.target.value = '';
      }} />
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition group-hover:border-blue-200 group-hover:bg-blue-50 group-hover:text-blue-600">
        {loading ? <Loader2 size={21} className="animate-spin" /> : fileLabel ? <FileCheck2 size={21} /> : <Upload size={21} />}
      </div>
      <p className="mt-3 text-sm font-bold text-slate-800">{title}</p>
      <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">{fileLabel || description}</p>
    </label>
  );
}

export default function AuditoriaIcmsStAlagoas() {
  const [documents, setDocuments] = useState<IcmsStAuditDocument[]>([]);
  const [sefazReports, setSefazReports] = useState<SefazStReport[]>([]);
  const [loadingXml, setLoadingXml] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [mvaOriginal, setMvaOriginal] = useState(0);
  const [aliquotaInterestadual, setAliquotaInterestadual] = useState(12);
  const [aliquotaInterna, setAliquotaInterna] = useState(20.5);
  const [aliquotaFecoep, setAliquotaFecoep] = useState(1);
  const [remetenteSimples, setRemetenteSimples] = useState(false);
  const [finalidadeEntrada, setFinalidadeEntrada] = useState<'auto' | 'revenda' | 'uso-consumo' | 'ativo-imobilizado' | 'industrializacao'>('auto');
  const [reducaoBaseAntecipado, setReducaoBaseAntecipado] = useState(0);
  const [diferimentoAtivoAtacadista, setDiferimentoAtivoAtacadista] = useState(false);
  const [segmentoEmpresa, setSegmentoEmpresa] = useState('');
  const [usarMva2, setUsarMva2] = useState(true);
  const [modalidadeFiltro, setModalidadeFiltro] = useState<'todos' | 'icms-st' | 'antecipado' | 'difal'>('todos');
  const [mvaOverrides, setMvaOverrides] = useState<Record<string, number>>({});

  const items = useMemo(() => documents.flatMap(document => document.itens), [documents]);
  const sefazReport = useMemo(() => mergeSefazReports(sefazReports), [sefazReports]);
  const results = useMemo(() => calculateIcmsStAudit(items, {
    mvaOriginal,
    aliquotaInterestadual,
    aliquotaInterna,
    aliquotaFecoep,
    remetenteSimples,
    finalidadeEntrada,
    reducaoBaseAntecipado,
    diferimentoAtivoAtacadista,
    segmentoEmpresa,
    usarMva2,
    mvaOverrides,
  }), [aliquotaFecoep, aliquotaInterestadual, aliquotaInterna, diferimentoAtivoAtacadista, finalidadeEntrada, items, mvaOriginal, mvaOverrides, reducaoBaseAntecipado, remetenteSimples, segmentoEmpresa, usarMva2]);

  const totals = useMemo(() => results.reduce((acc, item) => ({
    icms: acc.icms + item.icmsModalidadeCalculado,
    fecoep: acc.fecoep + item.fecoepModalidadeCalculado,
    xml: acc.xml + item.valorXmlModalidade,
    st: acc.st + (item.modalidade === 'icms-st' ? item.totalModalidadeCalculado : 0),
    antecipado: acc.antecipado + (item.modalidade === 'antecipado' ? item.totalModalidadeCalculado : 0),
    difal: acc.difal + (item.modalidade.startsWith('difal-') ? item.totalModalidadeCalculado : 0),
    diferido: acc.diferido + item.valorDiferido,
    pending: acc.pending + (item.modalidade === 'revisar' ? 1 : 0),
  }), { icms: 0, fecoep: 0, xml: 0, st: 0, antecipado: 0, difal: 0, diferido: 0, pending: 0 }), [results]);
  const calculatedTotal = totals.icms + totals.fecoep;
  const sefazDifference = sefazReport ? calculatedTotal - sefazReport.totalGeral : 0;
  const noteConfrontations = useMemo(() => {
    const notes = new Map<string, {
      numero: string; chave: string; emissao: string; emitente: string; emitenteDocumento: string; emitenteIe: string; uf: string;
      destinatario: string; destinatarioDocumento: string; destinatarioIe: string;
      base: number; baseTotal: number; baseSt: number; aliquotaInterestadual: number;
      calculatedIcms: number; calculatedFecoep: number; sefazIcms: number; sefazFecoep: number;
      matched: boolean; items: number; stItems: number; outsideItems: number; pending: number;
      calculatedByModality: ModalityAmounts; sefazByModality: ModalityAmounts;
      matchedModalities: Set<ConfrontationModality>; pendingByModality: Record<ConfrontationModality, number>;
    }>();
    const normalizeNote = (value: string) => value.replace(/^0+/, '') || '0';

    results.forEach(item => {
      const key = normalizeNote(item.numeroNota);
      const note = notes.get(key) || {
        numero: item.numeroNota, chave: item.chave, emissao: item.dataEmissao, emitente: item.emitente,
        emitenteDocumento: item.emitenteDocumento, emitenteIe: item.emitenteIe, uf: item.emitenteUf,
        destinatario: item.destinatario, destinatarioDocumento: item.destinatarioDocumento, destinatarioIe: item.destinatarioIe,
        base: 0, baseTotal: 0, baseSt: 0, aliquotaInterestadual: item.aliquotaInterestadualAplicada,
        calculatedIcms: 0, calculatedFecoep: 0, sefazIcms: 0, sefazFecoep: 0,
        matched: false, items: 0, stItems: 0, outsideItems: 0, pending: 0,
        calculatedByModality: emptyModalityAmounts(), sefazByModality: emptyModalityAmounts(),
        matchedModalities: new Set<ConfrontationModality>(),
        pendingByModality: { 'icms-st': 0, antecipado: 0, difal: 0, 'nao-identificada': 0 },
      };
      note.baseTotal += item.baseOperacao;
      if (item.modalidade === 'icms-st') {
        note.baseSt += item.baseCalculoModalidade;
        note.stItems += 1;
      } else if (item.modalidade !== 'revisar') note.outsideItems += 1;
      note.calculatedIcms += item.icmsModalidadeCalculado;
      note.calculatedFecoep += item.fecoepModalidadeCalculado;
      const modality = resultModality(item.modalidade);
      note.calculatedByModality[modality].icms += item.icmsModalidadeCalculado;
      note.calculatedByModality[modality].fecoep += item.fecoepModalidadeCalculado;
      note.items += 1;
      note.pending += item.modalidade === 'revisar' ? 1 : 0;
      note.pendingByModality[modality] += item.modalidade === 'revisar' ? 1 : 0;
      notes.set(key, note);
    });

    const chargesByNote = new Map<string, NonNullable<SefazStReport['cobrancas']>>();
    sefazReport?.cobrancas.forEach(charge => {
      const key = normalizeNote(charge.numeroNota);
      chargesByNote.set(key, [...(chargesByNote.get(key) || []), charge]);
    });

    chargesByNote.forEach((charges, key) => {
      const note = notes.get(key);
      if (!note) return;
      const reportedModalities = [...new Set(charges.map(charge => charge.modalidade).filter(modality => modality !== 'nao-identificada'))];
      const calculatedModalities = (['icms-st', 'antecipado', 'difal'] as ConfrontationModality[])
        .filter(modality => note.calculatedByModality[modality].icms + note.calculatedByModality[modality].fecoep > 0);
      charges.forEach(charge => {
        const inferredModality: ConfrontationModality = charge.modalidade !== 'nao-identificada'
          ? charge.modalidade
          : reportedModalities.length === 1
            ? reportedModalities[0]
            : calculatedModalities.length === 1
              ? calculatedModalities[0]
              : 'nao-identificada';
        note.matched = true;
        note.matchedModalities.add(inferredModality);
        if (charge.componente === 'fecoep') {
          note.sefazFecoep += charge.valor;
          note.sefazByModality[inferredModality].fecoep += charge.valor;
        } else {
          note.sefazIcms += charge.valor;
          note.sefazByModality[inferredModality].icms += charge.valor;
        }
      });
    });

    return [...notes.values()]
      .map(note => ({ ...note, base: note.baseSt || note.baseTotal }))
      .sort((a, b) => Number(a.numero) - Number(b.numero));
  }, [results, sefazReport]);
  const matchedNotes = noteConfrontations.filter(note => note.matched).length;
  const reconciledResults = useMemo(() => {
    const notes = new Map(noteConfrontations.map(note => [note.numero.replace(/^0+/, '') || '0', note]));
    return results.map(item => {
      const note = notes.get(item.numeroNota.replace(/^0+/, '') || '0');
      if (!note?.matched) return item;
      const noteDifference = note.calculatedIcms + note.calculatedFecoep - note.sefazIcms - note.sefazFecoep;
      if (note.pending === 0 && Math.abs(noteDifference) <= 0.05) {
        return {
          ...item,
          recomendacao: 'Cobrança total da SEFAZ conferente com o cálculo da NF-e. Os relatórios estaduais podem distribuir os valores em modalidades diferentes.',
        };
      }
      const modality = resultModality(item.modalidade);
      if (modality === 'nao-identificada' || note.pendingByModality[modality] > 0 || !note.matchedModalities.has(modality)) return item;
      const calculated = note.calculatedByModality[modality];
      const reported = note.sefazByModality[modality];
      const difference = calculated.icms + calculated.fecoep - reported.icms - reported.fecoep;
      if (Math.abs(difference) > 0.05) return item;
      return {
        ...item,
        recomendacao: `${item.modalidadeLabel} conferente no total da NF-e segundo a cobrança da SEFAZ. O relatório estadual não distribui o valor por item.`,
      };
    });
  }, [noteConfrontations, results]);
  const filteredResults = useMemo(() => reconciledResults.filter(item => {
    if (modalidadeFiltro === 'todos') return true;
    if (modalidadeFiltro === 'difal') return item.modalidade.startsWith('difal-');
    return item.modalidade === modalidadeFiltro;
  }), [modalidadeFiltro, reconciledResults]);

  const exportData = () => ({
    report: sefazReport,
    notes: noteConfrontations,
    items: reconciledResults,
    totals: {
      icms: totals.icms,
      fecoep: totals.fecoep,
      calculated: calculatedTotal,
      sefaz: sefazReport?.totalGeral || 0,
      difference: sefazReport ? sefazDifference : 0,
      deferred: totals.diferido,
    },
    parameters: {
      aliquotaInterna,
      aliquotaFecoep,
      reducaoBaseAntecipado,
      segmentoEmpresa: ICMS_ST_BUSINESS_SEGMENTS.find(segment => segment.value === segmentoEmpresa)?.label || '',
      diferimentoAtivoAtacadista,
      usarMva2,
    },
  });

  const exportPdf = async () => {
    if (!results.length) return toast.error('Carregue os XMLs antes de exportar o relatório.');
    await exportIcmsStAuditPdf(exportData());
    toast.success('Relatório PDF gerado.');
  };

  const exportExcel = async () => {
    if (!results.length) return toast.error('Carregue os XMLs antes de exportar o relatório.');
    await exportIcmsStAuditExcel(exportData());
    toast.success('Planilha Excel gerada.');
  };

  const clearAudit = () => {
    setDocuments([]);
    setSefazReports([]);
    setMvaOriginal(0);
    setAliquotaInterestadual(12);
    setAliquotaInterna(20.5);
    setAliquotaFecoep(1);
    setRemetenteSimples(false);
    setFinalidadeEntrada('auto');
    setReducaoBaseAntecipado(0);
    setDiferimentoAtivoAtacadista(false);
    setSegmentoEmpresa('');
    setUsarMva2(true);
    setModalidadeFiltro('todos');
    setMvaOverrides({});
    toast.success('Auditoria limpa. Você já pode iniciar um novo cálculo.');
  };

  const loadXml = async (files: File[]) => {
    setLoadingXml(true);
    try {
      const { documents: parsed, errors } = await parseIcmsStXmlFiles(files.filter(file => /\.xml$/i.test(file.name)));
      setDocuments(current => {
        const map = new Map(current.map(item => [item.id, item]));
        parsed.forEach(item => map.set(item.id, item));
        return [...map.values()];
      });
      errors.forEach(error => toast.error(error));
      if (parsed.length) toast.success(`${parsed.length} XML(s) carregado(s).`);
    } finally {
      setLoadingXml(false);
    }
  };

  const loadReport = async (files: File[]) => {
    const pdfs = files.filter(file => /\.pdf$/i.test(file.name));
    if (!pdfs.length) return;
    setLoadingReport(true);
    try {
      const settled = await Promise.allSettled(pdfs.map(file => parseSefazStReport(file)));
      const parsed = settled.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
      const errors = settled.flatMap(result => result.status === 'rejected'
        ? [result.reason instanceof Error ? result.reason.message : 'Não foi possível interpretar o relatório.']
        : []);
      if (parsed.length) {
        setSefazReports(current => {
          const map = new Map(current.map(report => [report.arquivo, report]));
          parsed.forEach(report => map.set(report.arquivo, report));
          return [...map.values()];
        });
        toast.success(`${parsed.length} relatório(s) da SEFAZ interpretado(s).`);
      }
      errors.forEach(error => toast.error(error));
    } finally {
      setLoadingReport(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Auditoria Tributária de Entradas - Alagoas</h2>
            <PageHelp
              title="Auditoria Tributária de Entradas - Alagoas"
              description="Classifica e recalcula automaticamente ICMS-ST, ICMS Antecipado, DIFAL e FECOEP a partir dos XMLs, confrontando os valores com a cobrança da SEFAZ/AL."
              items={[
                'O processamento ocorre somente no navegador.',
                'O NCM e a descrição identificam a regra legal; o CEST do XML é conferido e divergências são exibidas.',
                'Relatórios de Antecipado, ST e DIFAL podem ser carregados juntos para conciliação da mesma NF-e.',
                'Quando o XML não permite conhecer a finalidade contábil da compra, o sistema sinaliza a confirmação necessária.',
                'A legislação aplicável e a recomendação de correção acompanham cada item.',
              ]}
            />
          </div>
          <p className="mt-1 text-sm font-medium text-slate-500">Conferência técnica entre NF-e, cálculo legal e cobrança estadual.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button type="button" onClick={clearAudit} disabled={loadingXml || loadingReport} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-700 shadow-sm transition hover:border-rose-300 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"><XCircle size={14} /> Limpar auditoria</button>
          <button type="button" onClick={exportPdf} disabled={!results.length} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"><Download size={14} /> Exportar PDF</button>
          <button type="button" onClick={exportExcel} disabled={!results.length} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"><FileSpreadsheet size={14} /> Exportar Excel</button>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-700"><ShieldCheck size={14} /> Processamento local e privado</div>
        </div>
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
        <div className="flex items-start gap-3">
          <Scale size={19} className="mt-0.5 shrink-0 text-blue-600" />
          <div>
            <p className="text-xs font-bold text-blue-900">Enquadramento legal automático</p>
            <p className="mt-1 text-[11px] leading-relaxed text-blue-800/80">ST: Decreto nº 90.309/2023 e Convênio ICMS 142/2018. Antecipado: Lei nº 6.474/2004, arts. 591-A a 591-G do RICMS/AL e Comunicado SURE nº 3/2026. DIFAL: Lei nº 5.900/1996, LC nº 190/2022, Lei nº 7.734/2015 e Decreto nº 46.723/2016. O diferimento de ativo para atacadista credenciado observa o Decreto nº 106.261/2026.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <UploadCard title="1. Carregar XMLs de NF-e" description="Selecione um ou mais XMLs de entrada para Alagoas." accept=".xml,text/xml,application/xml" multiple fileLabel={documents.length ? `${documents.length} nota(s) e ${items.length} item(ns) carregado(s)` : undefined} loading={loadingXml} onFiles={loadXml} />
        <UploadCard title="2. Carregar relatórios da SEFAZ" description="Selecione juntos os PDFs de Antecipado, ST e DIFAL da mesma competência." accept=".pdf,application/pdf" multiple fileLabel={sefazReport ? `${sefazReports.length} relatório(s) - total ${currency(sefazReport.totalGeral)}` : undefined} loading={loadingReport} onFiles={loadReport} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2"><FileSearch size={18} className="text-blue-600" /><div><h3 className="text-sm font-bold text-slate-900">3. Parâmetros para itens sem tributação completa no XML</h3><p className="mt-0.5 text-[10px] text-slate-400">A alíquota interestadual e a MVA são identificadas automaticamente quando houver regra cadastrada. Estes valores funcionam como fallback.</p></div></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
          {[
            ['MVA original (%)', mvaOriginal, setMvaOriginal],
            ['Alíquota interestadual (%)', aliquotaInterestadual, setAliquotaInterestadual],
            ['Alíquota interna AL (%)', aliquotaInterna, setAliquotaInterna],
            ['FECOEP (%)', aliquotaFecoep, setAliquotaFecoep],
          ].map(([label, value, setter]) => <label key={String(label)} className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-500">{String(label)}</span><input type="number" min="0" step="0.01" value={Number(value)} onChange={event => (setter as (value: number) => void)(numberValue(event.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-blue-400 focus:bg-white" /></label>)}
          <label className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-500">Finalidade da entrada</span><select value={finalidadeEntrada} onChange={event => setFinalidadeEntrada(event.target.value as typeof finalidadeEntrada)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-400 focus:bg-white"><option value="auto">Automática / presumir revenda</option><option value="revenda">Revenda</option><option value="uso-consumo">Uso ou consumo</option><option value="ativo-imobilizado">Ativo imobilizado</option><option value="industrializacao">Industrialização</option></select></label>
          <label className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-500">Segmento da empresa</span><select value={segmentoEmpresa} onChange={event => setSegmentoEmpresa(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-blue-400 focus:bg-white">{ICMS_ST_BUSINESS_SEGMENTS.map(segment => <option key={segment.value || 'none'} value={segment.value}>{segment.label}</option>)}</select><span className="mt-1 block text-[8px] leading-relaxed text-slate-400">Sem segmento, a entrada é presumida como revenda. Com segmento selecionado, item identificado fora dele será tratado como uso e consumo.</span></label>
          <label className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-500">Redução do Antecipado (%)</span><input type="number" min="0" max="100" step="0.01" value={reducaoBaseAntecipado} onChange={event => setReducaoBaseAntecipado(numberValue(event.target.value))} placeholder="Ex.: 29,41" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-blue-400 focus:bg-white" /><span className="mt-1 block text-[8px] text-slate-400">Comunicado SURE 3/2026</span></label>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3"><input type="checkbox" checked={usarMva2} onChange={event => setUsarMva2(event.target.checked)} className="h-4 w-4 accent-blue-600" /><span><span className="block text-[10px] font-bold text-slate-700">Aplicar MVA 2</span><span className="text-[9px] leading-relaxed text-slate-400">Use somente quando a condição especial da tabela for atendida.</span></span></label>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3"><input type="checkbox" checked={remetenteSimples} onChange={event => setRemetenteSimples(event.target.checked)} className="h-4 w-4 accent-blue-600" /><span><span className="block text-[10px] font-bold text-slate-700">Remetente do Simples</span><span className="text-[9px] text-slate-400">Não ajusta a MVA original</span></span></label>
        </div>
        {finalidadeEntrada === 'ativo-imobilizado' && <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"><input type="checkbox" checked={diferimentoAtivoAtacadista} onChange={event => setDiferimentoAtivoAtacadista(event.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-600" /><span><span className="block text-[10px] font-bold text-amber-900">Aplicar diferimento do Decreto nº 106.261/2026</span><span className="mt-1 block text-[9px] leading-relaxed text-amber-700">Marque somente se o estabelecimento atacadista estiver especificamente credenciado no Decreto nº 20.747/2012, cumprir as metas de faturamento e o incremento mínimo de ICMS.</span></span></label>}
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-7">
        {[
          { label: 'ICMS-ST', value: currency(totals.st), color: 'text-blue-700', bg: 'bg-blue-50' },
          { label: 'ICMS Antecipado', value: currency(totals.antecipado), color: 'text-amber-700', bg: 'bg-amber-50' },
          { label: 'DIFAL', value: currency(totals.difal), color: 'text-violet-700', bg: 'bg-violet-50' },
          { label: 'ICMS diferido', value: currency(totals.diferido), color: 'text-cyan-700', bg: 'bg-cyan-50' },
          { label: 'Total da auditoria', value: currency(calculatedTotal), color: 'text-slate-900', bg: 'bg-slate-100' },
          { label: 'Total relatório SEFAZ', value: sefazReport ? currency(sefazReport.totalGeral) : 'Aguardando PDF', color: 'text-amber-700', bg: 'bg-amber-50' },
          { label: 'Diferença auditoria x SEFAZ', value: sefazReport ? currency(sefazDifference) : '—', color: Math.abs(sefazDifference) <= 0.05 ? 'text-emerald-700' : 'text-rose-700', bg: Math.abs(sefazDifference) <= 0.05 ? 'bg-emerald-50' : 'bg-rose-50' },
        ].map(card => <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-[9px] font-bold text-slate-400">{card.label}</p><p className={`mt-2 text-lg font-bold ${card.color}`}>{card.value}</p><div className={`mt-3 h-1 rounded-full ${card.bg}`} /></div>)}
      </div>

      {sefazReport && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid gap-3 text-xs sm:grid-cols-2 xl:grid-cols-5">
            <div><p className="text-[9px] font-bold text-slate-400">RESPONSÁVEL TRIBUTÁRIO</p><p className="mt-1 font-bold text-slate-700">{sefazReport.responsavel}</p></div>
            <div><p className="text-[9px] font-bold text-slate-400">DOCUMENTO</p><p className="mt-1 font-bold text-slate-700">{sefazReport.documento || 'Não identificado'}</p></div>
            <div><p className="text-[9px] font-bold text-slate-400">COMPETÊNCIA</p><p className="mt-1 font-bold text-slate-700">{sefazReport.competencia}</p></div>
            <div><p className="text-[9px] font-bold text-slate-400">ICMS SEFAZ</p><p className="mt-1 font-bold text-slate-700">{currency(sefazReport.totalIcms)}</p></div>
            <div><p className="text-[9px] font-bold text-slate-400">FECOEP SEFAZ</p><p className="mt-1 font-bold text-slate-700">{currency(sefazReport.totalFecoep)}</p></div>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-bold text-slate-900">Confronto por NF-e</h3><p className="mt-0.5 text-[10px] text-slate-400">Valores calculados pelos XMLs comparados com as cobranças individualizadas no relatório da SEFAZ.</p></div>
            <span className="self-start rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold text-blue-700">{sefazReport ? `${matchedNotes} de ${noteConfrontations.length} notas vinculadas` : 'Carregue o PDF da SEFAZ'}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[1120px] w-full text-left">
              <thead className="bg-slate-50"><tr className="text-[9px] font-bold text-slate-400"><th className="px-4 py-3">NF-e</th><th className="px-4 py-3">EMITENTE</th><th className="px-4 py-3">BASE CONSIDERADA</th><th className="px-4 py-3">SEFAZ ICMS / FECOEP</th><th className="px-4 py-3">CALCULADO ICMS / FECOEP</th><th className="px-4 py-3">DIFERENÇA</th><th className="px-4 py-3">SITUAÇÃO</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{noteConfrontations.map(note => {
                const sefazTotal = note.sefazIcms + note.sefazFecoep;
                const calculated = note.calculatedIcms + note.calculatedFecoep;
                const difference = calculated - sefazTotal;
                const ok = note.matched && note.pending === 0 && Math.abs(difference) <= 0.05;
                return <tr key={note.numero} className="text-xs hover:bg-slate-50/70"><td className="px-4 py-4"><p className="font-bold text-slate-800">{note.numero}</p><p className="mt-1 text-[9px] text-slate-400">{note.emissao || 'Data não informada'} · {note.items} item(ns)</p></td><td className="max-w-64 px-4 py-4"><p className="truncate font-bold text-slate-700" title={note.emitente}>{note.emitente}</p><p className="mt-1 text-[9px] text-slate-400">{note.uf} → AL</p></td><td className="px-4 py-4 font-bold text-slate-700">{currency(note.base)}</td><td className="px-4 py-4"><p className="font-bold text-amber-700">{currency(note.sefazIcms)}</p><p className="mt-1 text-[9px] text-violet-600">FECOEP {currency(note.sefazFecoep)}</p></td><td className="px-4 py-4"><p className="font-bold text-blue-700">{currency(note.calculatedIcms)}</p><p className="mt-1 text-[9px] text-violet-600">FECOEP {currency(note.calculatedFecoep)}</p></td><td className={`px-4 py-4 font-bold ${Math.abs(difference) <= 0.05 ? 'text-emerald-700' : 'text-rose-700'}`}>{note.matched ? currency(difference) : '—'}</td><td className="px-4 py-4">{!sefazReport ? <span className="text-[9px] font-bold text-slate-400">Aguardando relatório</span> : !note.matched ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700"><AlertTriangle size={11} /> Sem cobrança vinculada</span> : note.pending > 0 ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700"><AlertTriangle size={11} /> {note.pending} item(ns) para revisar</span> : ok ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700"><CheckCircle2 size={11} /> Conferente</span> : <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[9px] font-bold text-rose-700"><XCircle size={11} /> Divergência</span>}</td></tr>;
              })}</tbody>
            </table>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 xl:flex-row xl:items-center xl:justify-between"><div><h3 className="text-sm font-bold text-slate-900">Memória tributária por item da NF-e</h3><p className="mt-0.5 text-[10px] text-slate-400">Modalidade, base, imposto, legislação e recomendação de correção identificados pelo sistema.</p></div><div className="flex flex-wrap items-center gap-2">{([
          ['todos', 'Todos'], ['icms-st', 'ICMS-ST'], ['antecipado', 'Antecipado'], ['difal', 'DIFAL'],
        ] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setModalidadeFiltro(value)} className={`rounded-lg px-3 py-2 text-[10px] font-bold transition ${modalidadeFiltro === value ? 'bg-blue-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'}`}>{label}</button>)}<span className="ml-1 rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-600">{filteredResults.length} de {results.length} itens</span></div></div>
        {results.length === 0 ? (
          <div className="py-20 text-center"><FileText size={30} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-600">Carregue os XMLs para iniciar</p><p className="mt-1 text-xs text-slate-400">Nenhum dado é enviado para servidores externos.</p></div>
        ) : (
          <div className="overflow-x-auto"><table className="min-w-[1450px] w-full text-left"><thead className="bg-slate-50"><tr className="text-[9px] font-bold text-slate-400"><th className="px-4 py-3">NF-e / ITEM</th><th className="px-4 py-3">PRODUTO</th><th className="px-4 py-3">NCM / CEST</th><th className="px-4 py-3">ENQUADRAMENTO</th><th className="px-4 py-3">BASE</th><th className="px-4 py-3">ICMS</th><th className="px-4 py-3">FECOEP</th><th className="px-4 py-3">LEGISLAÇÃO</th><th className="px-4 py-3">RECOMENDAÇÃO</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredResults.map(item => {
            return <tr key={item.id} className="text-xs hover:bg-slate-50/70">
              <td className="px-4 py-4"><p className="font-bold text-slate-800">{item.numeroNota} / {item.numeroItem}</p><p className="mt-1 max-w-28 truncate text-[9px] text-slate-400" title={item.chave}>{item.emitenteUf} → {item.destinatarioUf}</p></td>
              <td className="max-w-60 px-4 py-4"><p className="truncate font-bold text-slate-700" title={item.descricao}>{item.descricao}</p><p className="mt-1 text-[9px] text-slate-400">CFOP {item.cfop} · CST {item.cstCompleto}</p></td>
              <td className="px-4 py-4"><p className="font-bold text-slate-700">{item.ncm}</p><p className={`mt-1 text-[9px] ${item.cestDivergente ? 'font-bold text-amber-700' : 'text-slate-400'}`}>CEST XML {item.cest}</p>{item.cestDivergente && <p className="mt-0.5 text-[9px] font-bold text-blue-700">CEST legal {item.cestLegal}</p>}</td>
              <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2 py-1 text-[9px] font-bold ${item.modalidade === 'revisar' ? 'bg-amber-50 text-amber-700' : item.modalidade === 'icms-st' ? 'bg-blue-50 text-blue-700' : item.modalidade.startsWith('difal-') ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700'}`}>{item.modalidadeLabel}</span>{item.modalidade === 'icms-st' && <p className="mt-1 text-[8px] text-slate-400">MVA {item.mvaAplicada.toFixed(2)}%</p>}</td>
              <td className="px-4 py-4 font-semibold text-slate-700">{item.baseCalculoModalidade ? currency(item.baseCalculoModalidade) : '—'}</td>
              <td className="px-4 py-4 font-bold text-blue-700">{currency(item.icmsModalidadeCalculado)}</td>
              <td className="px-4 py-4 font-semibold text-violet-700">{currency(item.fecoepModalidadeCalculado)}</td>
              <td className="max-w-72 px-4 py-4 text-[9px] leading-relaxed text-slate-500">{item.legislacao}</td>
              <td className="max-w-80 px-4 py-4"><p className={`text-[10px] font-bold leading-relaxed ${item.recomendacao.includes('conferente no total da NF-e') || item.recomendacao.startsWith('Cobrança da SEFAZ conferente') ? 'text-emerald-700' : item.modalidade === 'revisar' || Math.abs(item.diferencaModalidadeXml) > 0.05 ? 'text-amber-700' : 'text-emerald-700'}`}>{item.recomendacao}</p><p className="mt-2 text-[8px] leading-relaxed text-slate-400">{item.alertas.slice(0, 2).join(' · ')}</p></td>
            </tr>;
          })}{filteredResults.length === 0 && <tr><td colSpan={9} className="px-5 py-14 text-center text-xs font-semibold text-slate-400">Nenhum item encontrado nesta modalidade.</td></tr>}</tbody></table></div>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[10px] leading-relaxed text-amber-800"><Info size={15} className="mt-0.5 shrink-0" /><p><strong>Controle técnico:</strong> em “Automática”, itens sem ST são presumidos para revenda e calculados como Antecipado. Quando um segmento é escolhido, o CEST identifica a tabela: mercadorias de outra tabela são tratadas como uso e consumo e seguem para DIFAL. Se o XML não trouxer CEST, o sistema mantém a classificação tributária normal e sinaliza a necessidade de conferência, sem inventar o segmento. PMPF, pauta, benefícios, diferimentos e regimes especiais continuam sinalizados.</p></div>
    </div>
  );
}
