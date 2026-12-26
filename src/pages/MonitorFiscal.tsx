import { useCallback, useEffect, useMemo, useState } from 'react';
import PageHelp from '../components/PageHelp';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Clock3,
  FileCheck2,
  Filter,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../services/firebase';
import { Cliente } from '../types';
import {
  ExecucaoMonitorFiscalApi,
  iniciarMonitoramentoFiscal,
  monitorFiscalConfigurado,
  obterCarteiraMonitorFiscal,
  obterExecucaoMonitorFiscal,
  sincronizarClientesMonitorFiscal,
} from '../services/monitorFiscalService';

type SituacaoFiscal = 'regular' | 'atencao' | 'critico' | 'nao_monitorado';
type FiltroSituacao = 'todos' | SituacaoFiscal;

interface DadosMonitorFiscal {
  status?: SituacaoFiscal | 'pendente' | 'irregular' | 'sem_dados';
  pendencias?: number;
  certidoesVencendo?: number;
  obrigacoesAtrasadas?: number;
  ultimaConsulta?: unknown;
  fontesConsultadas?: number;
}

interface ClienteMonitorado extends Cliente {
  monitorFiscal?: DadosMonitorFiscal;
  monitor_fiscal?: DadosMonitorFiscal;
}

const STATUS_CONFIG: Record<SituacaoFiscal, { label: string; descricao: string; classe: string; ponto: string }> = {
  regular: {
    label: 'Enquadramento confirmado',
    descricao: 'Optante pelo Simples/MEI, sem data de exclusão na fonte pública consultada',
    classe: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    ponto: 'bg-emerald-500',
  },
  atencao: {
    label: 'Requer atenção',
    descricao: 'A fonte pública indica mudança ou inconsistência no enquadramento',
    classe: 'border-amber-200 bg-amber-50 text-amber-700',
    ponto: 'bg-amber-500',
  },
  critico: {
    label: 'Exclusão/irregular',
    descricao: 'A fonte pública indica exclusão ou irregularidade no enquadramento',
    classe: 'border-rose-200 bg-rose-50 text-rose-700',
    ponto: 'bg-rose-500',
  },
  nao_monitorado: {
    label: 'Não monitorado',
    descricao: 'Aguardando a primeira consulta cadastral',
    classe: 'border-slate-200 bg-slate-50 text-slate-600',
    ponto: 'bg-slate-400',
  },
};

function normalizarStatus(dados?: DadosMonitorFiscal): SituacaoFiscal {
  if (!dados?.status || dados.status === 'sem_dados') return 'nao_monitorado';
  if (dados.status === 'pendente') return 'atencao';
  if (dados.status === 'irregular') return 'critico';
  return dados.status;
}

function obterDadosMonitor(cliente: ClienteMonitorado): DadosMonitorFiscal | undefined {
  return cliente.monitorFiscal || cliente.monitor_fiscal;
}

