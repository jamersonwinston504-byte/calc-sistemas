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
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Auditoria Tributária — Alagoas</h2>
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
          <p className="mt-0.5 text-[13px] text-slate-500">Conferência técnica entre NF-e, cálculo legal e cobrança estadual.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={clearAudit} disabled={loadingXml || loadingReport} className="m3-btn-outlined !py-2 !px-3.5 !text-xs hover:!text-[var(--m3-error)] disabled:opacity-40"><XCircle size={14} /> Limpar</button>
          <button type="button" onClick={exportPdf} disabled={!results.length} className="m3-btn-outlined !py-2 !px-3.5 !text-xs disabled:opacity-40"><Download size={14} /> Exportar PDF</button>
          <button type="button" onClick={exportExcel} disabled={!results.length} className="m3-btn-outlined !py-2 !px-3.5 !text-xs disabled:opacity-40"><FileSpreadsheet size={14} /> Exportar Excel</button>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-success-container)] px-3 py-1.5 text-xs font-semibold text-[var(--m3-success)]"><ShieldCheck size={14} /> Processamento local</div>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--m3-outline-variant)] bg-[var(--m3-surface-low)] px-5 py-3.5">
        <div className="flex items-start gap-3">
          <Scale size={17} className="mt-0.5 shrink-0 text-[var(--m3-primary)]" />
          <div>
            <p className="text-xs font-semibold text-[var(--m3-on-surface)]">Enquadramento legal automático</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">ST: Decreto nº 90.309/2023 e Convênio ICMS 142/2018. Antecipado: Lei nº 6.474/2004, arts. 591-A a 591-G do RICMS/AL e Comunicado SURE nº 3/2026. DIFAL: Lei nº 5.900/1996, LC nº 190/2022, Lei nº 7.734/2015 e Decreto nº 46.723/2016. O diferimento de ativo para atacadista credenciado observa o Decreto nº 106.261/2026.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <UploadCard title="1. Carregar XMLs de NF-e" description="Selecione um ou mais XMLs de entrada para Alagoas." accept=".xml,text/xml,application/xml" multiple fileLabel={documents.length ? `${documents.length} nota(s) e ${items.length} item(ns) carregado(s)` : undefined} loading={loadingXml} onFiles={loadXml} />
        <UploadCard title="2. Carregar relatórios da SEFAZ" description="Selecione juntos os PDFs de Antecipado, ST e DIFAL da mesma competência." accept=".pdf,application/pdf" multiple fileLabel={sefazReport ? `${sefazReports.length} relatório(s) - total ${currency(sefazReport.totalGeral)}` : undefined} loading={loadingReport} onFiles={loadReport} />
      </div>

      <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-5 md:p-6">
        <div className="mb-4 flex items-center gap-2"><FileSearch size={17} className="text-[var(--m3-primary)] shrink-0" /><div><h3 className="text-[14px] font-semibold text-[var(--m3-on-surface)]">3. Parâmetros para itens sem tributação completa no XML</h3><p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)]">A alíquota interestadual e a MVA são identificadas automaticamente quando houver regra cadastrada. Estes valores funcionam como fallback.</p></div></div>

        {/* Grid simétrico 2x4 para campos numéricos e selects */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ['MVA original (%)', mvaOriginal, setMvaOriginal],
            ['Alíquota interestadual (%)', aliquotaInterestadual, setAliquotaInterestadual],
            ['Alíquota interna AL (%)', aliquotaInterna, setAliquotaInterna],
            ['FECOEP (%)', aliquotaFecoep, setAliquotaFecoep],
          ].map(([label, value, setter]) => (
            <label key={String(label)} className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--m3-on-surface-variant)]">{String(label)}</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={Number(value)}
                onChange={event => (setter as (value: number) => void)(numberValue(event.target.value))}
                className="form-input tabular-nums font-semibold"
              />
            </label>
          ))}

          <label className="block col-span-2 md:col-span-1">
            <span className="mb-1.5 block text-xs font-medium text-[var(--m3-on-surface-variant)]">Finalidade da entrada</span>
            <select
              value={finalidadeEntrada}
              onChange={event => setFinalidadeEntrada(event.target.value as typeof finalidadeEntrada)}
              className="form-input text-xs font-medium"
            >
              <option value="auto">Automática / presumir revenda</option>
              <option value="revenda">Revenda</option>
              <option value="uso-consumo">Uso ou consumo</option>
              <option value="ativo-imobilizado">Ativo imobilizado</option>
              <option value="industrializacao">Industrialização</option>
            </select>
          </label>

          <label className="block col-span-2 md:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-[var(--m3-on-surface-variant)]">Segmento da empresa</span>
            <select
              value={segmentoEmpresa}
              onChange={event => setSegmentoEmpresa(event.target.value)}
              className="form-input text-xs font-medium"
            >
              {ICMS_ST_BUSINESS_SEGMENTS.map(segment => (
                <option key={segment.value || 'none'} value={segment.value}>{segment.label}</option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">Sem segmento, presume revenda.</span>
          </label>

          <label className="block col-span-2 md:col-span-1">
            <span className="mb-1.5 block text-xs font-medium text-[var(--m3-on-surface-variant)]">Redução do Antecipado (%)</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={reducaoBaseAntecipado}
              onChange={event => setReducaoBaseAntecipado(numberValue(event.target.value))}
              placeholder="Ex.: 29,41"
              className="form-input tabular-nums font-semibold"
            />
            <span className="mt-1 block text-[11px] text-slate-400">Comunicado SURE 3/2026</span>
          </label>
        </div>

        {/* Faixa horizontal limpa para os checkboxes */}
        <div className="mt-4 pt-4 border-t border-[#eef2f6] flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-3 rounded-full bg-[#F0F4F9] hover:bg-[var(--m3-surface-container)] px-4 py-2 transition-colors select-none">
            <input type="checkbox" checked={usarMva2} onChange={event => setUsarMva2(event.target.checked)} className="h-4 w-4 rounded accent-[var(--m3-primary)]" />
            <span className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[var(--m3-on-surface)]">Aplicar MVA 2</span>
              <span className="text-[11px] text-[var(--m3-on-surface-variant)]">· Condição especial</span>
            </span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-3 rounded-full bg-[#F0F4F9] hover:bg-[var(--m3-surface-container)] px-4 py-2 transition-colors select-none">
            <input type="checkbox" checked={remetenteSimples} onChange={event => setRemetenteSimples(event.target.checked)} className="h-4 w-4 rounded accent-[var(--m3-primary)]" />
            <span className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-[var(--m3-on-surface)]">Remetente Simples</span>
              <span className="text-[11px] text-[var(--m3-on-surface-variant)]">· Mantém MVA original</span>
            </span>
          </label>
        </div>

        {finalidadeEntrada === 'ativo-imobilizado' && <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-[#FEF7E0] px-4 py-3 text-[#7A4100]"><input type="checkbox" checked={diferimentoAtivoAtacadista} onChange={event => setDiferimentoAtivoAtacadista(event.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-600" /><span><span className="block text-xs font-semibold">Aplicar diferimento do Decreto nº 106.261/2026</span><span className="mt-0.5 block text-xs leading-relaxed opacity-90">Marque somente se o estabelecimento atacadista estiver credenciado no Decreto nº 20.747/2012.</span></span></label>}
      </div>

      {/* Faixa de 7 totais com quebra responsiva confortável */}
      <div className="m3-kpi-strip">
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
          {[
            { label: 'ICMS-ST', value: currency(totals.st), color: 'text-[var(--m3-primary)]', isText: false },
            { label: 'Antecipado', value: currency(totals.antecipado), color: 'text-[var(--m3-warning)]', isText: false },
            { label: 'DIFAL', value: currency(totals.difal), color: 'text-violet-700', isText: false },
            { label: 'ICMS diferido', value: currency(totals.diferido), color: 'text-cyan-700', isText: false },
            { label: 'Total auditoria', value: currency(calculatedTotal), color: 'text-[var(--m3-on-surface)]', isText: false },
            { label: 'Total SEFAZ', value: sefazReport ? currency(sefazReport.totalGeral) : 'Aguardando PDF', color: 'text-[var(--m3-warning)]', isText: !sefazReport },
            { label: 'Diferença', value: sefazReport ? currency(sefazDifference) : '—', color: Math.abs(sefazDifference) <= 0.05 ? 'text-[var(--m3-success)]' : 'text-[var(--m3-error)]', isText: false },
          ].map(card => (
            <div key={card.label} className="px-4 py-4 min-w-0">
              <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] truncate">{card.label}</p>
              <p className={`mt-1.5 font-bold tabular-nums leading-snug ${card.isText ? 'text-[13px] whitespace-nowrap' : 'text-[15px]'} ${card.color}`}>
                {card.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {sefazReport && (
        <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-5">
          <div className="grid gap-4 text-xs sm:grid-cols-2 xl:grid-cols-5">
            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Responsável tributário</p><p className="mt-1 font-semibold text-[var(--m3-on-surface)]">{sefazReport.responsavel}</p></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Documento</p><p className="mt-1 font-semibold text-[var(--m3-on-surface)] tabular-nums">{sefazReport.documento || 'Não identificado'}</p></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Competência</p><p className="mt-1 font-semibold text-[var(--m3-on-surface)] tabular-nums">{sefazReport.competencia}</p></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">ICMS SEFAZ</p><p className="mt-1 font-semibold text-[var(--m3-on-surface)] tabular-nums">{currency(sefazReport.totalIcms)}</p></div>
            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">FECOEP SEFAZ</p><p className="mt-1 font-semibold text-[var(--m3-on-surface)] tabular-nums">{currency(sefazReport.totalFecoep)}</p></div>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className="overflow-hidden rounded-2xl border-0 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex flex-col gap-2 border-b border-[#eef2f6] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Confronto por NF-e</h3><p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)]">Valores calculados pelos XMLs comparados com as cobranças individualizadas no relatório da SEFAZ.</p></div>
            <span className="self-start rounded-full bg-[var(--m3-primary-container)] px-3 py-1 text-[11px] font-semibold text-[var(--m3-on-primary-container)] tabular-nums">{sefazReport ? `${matchedNotes} de ${noteConfrontations.length} notas vinculadas` : 'Carregue o PDF da SEFAZ'}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[1120px] w-full text-left">
              <thead className="bg-[#F8FAFD]"><tr className="text-[10px] font-semibold text-slate-500"><th className="px-4 py-3">NF-e</th><th className="px-4 py-3">EMITENTE</th><th className="px-4 py-3">BASE CONSIDERADA</th><th className="px-4 py-3">SEFAZ ICMS / FECOEP</th><th className="px-4 py-3">CALCULADO ICMS / FECOEP</th><th className="px-4 py-3">DIFERENÇA</th><th className="px-4 py-3">SITUAÇÃO</th></tr></thead>
              <tbody className="divide-y divide-[#f1f5f9]">{noteConfrontations.map(note => {
                const sefazTotal = note.sefazIcms + note.sefazFecoep;
                const calculated = note.calculatedIcms + note.calculatedFecoep;
                const difference = calculated - sefazTotal;
                const ok = note.matched && note.pending === 0 && Math.abs(difference) <= 0.05;
                return <tr key={note.numero} className="text-xs hover:bg-[#F8FAFD]"><td className="px-4 py-4 tabular-nums"><p className="font-semibold text-[var(--m3-on-surface)]">{note.numero}</p><p className="mt-0.5 text-[10px] text-slate-400">{note.emissao || 'Data não informada'} · {note.items} item(ns)</p></td><td className="max-w-64 px-4 py-4"><p className="truncate font-semibold text-slate-700" title={note.emitente}>{note.emitente}</p><p className="mt-0.5 text-[10px] text-slate-400">{note.uf} → AL</p></td><td className="px-4 py-4 font-semibold text-slate-700 tabular-nums">{currency(note.base)}</td><td className="px-4 py-4 tabular-nums"><p className="font-semibold text-amber-700">{currency(note.sefazIcms)}</p><p className="mt-0.5 text-[10px] text-violet-600">FECOEP {currency(note.sefazFecoep)}</p></td><td className="px-4 py-4 tabular-nums"><p className="font-semibold text-[var(--m3-primary)]">{currency(note.calculatedIcms)}</p><p className="mt-0.5 text-[10px] text-violet-600">FECOEP {currency(note.calculatedFecoep)}</p></td><td className={`px-4 py-4 font-bold tabular-nums ${Math.abs(difference) <= 0.05 ? 'text-emerald-700' : 'text-rose-700'}`}>{note.matched ? currency(difference) : '—'}</td><td className="px-4 py-4">{!sefazReport ? <span className="text-[11px] font-medium text-slate-400">Aguardando relatório</span> : !note.matched ? <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-1 text-[10px] font-semibold text-[#7A4100]"><AlertTriangle size={11} /> Sem cobrança vinculada</span> : note.pending > 0 ? <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-1 text-[10px] font-semibold text-[#7A4100]"><AlertTriangle size={11} /> {note.pending} item(ns) para revisar</span> : ok ? <span className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-success-container)] px-2.5 py-1 text-[10px] font-semibold text-[var(--m3-success)]"><CheckCircle2 size={11} /> Conferente</span> : <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-1 text-[10px] font-semibold text-[#B3261E]"><XCircle size={11} /> Divergência</span>}</td></tr>;
              })}</tbody>
            </table>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border-0 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 border-b border-[#eef2f6] px-5 py-4 xl:flex-row xl:items-center xl:justify-between"><div><h3 className="text-sm font-semibold text-[var(--m3-on-surface)]">Memória tributária por item da NF-e</h3><p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)]">Modalidade, base, imposto, legislação e recomendação de correção identificados pelo sistema.</p></div><div className="flex flex-wrap items-center gap-2">{([
          ['todos', 'Todos'], ['icms-st', 'ICMS-ST'], ['antecipado', 'Antecipado'], ['difal', 'DIFAL'],
        ] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setModalidadeFiltro(value)} className={modalidadeFiltro === value ? 'm3-pill-active text-xs px-3.5 py-1.5' : 'm3-pill text-xs px-3.5 py-1.5'}>{label}</button>)}<span className="ml-1 rounded-full bg-[#F0F4F9] px-3 py-1 text-[11px] font-semibold text-[var(--m3-on-surface-variant)] tabular-nums">{filteredResults.length} de {results.length} itens</span></div></div>
        {results.length === 0 ? (
          <div className="py-16 text-center"><FileText size={28} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-semibold text-[var(--m3-on-surface)]">Carregue os XMLs para iniciar</p><p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">Nenhum dado é enviado para servidores externos.</p></div>
        ) : (
          <div className="overflow-x-auto"><table className="min-w-[1450px] w-full text-left"><thead className="bg-[#F8FAFD]"><tr className="text-[10px] font-semibold text-slate-500"><th className="px-4 py-3">NF-e / ITEM</th><th className="px-4 py-3">PRODUTO</th><th className="px-4 py-3">NCM / CEST</th><th className="px-4 py-3">ENQUADRAMENTO</th><th className="px-4 py-3">BASE</th><th className="px-4 py-3">ICMS</th><th className="px-4 py-3">FECOEP</th><th className="px-4 py-3">LEGISLAÇÃO</th><th className="px-4 py-3">RECOMENDAÇÃO</th></tr></thead><tbody className="divide-y divide-[#f1f5f9]">{filteredResults.map(item => {
            return <tr key={item.id} className="text-xs hover:bg-[#F8FAFD]">
              <td className="px-4 py-4 tabular-nums"><p className="font-semibold text-[var(--m3-on-surface)]">{item.numeroNota} / {item.numeroItem}</p><p className="mt-0.5 max-w-28 truncate text-[10px] text-slate-400" title={item.chave}>{item.emitenteUf} → {item.destinatarioUf}</p></td>
              <td className="max-w-60 px-4 py-4"><p className="truncate font-semibold text-slate-700" title={item.descricao}>{item.descricao}</p><p className="mt-0.5 text-[10px] text-slate-400 tabular-nums">CFOP {item.cfop} · CST {item.cstCompleto}</p></td>
              <td className="px-4 py-4 tabular-nums"><p className="font-semibold text-slate-700">{item.ncm}</p><p className={`mt-0.5 text-[10px] ${item.cestDivergente ? 'font-bold text-amber-700' : 'text-slate-400'}`}>CEST XML {item.cest}</p>{item.cestDivergente && <p className="mt-0.5 text-[10px] font-semibold text-[var(--m3-primary)]">CEST legal {item.cestLegal}</p>}</td>
              <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${item.modalidade === 'revisar' ? 'bg-[#FEF7E0] text-[#7A4100]' : item.modalidade === 'icms-st' ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : item.modalidade.startsWith('difal-') ? 'bg-violet-50 text-violet-700' : 'bg-[var(--m3-success-container)] text-[var(--m3-success)]'}`}>{item.modalidadeLabel}</span>{item.modalidade === 'icms-st' && <p className="mt-1 text-[10px] text-slate-400 tabular-nums">MVA {item.mvaAplicada.toFixed(2)}%</p>}</td>
              <td className="px-4 py-4 font-semibold text-slate-700 tabular-nums">{item.baseCalculoModalidade ? currency(item.baseCalculoModalidade) : '—'}</td>
              <td className="px-4 py-4 font-semibold text-[var(--m3-primary)] tabular-nums">{currency(item.icmsModalidadeCalculado)}</td>
              <td className="px-4 py-4 font-semibold text-violet-700 tabular-nums">{currency(item.fecoepModalidadeCalculado)}</td>
              <td className="max-w-72 px-4 py-4 text-[10px] leading-relaxed text-slate-500">{item.legislacao}</td>
              <td className="max-w-80 px-4 py-4"><p className={`text-[11px] font-semibold leading-relaxed ${item.recomendacao.includes('conferente no total da NF-e') || item.recomendacao.startsWith('Cobrança da SEFAZ conferente') ? 'text-emerald-700' : item.modalidade === 'revisar' || Math.abs(item.diferencaModalidadeXml) > 0.05 ? 'text-amber-700' : 'text-emerald-700'}`}>{item.recomendacao}</p><p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">{item.alertas.slice(0, 2).join(' · ')}</p></td>
            </tr>;
          })}{filteredResults.length === 0 && <tr><td colSpan={9} className="px-5 py-14 text-center text-xs font-medium text-slate-400">Nenhum item encontrado nesta modalidade.</td></tr>}</tbody></table></div>
        )}
      </div>

      {/* Banner inferior Controle técnico — fundo tonal suave sem borda forte */}
      <div className="flex items-start gap-2.5 rounded-2xl border-0 bg-[#FEF7E0] p-4 text-xs leading-relaxed text-[#7A4100]">
        <Info size={16} className="mt-0.5 shrink-0" />
        <p><strong>Controle técnico:</strong> em “Automática”, itens sem ST são presumidos para revenda e calculados como Antecipado. Quando um segmento é escolhido, o CEST identifica a tabela: mercadorias de outra tabela são tratadas como uso e consumo e seguem para DIFAL. Se o XML não trouxer CEST, o sistema mantém a classificação tributária normal e sinaliza a necessidade de conferência, sem inventar o segmento. PMPF, pauta, benefícios, diferimentos e regimes especiais continuam sinalizados.</p>
      </div>
    </div>
  );
}
