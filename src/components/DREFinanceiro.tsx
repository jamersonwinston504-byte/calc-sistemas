import { useMemo, useState } from 'react';
import { Printer, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp } from 'lucide-react';
import { MovimentacaoFinanceira, CategoriaFinanceira, FinanceiroConfig } from '../types';

// ─── Mapeamento de categoria → grupo DRE ────────────────────────────────────
type GrupoDRE =
  | 'receita_bruta'
  | 'impostos_receita'
  | 'despesas_pessoal'
  | 'despesas_operacionais'
  | 'outros';

const CATEGORIA_PARA_DRE: Record<CategoriaFinanceira, GrupoDRE> = {
  'Honorários Contábeis': 'receita_bruta',
  'Consultoria': 'receita_bruta',
  'Assessoria Fiscal': 'receita_bruta',
  'Outros Serviços': 'receita_bruta',
  'Juros Recebidos': 'receita_bruta',
  'Reembolsos': 'receita_bruta',
  'DAS (Simples Nacional)': 'impostos_receita',
  'ICMS': 'impostos_receita',
  'ISS': 'impostos_receita',
  'IRPJ / CSLL': 'impostos_receita',
  'INSS': 'impostos_receita',
  'Salários': 'despesas_pessoal',
  'Pró-labore': 'despesas_pessoal',
  'Estagiários': 'despesas_pessoal',
  'FGTS / Encargos': 'despesas_pessoal',
  'Aluguel': 'despesas_operacionais',
  'Internet / Telefone': 'despesas_operacionais',
  'Software / Sistemas': 'despesas_operacionais',
  'Material de Escritório': 'despesas_operacionais',
  'Energia / Água': 'despesas_operacionais',
  'Investimentos': 'outros',
  'Fornecedores': 'outros',
  'Outros': 'outros',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function toSentenceCase(str: string): string {
  if (!str) return '';
  const lowered = str.toLowerCase();
  return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}

type Periodo = 'mensal' | 'trimestral' | 'anual';

function getPeriodoLabel(periodo: Periodo, mes: string, trimestre: string, ano: string): string {
  if (periodo === 'mensal') {
    const [y, m] = mes.split('-');
    return new Date(Number(y), Number(m) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }
  if (periodo === 'trimestral') return `${trimestre}º Trimestre de ${ano}`;
  return `Ano ${ano}`;
}

function filtrarPorPeriodo(movs: MovimentacaoFinanceira[], periodo: Periodo, mes: string, trimestre: string, ano: string, regime: 'caixa' | 'competencia') {
  return movs.filter(m => {
    if (regime === 'caixa' && (m.status !== 'pago' || !m.dataPagamento)) return false;
    const d = regime === 'caixa' ? m.dataPagamento! : m.dataVencimento;

    if (periodo === 'mensal') return d.startsWith(mes);
    if (periodo === 'trimestral') {
      const mesNum = parseInt(d.slice(5, 7));
      const tri = Math.ceil(mesNum / 3);
      return d.startsWith(ano) && tri === parseInt(trimestre);
    }
    return d.startsWith(ano);
  });
}

function filtrarPorCentroCusto(movs: MovimentacaoFinanceira[], centroCusto: string) {
  if (centroCusto === 'todos') return movs;
  if (centroCusto === 'sem_centro') return movs.filter(m => !m.centroCusto);
  return movs.filter(m => m.centroCusto === centroCusto);
}

interface Props {
  movimentacoes: MovimentacaoFinanceira[];
  config: FinanceiroConfig;
  regime: 'caixa' | 'competencia';
  onPrint: (titulo: string, linhas: LinhasDRE, periodoLabel: string) => void;
}

export interface LinhasDRE {
  receitaBruta: Record<string, number>;
  impostosReceita: Record<string, number>;
  despesasPessoal: Record<string, number>;
  despesasOper: Record<string, number>;
  outros: Record<string, number>;
  totalReceitaBruta: number;
  totalImpostos: number;
  receitaLiquida: number;
  totalPessoal: number;
  totalOper: number;
  totalOutros: number;
  resultadoOperacional: number;
  margemBruta: number;
  margemLiquida: number;
}

function calcularDRE(movs: MovimentacaoFinanceira[], config: FinanceiroConfig): LinhasDRE {
  const rb: Record<string, number> = {};
  const ir: Record<string, number> = {};
  const dp: Record<string, number> = {};
  const dop: Record<string, number> = {};
  const out: Record<string, number> = {};

  movs.forEach(m => {
    // Busca grupo na config personalizada ou no mapeamento padrão
    const catConfig = config.categorias?.find(c => c.nome === m.categoria);
    const grupo = catConfig ? catConfig.grupoDRE : (CATEGORIA_PARA_DRE[m.categoria as any] ?? 'outros');

    const cat = m.categoria;
    const valor = m.valor;

    if (grupo === 'receita_bruta') {
      rb[cat] = (rb[cat] ?? 0) + valor;
    } else if (grupo === 'impostos_receita') {
      ir[cat] = (ir[cat] ?? 0) + valor;
    } else if (grupo === 'despesas_pessoal') {
      dp[cat] = (dp[cat] ?? 0) + valor;
    } else if (grupo === 'despesas_operacionais') {
      dop[cat] = (dop[cat] ?? 0) + valor;
    } else {
      out[cat] = (out[cat] ?? 0) + valor;
    }
  });

  const totalReceitaBruta = Object.values(rb).reduce((s, v) => s + v, 0);
  const totalImpostos = Object.values(ir).reduce((s, v) => s + v, 0);
  const receitaLiquida = totalReceitaBruta - totalImpostos;
  const totalPessoal = Object.values(dp).reduce((s, v) => s + v, 0);
  const totalOper = Object.values(dop).reduce((s, v) => s + v, 0);
  const totalOutros = Object.values(out).reduce((s, v) => s + v, 0);
  const resultadoOperacional = receitaLiquida - totalPessoal - totalOper - totalOutros;

  return {
    receitaBruta: rb, impostosReceita: ir,
    despesasPessoal: dp, despesasOper: dop, outros: out,
    totalReceitaBruta, totalImpostos, receitaLiquida,
    totalPessoal, totalOper, totalOutros, resultadoOperacional,
    margemBruta: totalReceitaBruta > 0 ? ((totalReceitaBruta - totalImpostos - totalPessoal) / totalReceitaBruta) * 100 : 0,
    margemLiquida: totalReceitaBruta > 0 ? (resultadoOperacional / totalReceitaBruta) * 100 : 0,
  };
}

// ─── Linha da tabela ──────────────────────────────────────────────────────────
function LinhaDRE({ label, valor, base, negativo = false, nivel = 0, destaque = false, separador = false }: {
  label: string; valor: number; base: number; negativo?: boolean; nivel?: number; destaque?: boolean; separador?: boolean;
}) {
  const sinal = negativo ? '-' : '';
  return (
    <tr className={`${label.startsWith('(=)') ? 'bg-blue-50/60 border-y border-blue-100/40 text-blue-900 font-bold' : (destaque ? 'bg-slate-50' : 'hover:bg-slate-50/50')} ${separador ? 'border-t-2 border-slate-200' : ''} transition-all duration-200 py-2.5`}>
      <td className={`py-2 pr-4 text-sm text-slate-700 ${destaque ? 'font-bold' : 'font-medium'}`}
        style={{ paddingLeft: `${nivel * 20 + 12}px` }}>
        {label.includes('(=)') || label.includes('(+)') || label.includes('(-)') ? label : toSentenceCase(label)}
      </td>
      <td className={`py-2 pl-3 pr-4 text-right text-sm tabular-nums ${destaque ? 'font-bold' : 'font-semibold'} ${negativo && valor > 0 ? 'text-red-600' : valor < 0 ? 'text-red-600' : 'text-slate-800'}`}>
        {valor === 0 ? '—' : `${sinal}${fmt(Math.abs(valor))}`}
      </td>
      <td className="py-2 pl-3 pr-8 text-right text-[11px] tabular-nums text-slate-400 w-20">
        {valor !== 0 && base > 0 ? (
          <div className="flex items-center justify-end gap-2">
            <span className="text-[10px] font-bold text-slate-400 tabular-nums">{(Math.abs(valor) / base * 100).toFixed(1)}%</span>
            <div className="w-10 h-1 bg-slate-200/50 rounded-full overflow-hidden shrink-0 hidden sm:block">
              <div
                className={`h-full rounded-full ${negativo ? 'bg-amber-400' : 'bg-blue-500'}`}
                style={{ width: `${Math.min(Math.abs(valor) / base * 100, 100)}%` }}
              />
            </div>
          </div>
        ) : ''}
      </td>
    </tr>
  );
}

function SecaoDRE({ titulo, itens, total, base, negativo = false, aberta, onToggle }: {
  titulo: string; itens: Record<string, number>; total: number; base: number;
  negativo?: boolean; aberta: boolean; onToggle: () => void;
}) {
  const temItens = Object.keys(itens).length > 0;
  return (
    <>
      <tr className="cursor-pointer select-none group" onClick={onToggle}>
        <td colSpan={3} className="py-0">
          <div className="flex items-center justify-between pl-3 pr-8 py-2 bg-slate-50/50 group-hover:bg-slate-100 transition-all rounded-xl border border-transparent group-hover:border-slate-200 my-0.5 py-2.5">
            <span className="text-[10px] font-bold text-slate-500">{titulo}</span>
            <div className="flex items-center gap-3">
              <span className={`text-xs font-bold ${negativo && total > 0 ? 'text-red-600' : total < 0 ? 'text-red-600' : 'text-slate-700'}`}>
                {total === 0 ? '—' : `${negativo && total > 0 ? '-' : ''}${fmt(Math.abs(total))}`}
              </span>
              <div className={`p-1 rounded-md transition-colors ${aberta ? 'bg-slate-200 text-slate-600' : 'bg-white text-slate-400 border border-slate-100'}`}>
                {temItens ? (aberta ? <ChevronUp size={12} /> : <ChevronDown size={12} />) : null}
              </div>
            </div>
          </div>
        </td>
      </tr>
      {aberta && temItens && Object.entries(itens).map(([cat, val]) => (
        <LinhaDRE key={cat} label={toSentenceCase(cat)} valor={val} base={base} negativo={negativo} nivel={1} />
      ))}
    </>
  );
}

// ─── Componente Principal ─────────────────────────────────────────────────────
export function DREFinanceiro({ movimentacoes, config, regime, onPrint }: Props) {
  const anoAtual = new Date().getFullYear().toString();
  const mesAtual = new Date().toISOString().slice(0, 7);

  const [periodo, setPeriodo] = useState<Periodo>('mensal');
  const [mes, setMes] = useState(mesAtual);
  const [trimestre, setTrimestre] = useState(String(Math.ceil((new Date().getMonth() + 1) / 3)));
  const [ano, setAno] = useState(anoAtual);
  const [centroCusto, setCentroCusto] = useState('todos');

  const [abrirReceita, setAbrirReceita] = useState(true);
  const [abrirImpostos, setAbrirImpostos] = useState(true);
  const [abrirPessoal, setAbrirPessoal] = useState(true);
  const [abrirOper, setAbrirOper] = useState(true);
  const [abrirOutros, setAbrirOutros] = useState(false);

  const movsFiltrados = useMemo(() =>
    filtrarPorCentroCusto(
      filtrarPorPeriodo(movimentacoes, periodo, mes, trimestre, ano, regime),
      centroCusto
    ),
    [movimentacoes, periodo, mes, trimestre, ano, regime, centroCusto]);

  const dre = useMemo(() => calcularDRE(movsFiltrados, config), [movsFiltrados, config]);

  const periodoLabel = getPeriodoLabel(periodo, mes, trimestre, ano);
  const anos = Array.from({ length: 5 }, (_, i) => (new Date().getFullYear() - 2 + i).toString());
  const centrosCusto = config.centrosCusto || [];

  const semDados = dre.totalReceitaBruta === 0 && dre.resultadoOperacional === 0;

  return (
    <div className="space-y-4">
      {/* Filtros de Período */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-full sm:w-auto overflow-x-auto">
        <div className="inline-flex min-w-max gap-0.5 bg-slate-100 rounded-lg p-0.5">
          {(['mensal', 'trimestral', 'anual'] as Periodo[]).map(p => (
            <button key={p} onClick={() => setPeriodo(p)}
              className={`text-[11px] font-bold px-3 py-1.5 rounded-md transition-all capitalize ${periodo === p ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {p}
            </button>
          ))}
        </div>
        </div>

        {periodo === 'mensal' && (
          <input type="month" value={mes} onChange={e => setMes(e.target.value)}
            className="w-full sm:w-auto text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-blue-400 bg-white text-slate-700" />
        )}

        {periodo === 'trimestral' && (
          <>
            <select value={trimestre} onChange={e => setTrimestre(e.target.value)}
              className="w-full sm:w-auto text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-blue-400 bg-white text-slate-700">
              <option value="1">1º Trimestre (Jan–Mar)</option>
              <option value="2">2º Trimestre (Abr–Jun)</option>
              <option value="3">3º Trimestre (Jul–Set)</option>
              <option value="4">4º Trimestre (Out–Dez)</option>
            </select>
            <select value={ano} onChange={e => setAno(e.target.value)}
              className="w-full sm:w-auto text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-blue-400 bg-white text-slate-700">
              {anos.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </>
        )}

        {periodo === 'anual' && (
          <select value={ano} onChange={e => setAno(e.target.value)}
            className="w-full sm:w-auto text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-blue-400 bg-white text-slate-700">
            {anos.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        )}

        <select
          value={centroCusto}
          onChange={e => setCentroCusto(e.target.value)}
          className="w-full sm:w-auto text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-blue-400 bg-white text-slate-700"
        >
          <option value="todos">Todos os Centros</option>
          <option value="sem_centro">Sem Centro de Custo</option>
          {centrosCusto.map(c => <option key={c.id} value={c.nome}>{c.nome}</option>)}
        </select>

        <button
          onClick={() => onPrint(periodoLabel, dre, periodoLabel)}
          disabled={semDados}
          className="flex w-full sm:w-auto items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-sm shadow-blue-100 active:scale-95 sm:ml-auto"
        >
          <Printer size={13} />
          Exportar PDF
        </button>
      </div>

      {/* Cards de Margem */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-100 rounded-lg p-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 mb-1">Receita Bruta</p>
          <p className="text-lg font-bold text-slate-800">{fmt(dre.totalReceitaBruta)}</p>
        </div>
        <div className="bg-white border border-slate-100 rounded-lg p-4 text-center">
          <p className={`text-[10px] font-bold mb-1 ${dre.margemBruta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>Margem Bruta</p>
          <p className={`text-lg font-bold ${dre.margemBruta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {dre.totalReceitaBruta === 0 ? '—' : `${dre.margemBruta.toFixed(1)}%`}
          </p>
        </div>
        <div className="bg-white border border-slate-100 rounded-lg p-4 text-center">
          <p className={`text-[10px] font-bold mb-1 ${dre.margemLiquida >= 0 ? 'text-blue-600' : 'text-red-600'}`}>Margem Líquida</p>
          <p className={`text-lg font-bold ${dre.margemLiquida >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
            {dre.totalReceitaBruta === 0 ? '—' : `${dre.margemLiquida.toFixed(1)}%`}
          </p>
        </div>
      </div>

      {/* Tabela DRE */}
      <div className="bg-white border border-slate-100 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Demonstração do Resultado</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">{periodoLabel} · Base: {regime === 'caixa' ? 'Caixa (data do pagamento)' : 'Competência (data do lançamento)'}</p>
          </div>
        </div>

        {semDados ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <TrendingUp size={32} strokeWidth={1.5} className="mb-2" />
            <p className="text-sm font-medium">Sem lançamentos no período</p>
            <p className="text-xs mt-0.5">Selecione outro período ou adicione movimentações</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[520px]">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left text-[9px] font-bold text-slate-400 px-3 py-2">CONTA</th>
                <th className="text-right text-[9px] font-bold text-slate-400 px-3 py-2">VALOR</th>
                <th className="text-right text-[9px] font-bold text-slate-400 pl-3 pr-8 py-2 w-20">% RB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 px-3">
              {/* Receita Bruta */}
              <SecaoDRE titulo="(+) Receita Bruta de Serviços" itens={dre.receitaBruta}
                total={dre.totalReceitaBruta} base={dre.totalReceitaBruta}
                aberta={abrirReceita} onToggle={() => setAbrirReceita(v => !v)} />

              {/* Impostos sobre Receita */}
              <SecaoDRE titulo="(-) Impostos sobre Receita" itens={dre.impostosReceita}
                total={dre.totalImpostos} base={dre.totalReceitaBruta} negativo
                aberta={abrirImpostos} onToggle={() => setAbrirImpostos(v => !v)} />

              {/* Receita Líquida */}
              <LinhaDRE label="(=) Receita Líquida"
                valor={dre.receitaLiquida} base={dre.totalReceitaBruta}
                destaque separador />

              {/* Despesas com Pessoal */}
              <SecaoDRE titulo="(-) Despesas com Pessoal" itens={dre.despesasPessoal}
                total={dre.totalPessoal} base={dre.totalReceitaBruta} negativo
                aberta={abrirPessoal} onToggle={() => setAbrirPessoal(v => !v)} />

              {/* Despesas Operacionais */}
              <SecaoDRE titulo="(-) Despesas Operacionais" itens={dre.despesasOper}
                total={dre.totalOper} base={dre.totalReceitaBruta} negativo
                aberta={abrirOper} onToggle={() => setAbrirOper(v => !v)} />

              {/* Outros */}
              {Object.keys(dre.outros).length > 0 && (
                <SecaoDRE titulo="(-) Outras Despesas" itens={dre.outros}
                  total={dre.totalOutros} base={dre.totalReceitaBruta} negativo
                  aberta={abrirOutros} onToggle={() => setAbrirOutros(v => !v)} />
              )}

              {/* Resultado Operacional */}
              <LinhaDRE
                label={`(=) ${dre.resultadoOperacional >= 0 ? 'Lucro Operacional' : 'Prejuízo Operacional'}`}
                valor={dre.resultadoOperacional} base={dre.totalReceitaBruta}
                destaque separador />
            </tbody>
          </table>
          </div>
        )}

        {/* Rodapé informativo */}
        {!semDados && (
          <div className="flex items-center gap-4 px-4 py-3 border-t border-slate-100 bg-slate-50 flex-wrap">
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <TrendingUp size={11} className="text-emerald-500" />
              <span>Receitas: <strong>{fmt(dre.totalReceitaBruta)}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <TrendingDown size={11} className="text-red-500" />
              <span>Despesas Totais: <strong>{fmt(dre.totalImpostos + dre.totalPessoal + dre.totalOper + dre.totalOutros)}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <Minus size={11} className="text-blue-500" />
              <span>Resultado: <strong className={dre.resultadoOperacional >= 0 ? 'text-emerald-600' : 'text-red-600'}>{fmt(dre.resultadoOperacional)}</strong></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