function formatarData(valor: unknown): string {
  if (!valor) return 'Ainda não consultado';
  let data: Date;
  if (valor instanceof Date) data = valor;
  else if (typeof valor === 'object' && valor && 'toDate' in valor && typeof (valor as { toDate: () => Date }).toDate === 'function') {
    data = (valor as { toDate: () => Date }).toDate();
  } else if (typeof valor === 'string' || typeof valor === 'number') data = new Date(valor);
  else return 'Ainda não consultado';
  if (Number.isNaN(data.getTime())) return 'Ainda não consultado';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

function apenasNumeros(valor?: string): string {
  return (valor || '').replace(/\D/g, '');
}

function formatarCnpj(cnpj?: string): string {
  const numero = apenasNumeros(cnpj);
  if (numero.length !== 14) return cnpj || 'CNPJ não informado';
  return numero.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

export default function MonitorFiscal() {
  const { currentUser, userData } = useAuth();
  const [clientes, setClientes] = useState<ClienteMonitorado[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroSituacao>('todos');
  const [clienteSelecionado, setClienteSelecionado] = useState<ClienteMonitorado | null>(null);
  const [atualizando, setAtualizando] = useState(false);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(new Date());
  const [erroIntegracao, setErroIntegracao] = useState('');
  const [integracao, setIntegracao] = useState<'visual' | 'conectando' | 'conectada' | 'erro'>(
    monitorFiscalConfigurado() ? 'conectando' : 'visual',
  );
  const [execucao, setExecucao] = useState<ExecucaoMonitorFiscalApi | null>(null);
  const apiConfigurada = monitorFiscalConfigurado();

  const aplicarCarteiraFiscal = useCallback((carteira: Awaited<ReturnType<typeof obterCarteiraMonitorFiscal>>) => {
    const porCliente = new Map(carteira.clientes.map(cliente => [cliente.id, cliente]));
    setClientes(atuais => atuais.map(cliente => {
      const fiscal = porCliente.get(cliente.id);
      if (!fiscal) return cliente;
      return {
        ...cliente,
        monitorFiscal: {
          status: fiscal.situacao,
          pendencias: fiscal.pendencias,
          ultimaConsulta: fiscal.ultima_atualizacao,
          fontesConsultadas: fiscal.ultima_atualizacao ? 1 : 0,
        },
      };
    }));
    setUltimaAtualizacao(new Date());
  }, []);

  const sincronizarECarregar = useCallback(async (lista: ClienteMonitorado[]) => {
    if (!currentUser || !apiConfigurada) return;
    setIntegracao('conectando');
    setErroIntegracao('');
    try {
      await sincronizarClientesMonitorFiscal(currentUser, lista);
      const carteira = await obterCarteiraMonitorFiscal(currentUser);
      aplicarCarteiraFiscal(carteira);
      setIntegracao('conectada');
    } catch (error) {
      console.error('Erro na integração do Monitor Fiscal:', error);
      setIntegracao('erro');
      setErroIntegracao(error instanceof Error ? error.message : 'Não foi possível conectar à API do Monitor Fiscal.');
    }
  }, [apiConfigurada, aplicarCarteiraFiscal, currentUser]);

  useEffect(() => {
    if (!currentUser) {
      setClientes([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    setErro('');
    const officeId = userData?.officeId || currentUser.uid;
    const consulta = query(collection(db, 'clientes'), where('userId', '==', officeId));

    return onSnapshot(
      consulta,
      snapshot => {
        const lista = snapshot.docs
          .map(documento => ({ id: documento.id, ...documento.data() }) as ClienteMonitorado)
          .filter(cliente => (cliente.status ?? 'ativo') !== 'inativo')
          .sort((a, b) => a.nome_empresa.localeCompare(b.nome_empresa, 'pt-BR'));
        setClientes(lista);
        setUltimaAtualizacao(new Date());
        setCarregando(false);
        if (apiConfigurada) void sincronizarECarregar(lista);
      },
      error => {
        console.error('Erro ao carregar clientes no Monitor Fiscal:', error);
        setErro('Não foi possível carregar a carteira de clientes agora.');
        setCarregando(false);
      },
    );
  }, [apiConfigurada, currentUser?.uid, sincronizarECarregar, userData?.officeId]);

  useEffect(() => {
    if (!currentUser || !execucao || !['pendente', 'processando'].includes(execucao.status)) return;

    const timer = window.setInterval(async () => {
      try {
        const atual = await obterExecucaoMonitorFiscal(currentUser, execucao.id);
        setExecucao(atual);
        if (atual.status === 'concluida') {
          const carteira = await obterCarteiraMonitorFiscal(currentUser);
          aplicarCarteiraFiscal(carteira);
          setIntegracao('conectada');
        } else if (atual.status === 'falhou') {
          setErroIntegracao(atual.mensagem_erro || 'O monitoramento não foi concluído.');
        }
      } catch (error) {
        console.error('Erro ao acompanhar o monitoramento:', error);
        setErroIntegracao(error instanceof Error ? error.message : 'Não foi possível acompanhar o monitoramento.');
      }
    }, 2000);

    return () => window.clearInterval(timer);
  }, [aplicarCarteiraFiscal, currentUser, execucao]);

  const totais = useMemo(() => {
    const base = { regular: 0, atencao: 0, critico: 0, nao_monitorado: 0 };
    clientes.forEach(cliente => { base[normalizarStatus(obterDadosMonitor(cliente))] += 1; });
    return base;
  }, [clientes]);

  const clientesFiltrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const termoNumerico = apenasNumeros(busca);
    return clientes.filter(cliente => {
      const situacao = normalizarStatus(obterDadosMonitor(cliente));
      const correspondeFiltro = filtro === 'todos' || situacao === filtro;
      const correspondeBusca = !termo
        || cliente.nome_empresa.toLocaleLowerCase('pt-BR').includes(termo)
        || (termoNumerico.length > 2 && apenasNumeros(cliente.cnpj).includes(termoNumerico));
      return correspondeFiltro && correspondeBusca;
    });
  }, [busca, clientes, filtro]);

  const atualizarPainel = async () => {
    if (!currentUser || !apiConfigurada) {
      setUltimaAtualizacao(new Date());
      return;
    }

    setAtualizando(true);
    setErroIntegracao('');
    try {
      const carteira = await obterCarteiraMonitorFiscal(currentUser);
      aplicarCarteiraFiscal(carteira);
      setIntegracao('conectada');
    } catch (error) {
      setIntegracao('erro');
      setErroIntegracao(error instanceof Error ? error.message : 'Não foi possível atualizar o painel.');
    } finally {
      setAtualizando(false);
    }
  };

  const monitorarCarteira = async () => {
    if (!currentUser || !apiConfigurada || atualizando) return;
    setAtualizando(true);
    setErroIntegracao('');
    try {
      await sincronizarClientesMonitorFiscal(currentUser, clientes);
      const novaExecucao = await iniciarMonitoramentoFiscal(currentUser);
      setExecucao(novaExecucao);
      setIntegracao('conectada');
      if (novaExecucao.status === 'concluida') {
        const carteira = await obterCarteiraMonitorFiscal(currentUser);
        aplicarCarteiraFiscal(carteira);
      } else if (novaExecucao.status === 'falhou') {
        setErroIntegracao(novaExecucao.mensagem_erro || 'O monitoramento não foi concluído.');
      }
    } catch (error) {
      setIntegracao('erro');
      setErroIntegracao(error instanceof Error ? error.message : 'Não foi possível iniciar o monitoramento.');
    } finally {
      setAtualizando(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Cabeçalho direto — Google Material 3 */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Monitor Fiscal</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              integracao === 'conectada'
                ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                : integracao === 'erro'
                  ? 'bg-[var(--m3-error-container)] text-[var(--m3-error)]'
                  : 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
            }`}>
              {integracao === 'erro' ? 'API indisponível' : 'CNPJ.ws'}
            </span>
            <PageHelp title="Monitor Fiscal" description="Consulta dados públicos cadastrais e o enquadramento tributário da carteira (Simples/MEI) via fonte pública CNPJ.ws, sem certificado digital." items={["A consulta usa os clientes já cadastrados no Calc.", "Não substitui certidões, e-CAC ou consultas de débitos.", "Atualize a carteira para verificar mudanças recentes."]} />
          </div>
          <p className="mt-0.5 max-w-2xl text-[13px] text-slate-500">
            Acompanhamento de dados públicos cadastrais e enquadramento tributário da carteira Calc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            Atualizado às {ultimaAtualizacao.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </span>
          {apiConfigurada && (
            <button
              type="button"
              onClick={monitorarCarteira}
              disabled={atualizando || Boolean(execucao && ['pendente', 'processando'].includes(execucao.status))}
              className="m3-btn-filled disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play size={14} />
              {execucao && ['pendente', 'processando'].includes(execucao.status) ? 'Consultando...' : 'Consultar carteira'}
            </button>
          )}
          <button
            type="button"
            onClick={atualizarPainel}
            disabled={atualizando}
            className="m3-btn-outlined disabled:opacity-60"
          >
            <RefreshCw size={14} className={atualizando ? 'animate-spin' : ''} />
            Atualizar painel
          </button>
        </div>
      </div>

      {erroIntegracao && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-[var(--m3-warning-container)] px-4 py-3 text-xs text-[var(--m3-warning)]">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Integração temporariamente indisponível</p>
            <p className="mt-0.5">{erroIntegracao} A carteira do Calc continua disponível.</p>
          </div>
        </div>
      )}

      {execucao && ['pendente', 'processando'].includes(execucao.status) && (
        <div className="m3-card px-5 py-4">
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="font-semibold text-[var(--m3-on-surface)]">Consulta pública em andamento</span>
            <span className="font-semibold text-[var(--m3-primary)] tabular-nums">{execucao.progresso}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--m3-surface-container)]">
            <div className="h-full rounded-full bg-[var(--m3-primary)] transition-all" style={{ width: `${execucao.progresso}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">{execucao.processados} de {execucao.total || clientes.length} clientes processados</p>
        </div>
      )}

      {/* Faixa Unificada de KPIs M3 */}
      <section className="m3-kpi-strip">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--m3-outline-variant)]">
          {([
            ['regular', 'Enquadramento confirmado', 'Simples / MEI regulares', totais.regular, 'text-[var(--m3-success)]'],
            ['atencao', 'Requer atenção', 'Mudanças cadastrais recentes', totais.atencao, 'text-[var(--m3-warning)]'],
            ['critico', 'Exclusão / Irregular', 'Alertas críticos na Receita', totais.critico, 'text-[var(--m3-error)]'],
            ['nao_monitorado', 'Ainda não consultados', 'Aguardando consulta pública', totais.nao_monitorado, 'text-[var(--m3-on-surface)]'],
          ] as const).map(([id, label, sub, valor, cor]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(filtro === id ? 'todos' : id)}
              className={`p-5 text-left transition-colors ${
                filtro === id ? 'bg-[var(--m3-primary-container)]/40' : 'hover:bg-[var(--m3-surface-low)]/60'
              }`}
            >
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${cor}`}>{valor}</p>
              <p className="mt-1 text-xs text-slate-500">{sub}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="m3-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--m3-surface-low)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[16px] font-semibold text-[var(--m3-on-surface)]">Carteira fiscal</h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {clientesFiltrados.length} de {clientes.length} clientes ativos · Escopo público CNPJ.ws (sem certificado digital)
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <div className="relative min-w-0 sm:w-64">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={busca}
                onChange={event => setBusca(event.target.value)}
                placeholder="Buscar por empresa ou CNPJ"
                className="m3-input-pill h-9 w-full pl-9 pr-4 text-xs"
              />
            </div>
            <div className="relative">
              <Filter size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={filtro}
                onChange={event => setFiltro(event.target.value as FiltroSituacao)}
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-xs font-bold text-slate-600 outline-none focus:border-blue-400 sm:w-44"
              >
                <option value="todos">Todas as situações</option>
                <option value="regular">Enquadramento confirmado</option>
                <option value="atencao">Requer atenção</option>
                <option value="critico">Exclusão/irregular</option>
                <option value="nao_monitorado">Ainda não consultados</option>
              </select>
              <ChevronRight size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-slate-400" />
            </div>
          </div>
        </div>

        {carregando ? (
          <div className="flex min-h-72 items-center justify-center gap-3 text-sm font-medium text-slate-500">
            <RefreshCw size={18} className="animate-spin text-blue-600" /> Carregando carteira fiscal...
          </div>
        ) : erro ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertTriangle size={28} className="text-rose-500" />
            <p className="text-sm font-bold text-slate-700">{erro}</p>
          </div>
        ) : clientesFiltrados.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 px-6 text-center">
            <SlidersHorizontal size={28} className="text-slate-300" />
            <div>
              <p className="text-sm font-bold text-slate-700">Nenhum cliente encontrado</p>
              <p className="mt-1 text-xs text-slate-400">Ajuste a busca ou os filtros para ver outros resultados.</p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {clientesFiltrados.map(cliente => {
              const dados = obterDadosMonitor(cliente);
              const situacao = normalizarStatus(dados);
              const status = STATUS_CONFIG[situacao];
              const pendencias = Number(dados?.pendencias || 0);
              return (
                <button
                  key={cliente.id}
                  type="button"
                  onClick={() => setClienteSelecionado(cliente)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-4 text-left transition hover:bg-slate-50 sm:px-6 lg:grid-cols-[minmax(260px,1.4fr)_minmax(160px,.7fr)_minmax(140px,.6fr)_40px]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm"><Building2 size={18} /></div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{cliente.nome_empresa}</p>
                      <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">{formatarCnpj(cliente.cnpj)} · {cliente.regime_tributario || 'Regime não informado'}</p>
                    </div>
                  </div>
                  <div className="hidden lg:block">
                    <span className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[10px] font-bold ${status.classe}`}>
                      <span className={`size-1.5 rounded-full ${status.ponto}`} />{status.label}
                    </span>
                  </div>
                  <div className="hidden lg:block">
                    <p className="text-xs font-bold text-slate-700">{pendencias} {pendencias === 1 ? 'alteração detectada' : 'alterações detectadas'}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{formatarData(dados?.ultimaConsulta)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[9px] font-bold lg:hidden ${status.classe}`}><span className={`size-1.5 rounded-full ${status.ponto}`} />{status.label}</span>
                    <ChevronRight size={16} className="text-slate-300" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <AnimatePresence>
        {clienteSelecionado && (
          <>
            <motion.button
              type="button"
              aria-label="Fechar detalhes"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setClienteSelecionado(null)}
              className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[2px]"
            />
            <DetalhesCliente cliente={clienteSelecionado} onClose={() => setClienteSelecionado(null)} />
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetalhesCliente({ cliente, onClose }: { cliente: ClienteMonitorado; onClose: () => void }) {
  const dados = obterDadosMonitor(cliente);
  const situacao = normalizarStatus(dados);
  const status = STATUS_CONFIG[situacao];
  const indicadores = [
    { label: 'Alterações detectadas', valor: Number(dados?.pendencias || 0), icon: AlertTriangle },
    { label: 'Certidões consultadas', valor: 0, icon: FileCheck2 },
    { label: 'Obrigações consultadas', valor: 0, icon: Clock3 },
  ];

  return (
    <motion.aside
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 30, stiffness: 280 }}
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-y-auto border-l border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-slate-100 p-5">
        <div className="min-w-0 pr-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">Detalhes da consulta pública</p>
          <h3 className="mt-1 truncate text-lg font-bold text-slate-900">{cliente.nome_empresa}</h3>
          <p className="mt-1 text-xs text-slate-400">{formatarCnpj(cliente.cnpj)}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
      </div>

      <div className="space-y-6 p-5">
        <div className={`rounded-xl border p-4 ${status.classe}`}>
          <div className="flex items-center gap-2 text-sm font-bold"><span className={`size-2 rounded-full ${status.ponto}`} />{status.label}</div>
          <p className="mt-1.5 text-xs opacity-80">{status.descricao}</p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {indicadores.map(({ label, valor, icon: Icon }) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <Icon size={15} className="text-slate-400" />
              <p className="mt-3 text-xl font-bold text-slate-900">{valor}</p>
              <p className="mt-1 text-[9px] font-bold leading-tight text-slate-400">{label}</p>
            </div>
          ))}
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Cobertura do monitoramento</h4>
          <div className="mt-3 space-y-2">
            {[
              ['Situação cadastral do CNPJ', situacao !== 'nao_monitorado'],
              ['Enquadramento no Simples/MEI', situacao !== 'nao_monitorado'],
              ['Datas de opção e exclusão', situacao !== 'nao_monitorado'],
              ['Débitos, certidões e obrigações', false],
            ].map(([label, ativo]) => (
              <div key={String(label)} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-3">
                <span className="text-xs font-semibold text-slate-600">{label}</span>
                {ativo ? <CheckCircle2 size={16} className="text-emerald-500" /> : <CircleDashed size={16} className="text-slate-300" />}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
          <p className="text-xs font-bold text-blue-800">{monitorFiscalConfigurado() ? 'Integração ativa' : 'Integração preparada'}</p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-blue-700/80">
            {monitorFiscalConfigurado()
              ? 'Fonte: CNPJ.ws (dados públicos). Esta etapa não consulta débitos, certidões ou obrigações e não utiliza certificado digital.'
              : 'Configure VITE_MONITOR_FISCAL_API_URL para ativar as consultas automáticas.'}
          </p>
        </div>
      </div>
    </motion.aside>
  );
}
