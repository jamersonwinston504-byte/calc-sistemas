import { useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Download, FileCheck2, FileSearch, FileSpreadsheet, FileText, Info,
  Loader2, Scale, ShieldCheck, Upload, XCircle,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import PageHelp from '../components/PageHelp';
import {
  calculateIcmsStAudit, parseIcmsStXmlFiles, parseSefazStReport,
  type IcmsStAuditDocument, type SefazStReport,
} from '../services/auditoriaIcmsStService';
import { exportIcmsStAuditExcel, exportIcmsStAuditPdf } from '../services/auditoriaIcmsStExportService';

const currency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numberValue = (value: string) => Number.parseFloat(value.replace(',', '.')) || 0;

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
  const [sefazReport, setSefazReport] = useState<SefazStReport | null>(null);
  const [loadingXml, setLoadingXml] = useState(false);
  const [loadingReport, setLoadingReport] = useState(false);
  const [mvaOriginal, setMvaOriginal] = useState(0);
  const [aliquotaInterestadual, setAliquotaInterestadual] = useState(12);
  const [aliquotaInterna, setAliquotaInterna] = useState(20.5);
  const [aliquotaFecoep, setAliquotaFecoep] = useState(1);
  const [remetenteSimples, setRemetenteSimples] = useState(false);
  const [mvaOverrides, setMvaOverrides] = useState<Record<string, number>>({});

  const items = useMemo(() => documents.flatMap(document => document.itens), [documents]);
  const results = useMemo(() => calculateIcmsStAudit(items, {
    mvaOriginal,
    aliquotaInterestadual,
    aliquotaInterna,
    aliquotaFecoep,
    remetenteSimples,
    mvaOverrides,
  }), [aliquotaFecoep, aliquotaInterestadual, aliquotaInterna, items, mvaOriginal, mvaOverrides, remetenteSimples]);

  const totals = useMemo(() => results.reduce((acc, item) => ({
    icms: acc.icms + item.icmsStCalculado,
    fecoep: acc.fecoep + item.fecoepCalculado,
    xml: acc.xml + item.icmsStXml + item.fcpStXml,
    pending: acc.pending + (item.classificacaoSt === 'revisar' || (item.classificacaoSt === 'aplicavel' && !item.calculavel) ? 1 : 0),
  }), { icms: 0, fecoep: 0, xml: 0, pending: 0 }), [results]);
  const calculatedTotal = totals.icms + totals.fecoep;
  const sefazDifference = sefazReport ? calculatedTotal - sefazReport.totalGeral : 0;
  const noteConfrontations = useMemo(() => {
    const notes = new Map<string, {
      numero: string; chave: string; emissao: string; emitente: string; emitenteDocumento: string; emitenteIe: string; uf: string;
      destinatario: string; destinatarioDocumento: string; destinatarioIe: string;
      base: number; baseTotal: number; baseSt: number; aliquotaInterestadual: number;
      calculatedIcms: number; calculatedFecoep: number; sefazIcms: number; sefazFecoep: number;
      matched: boolean; items: number; stItems: number; outsideItems: number; pending: number;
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
      };
      note.baseTotal += item.baseOperacao;
      if (item.classificacaoSt === 'aplicavel') {
        note.baseSt += item.baseOperacao;
        note.stItems += 1;
      } else if (item.classificacaoSt === 'nao-aplicavel') note.outsideItems += 1;
      note.calculatedIcms += item.icmsStCalculado;
      note.calculatedFecoep += item.fecoepCalculado;
      note.items += 1;
      note.pending += item.classificacaoSt === 'revisar' || (item.classificacaoSt === 'aplicavel' && !item.calculavel) ? 1 : 0;
      notes.set(key, note);
    });

    sefazReport?.cobrancas.forEach(charge => {
      const key = normalizeNote(charge.numeroNota);
      const note = notes.get(key);
      if (!note) return;
      note.matched = true;
      if (charge.tipo === 'fecoep') note.sefazFecoep += charge.valor;
      else note.sefazIcms += charge.valor;
    });

    return [...notes.values()]
      .map(note => ({ ...note, base: note.baseSt || note.baseTotal }))
      .sort((a, b) => Number(a.numero) - Number(b.numero));
  }, [results, sefazReport]);
  const matchedNotes = noteConfrontations.filter(note => note.matched).length;

  const exportData = () => ({
    report: sefazReport,
    notes: noteConfrontations,
    items: results,
    totals: {
      icms: totals.icms,
      fecoep: totals.fecoep,
      calculated: calculatedTotal,
      sefaz: sefazReport?.totalGeral || 0,
      difference: sefazReport ? sefazDifference : 0,
    },
    parameters: { aliquotaInterna, aliquotaFecoep },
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
    const file = files[0];
    if (!file) return;
    setLoadingReport(true);
    try {
      setSefazReport(await parseSefazStReport(file));
      toast.success('Relatório da SEFAZ interpretado.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível interpretar o relatório.');
    } finally {
      setLoadingReport(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Auditoria de ICMS-ST - Alagoas</h2>
            <PageHelp
              title="Auditoria de ICMS-ST - Alagoas"
              description="Recalcula o ICMS-ST e o FECOEP a partir dos XMLs e confronta o resultado com o relatório de cobranças da SEFAZ/AL."
              items={[
                'O processamento ocorre somente no navegador.',
                'A MVA legal por CEST, NCM e alíquota interestadual é priorizada; a MVA do XML serve para confronto.',
                'Divergências e informações incompletas ficam destacadas para revisão.',
              ]}
            />
          </div>
          <p className="mt-1 text-sm font-medium text-slate-500">Conferência técnica entre NF-e, cálculo legal e cobrança estadual.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button type="button" onClick={exportPdf} disabled={!results.length} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"><Download size={14} /> Exportar PDF</button>
          <button type="button" onClick={exportExcel} disabled={!results.length} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold text-slate-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"><FileSpreadsheet size={14} /> Exportar Excel</button>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-700"><ShieldCheck size={14} /> Processamento local e privado</div>
        </div>
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
        <div className="flex items-start gap-3">
          <Scale size={19} className="mt-0.5 shrink-0 text-blue-600" />
          <div>
            <p className="text-xs font-bold text-blue-900">Base normativa inicial</p>
            <p className="mt-1 text-[11px] leading-relaxed text-blue-800/80">Decreto Estadual nº 90.309/2023, arts. 12 e 13: base por preço definido, PMPF ou preço da operação acrescido dos encargos e da MVA. Nas operações interestaduais, a MVA é ajustada conforme as alíquotas, salvo regras específicas e remetente do Simples Nacional.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <UploadCard title="1. Carregar XMLs de NF-e" description="Selecione um ou mais XMLs de entrada para Alagoas." accept=".xml,text/xml,application/xml" multiple fileLabel={documents.length ? `${documents.length} nota(s) e ${items.length} item(ns) carregado(s)` : undefined} loading={loadingXml} onFiles={loadXml} />
        <UploadCard title="2. Carregar relatório da SEFAZ" description="Use o PDF Relatório de Cobranças de Documentos Fiscais Eletrônicos." accept=".pdf,application/pdf" fileLabel={sefazReport ? `${sefazReport.arquivo} - total ${currency(sefazReport.totalGeral)}` : undefined} loading={loadingReport} onFiles={loadReport} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2"><FileSearch size={18} className="text-blue-600" /><div><h3 className="text-sm font-bold text-slate-900">3. Parâmetros para itens sem tributação completa no XML</h3><p className="mt-0.5 text-[10px] text-slate-400">A alíquota interestadual e a MVA são identificadas automaticamente quando houver regra cadastrada. Estes valores funcionam como fallback.</p></div></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ['MVA original (%)', mvaOriginal, setMvaOriginal],
            ['Alíquota interestadual (%)', aliquotaInterestadual, setAliquotaInterestadual],
            ['Alíquota interna AL (%)', aliquotaInterna, setAliquotaInterna],
            ['FECOEP (%)', aliquotaFecoep, setAliquotaFecoep],
          ].map(([label, value, setter]) => <label key={String(label)} className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-500">{String(label)}</span><input type="number" min="0" step="0.01" value={Number(value)} onChange={event => (setter as (value: number) => void)(numberValue(event.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-blue-400 focus:bg-white" /></label>)}
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3"><input type="checkbox" checked={remetenteSimples} onChange={event => setRemetenteSimples(event.target.checked)} className="h-4 w-4 accent-blue-600" /><span><span className="block text-[10px] font-bold text-slate-700">Remetente do Simples</span><span className="text-[9px] text-slate-400">Não ajusta a MVA original</span></span></label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        {[
          { label: 'ICMS-ST recalculado', value: currency(totals.icms), color: 'text-blue-700', bg: 'bg-blue-50' },
          { label: 'FECOEP recalculado', value: currency(totals.fecoep), color: 'text-violet-700', bg: 'bg-violet-50' },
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
            <div><p className="text-[9px] font-bold text-slate-400">ICMS-ST SEFAZ</p><p className="mt-1 font-bold text-slate-700">{currency(sefazReport.totalIcms)}</p></div>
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
              <thead className="bg-slate-50"><tr className="text-[9px] font-bold text-slate-400"><th className="px-4 py-3">NF-e</th><th className="px-4 py-3">EMITENTE</th><th className="px-4 py-3">VALOR CONSIDERADO NO ST</th><th className="px-4 py-3">SEFAZ ICMS / FECOEP</th><th className="px-4 py-3">CALCULADO ICMS / FECOEP</th><th className="px-4 py-3">DIFERENÇA</th><th className="px-4 py-3">SITUAÇÃO</th></tr></thead>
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
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="text-sm font-bold text-slate-900">Memória por item da NF-e</h3><p className="mt-0.5 text-[10px] text-slate-400">Revise NCM, CEST, MVA e as diferenças antes de concluir a auditoria.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-600">{results.length} itens</span></div>
        {results.length === 0 ? (
          <div className="py-20 text-center"><FileText size={30} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-600">Carregue os XMLs para iniciar</p><p className="mt-1 text-xs text-slate-400">Nenhum dado é enviado para servidores externos.</p></div>
        ) : (
          <div className="overflow-x-auto"><table className="min-w-[1180px] w-full text-left"><thead className="bg-slate-50"><tr className="text-[9px] font-bold text-slate-400"><th className="px-4 py-3">NF-e / ITEM</th><th className="px-4 py-3">PRODUTO</th><th className="px-4 py-3">NCM / CEST</th><th className="px-4 py-3">BASE OPERAÇÃO</th><th className="px-4 py-3">MVA APLICADA</th><th className="px-4 py-3">BASE ST</th><th className="px-4 py-3">ICMS-ST CALC.</th><th className="px-4 py-3">ICMS-ST XML</th><th className="px-4 py-3">FECOEP</th><th className="px-4 py-3">SITUAÇÃO</th></tr></thead><tbody className="divide-y divide-slate-100">{results.map(item => {
            const ok = item.calculavel && item.icmsStXml > 0 && Math.abs(item.divergenciaXml) <= 0.05;
            return <tr key={item.id} className="text-xs hover:bg-slate-50/70">
              <td className="px-4 py-4"><p className="font-bold text-slate-800">{item.numeroNota} / {item.numeroItem}</p><p className="mt-1 max-w-28 truncate text-[9px] text-slate-400" title={item.chave}>{item.emitenteUf} → {item.destinatarioUf}</p></td>
              <td className="max-w-60 px-4 py-4"><p className="truncate font-bold text-slate-700" title={item.descricao}>{item.descricao}</p><p className="mt-1 text-[9px] text-slate-400">CFOP {item.cfop} · CST {item.cstCompleto}</p></td>
              <td className="px-4 py-4"><p className="font-bold text-slate-700">{item.ncm}</p><p className="mt-1 text-[9px] text-slate-400">CEST {item.cest}</p></td>
              <td className="px-4 py-4 font-semibold text-slate-700">{currency(item.baseOperacao)}</td>
              <td className="px-4 py-4">{item.classificacaoSt === 'nao-aplicavel' ? <span className="text-[9px] font-bold text-slate-400">Não se aplica</span> : <><input type="number" min="0" step="0.01" value={mvaOverrides[item.id] ?? (item.mvaAplicada || '')} placeholder="Informar" onChange={event => setMvaOverrides(current => ({ ...current, [item.id]: numberValue(event.target.value) }))} className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold outline-none" /><p className="mt-1 max-w-28 text-[8px] leading-tight text-slate-400" title={item.regraMva}>{item.origemMva === 'xml' ? 'XML · fallback' : item.origemMva === 'catalogo' ? `Decreto · ${item.aliquotaInterestadualAplicada}% interestadual` : item.origemMva === 'manual' ? 'Ajuste manual' : 'Pendente'}</p></>}</td>
              <td className="px-4 py-4 font-semibold text-slate-700">{item.calculavel ? currency(item.baseStCalculada) : '—'}</td>
              <td className="px-4 py-4 font-bold text-blue-700">{item.calculavel ? currency(item.icmsStCalculado) : '—'}</td>
              <td className="px-4 py-4 font-semibold text-slate-700">{currency(item.icmsStXml)}</td>
              <td className="px-4 py-4 font-semibold text-violet-700">{item.calculavel ? currency(item.fecoepCalculado) : '—'}</td>
              <td className="px-4 py-4">{item.classificacaoSt === 'nao-aplicavel' ? <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[9px] font-bold text-slate-600"><CheckCircle2 size={11} /> Fora do ICMS-ST</span> : item.classificacaoSt === 'revisar' ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700"><AlertTriangle size={11} /> Revisar classificação</span> : !item.calculavel ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700"><AlertTriangle size={11} /> Revisar MVA</span> : item.mvaXmlDivergente ? <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[9px] font-bold text-rose-700"><XCircle size={11} /> MVA do XML incorreta</span> : item.icmsStXml <= 0 ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700"><AlertTriangle size={11} /> ST não destacado</span> : ok ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700"><CheckCircle2 size={11} /> Conferente</span> : <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[9px] font-bold text-rose-700"><XCircle size={11} /> Diferença {currency(item.divergenciaXml)}</span>}<p className="mt-2 max-w-48 text-[8px] leading-relaxed text-slate-400">{item.alertas.slice(0, 3).join(' · ')}</p></td>
            </tr>;
          })}</tbody></table></div>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[10px] leading-relaxed text-amber-800"><Info size={15} className="mt-0.5 shrink-0" /><p><strong>Limites do MVP:</strong> itens sujeitos a PMPF, pauta fiscal, preço sugerido, redução de base, benefícios, monofasia ou exceções dos anexos exigem revisão. A conclusão automática só deve ser usada quando a MVA e as alíquotas aplicáveis estiverem confirmadas.</p></div>
    </div>
  );
}
