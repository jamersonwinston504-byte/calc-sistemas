import { useEffect, useMemo, useRef, useState } from 'react';
import PageHelp from '../components/PageHelp';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Filter,
  Info,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../services/firebase';
import { Cliente } from '../types';
import {
  AlertaMonitorFiscal,
  DadosMonitorFiscalPersistidos,
  ProgressoMonitoramentoNativo,
  consultarCarteiraMonitorFiscal,
  consultarESalvarClienteMonitorFiscal,
  formatarDataIsoBr,
} from '../services/monitorFiscalService';

type SituacaoFiscal = 'regular' | 'atencao' | 'critico' | 'nao_monitorado';
type FiltroSituacao = 'todos' | SituacaoFiscal;

interface DadosMonitorFiscal extends Omit<Partial<DadosMonitorFiscalPersistidos>, 'status' | 'ultimaConsulta'> {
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
    descricao: 'CNPJ ativo e compatível com o regime tributário informado na fonte pública.',
    classe: 'bg-[#E6F4EA] text-[#137333]',
    ponto: 'bg-[#137333]',
  },
  atencao: {
    label: 'Requer atenção',
    descricao: 'A fonte pública indica divergência cadastral ou mudança recente que merece revisão.',
    classe: 'bg-[#FEF7E0] text-[#7A4100]',
    ponto: 'bg-[#B06000]',
  },
  critico: {
    label: 'Exclusão / Irregular',
    descricao: 'A fonte pública indica exclusão do Simples/MEI ou irregularidade cadastral no CNPJ.',
    classe: 'bg-[#FCE8E6] text-[#B3261E]',
    ponto: 'bg-[#B3261E]',
  },
  nao_monitorado: {
    label: 'Não monitorado',
    descricao: 'Aguardando a primeira consulta cadastral pública.',
    classe: 'bg-[#F0F4F9] text-[#444746]',
    ponto: 'bg-[#8E9196]',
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
  const [clienteSelecionadoId, setClienteSelecionadoId] = useState<string | null>(null);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(new Date());
  const [consultandoClienteId, setConsultandoClienteId] = useState<string | null>(null);
  const [progressoLote, setProgressoLote] = useState<ProgressoMonitoramentoNativo | null>(null);
  const [avisoErro, setAvisoErro] = useState('');
  const cancelarRef = useRef(false);

  const emExecucao = progressoLote?.status === 'processando';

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
      },
      error => {
        console.error('Erro ao carregar clientes no Monitor Fiscal:', error);
        setErro('Não foi possível carregar a carteira de clientes agora.');
        setCarregando(false);
      },
    );
  }, [currentUser?.uid, userData?.officeId]);

  const clienteSelecionado = useMemo(
    () => (clienteSelecionadoId ? clientes.find(c => c.id === clienteSelecionadoId) || null : null),
    [clientes, clienteSelecionadoId],
  );

  const totais = useMemo(() => {
    const base = { regular: 0, atencao: 0, critico: 0, nao_monitorado: 0 };
    clientes.forEach(cliente => { base[normalizarStatus(obterDadosMonitor(cliente))] += 1; });
    return base;
  }, [clientes]);

  const clientesComCnpj = useMemo(
    () => clientes.filter(c => apenasNumeros(c.cnpj).length === 14),
    [clientes],
  );

  const clientesPendentesComCnpj = useMemo(
    () => clientesComCnpj.filter(c => normalizarStatus(obterDadosMonitor(c)) === 'nao_monitorado'),
    [clientesComCnpj],
  );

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

  const consultarUmCliente = async (cliente: ClienteMonitorado) => {
    if (emExecucao || consultandoClienteId) return;
    if (apenasNumeros(cliente.cnpj).length !== 14) {
      toast.error('Este cliente não possui um CNPJ válido (14 dígitos) cadastrado.');
      return;
    }

    setConsultandoClienteId(cliente.id);
    setAvisoErro('');
    try {
      const resultado = await consultarESalvarClienteMonitorFiscal(cliente as any);
      setUltimaAtualizacao(new Date());
      toast.success(`${cliente.nome_empresa}: ${resultado.statusFiscal}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível consultar o CNPJ agora.';
      setAvisoErro(msg);
      toast.error(msg);
    } finally {
      setConsultandoClienteId(null);
    }
  };

  const iniciarConsultaEmLote = async (alvo: ClienteMonitorado[]) => {
    if (emExecucao || consultandoClienteId) return;
    cancelarRef.current = false;
    setAvisoErro('');

    const resultado = await consultarCarteiraMonitorFiscal(
      alvo as any,
      progresso => setProgressoLote({ ...progresso }),
      () => cancelarRef.current,
    );

    setUltimaAtualizacao(new Date());

    if (resultado.status === 'falhou' && resultado.mensagemErro) {
      setAvisoErro(resultado.mensagemErro);
      toast.error(resultado.mensagemErro);
    } else if (resultado.status === 'cancelada') {
      toast(`Consulta interrompida (${resultado.atualizados} atualizados).`);
    } else if (resultado.atualizados > 0) {
      toast.success(
        `Consulta concluída: ${resultado.atualizados} cliente${resultado.atualizados === 1 ? '' : 's'} atualizado${resultado.atualizados === 1 ? '' : 's'}${resultado.alertas > 0 ? ` · ${resultado.alertas} alerta${resultado.alertas === 1 ? '' : 's'}` : ''}.`,
      );
    } else if (resultado.mensagemErro) {
      toast(resultado.mensagemErro);
    }
  };

  const pararConsulta = () => {
    cancelarRef.current = true;
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Cabeçalho — Google Material 3 */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Monitor Fiscal</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#137333]">
              <span className="size-1.5 rounded-full bg-[#137333]" />
              Consulta pública ativa
            </span>
            <PageHelp
              title="Monitor Fiscal"
              description="Consulta dados públicos cadastrais e o enquadramento tributário da carteira (Simples Nacional, MEI e situação do CNPJ) via BrasilAPI e CNPJ.ws, sem certificado digital."
              items={[
                'Clique em "Consultar carteira" para verificar todos os clientes com CNPJ válido e salvar no Firestore.',
                'Você também pode consultar qualquer cliente individualmente com 1 clique.',
                'Não substitui certidões negativas, e-CAC ou consultas de débitos.',
              ]}
            />
          </div>
          <p className="mt-0.5 max-w-2xl text-[13px] text-[var(--m3-on-surface-variant)]">
            Acompanhamento em tempo real da situação cadastral e do enquadramento tributário da carteira Calc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-medium text-[var(--m3-on-surface-variant)] tabular-nums">
            Atualizado às {ultimaAtualizacao.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </span>

          {emExecucao ? (
            <button
              type="button"
              onClick={pararConsulta}
              className="inline-flex items-center gap-2 rounded-full bg-[#FCE8E6] px-4 py-2 text-xs font-semibold text-[#B3261E] hover:opacity-90 transition-all"
            >
              <Square size={13} fill="currentColor" />
              Parar consulta
            </button>
          ) : (
            <>
              {clientesPendentesComCnpj.length > 0 && clientesPendentesComCnpj.length < clientesComCnpj.length && (
                <button
                  type="button"
                  onClick={() => iniciarConsultaEmLote(clientesPendentesComCnpj)}
                  disabled={Boolean(consultandoClienteId)}
                  className="m3-btn-tonal h-9 px-4 text-xs disabled:opacity-60 tabular-nums"
                >
                  <RefreshCw size={14} />
                  Consultar pendentes ({clientesPendentesComCnpj.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => iniciarConsultaEmLote(clientes)}
                disabled={carregando || Boolean(consultandoClienteId) || clientesComCnpj.length === 0}
                className="m3-btn-filled h-9 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Play size={14} />
                Consultar carteira
              </button>
            </>
          )}
        </div>
      </div>

      {avisoErro && (
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-[#FEF7E0] px-4 py-3 text-xs text-[#7A4100]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Atenção na consulta pública</p>
              <p className="mt-0.5">{avisoErro}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAvisoErro('')}
            className="rounded-full p-1 hover:bg-black/5"
            aria-label="Fechar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {progressoLote && (progressoLote.status === 'processando' || progressoLote.status === 'concluida' || progressoLote.status === 'cancelada') && (
        <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl px-5 py-4">
          <div className="flex items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {emExecucao ? (
                <RefreshCw size={14} className="animate-spin text-[var(--m3-primary)] shrink-0" />
              ) : (
                <CheckCircle2 size={14} className="text-[#137333] shrink-0" />
              )}
              <span className="font-semibold text-[var(--m3-on-surface)] truncate">
                {emExecucao
                  ? `Consultando ${progressoLote.clienteAtual || 'carteira'}...`
                  : progressoLote.status === 'cancelada'
                    ? 'Consulta interrompida'
                    : 'Consulta da carteira concluída'}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-semibold text-[var(--m3-primary)] tabular-nums">{progressoLote.progresso}%</span>
              {!emExecucao && (
                <button
                  type="button"
                  onClick={() => setProgressoLote(null)}
                  className="rounded-full p-1 text-[#747775] hover:bg-[#F0F4F9]"
                  aria-label="Fechar resumo"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#F0F4F9]">
            <div
              className="h-full rounded-full bg-[var(--m3-primary)] transition-all duration-300"
              style={{ width: `${progressoLote.progresso}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--m3-on-surface-variant)] tabular-nums">
            <span>{progressoLote.processados} de {progressoLote.total} CNPJs processados</span>
            <span>Atualizados: <strong className="text-[#1F1F1F]">{progressoLote.atualizados}</strong></span>
            {progressoLote.alertas > 0 && (
              <span>Alertas: <strong className="text-[#B3261E]">{progressoLote.alertas}</strong></span>
            )}
            {progressoLote.erros > 0 && (
              <span>Erros: <strong className="text-[#B06000]">{progressoLote.erros}</strong></span>
            )}
            {progressoLote.ignoradosSemCnpj > 0 && (
              <span>Sem CNPJ válido: {progressoLote.ignoradosSemCnpj}</span>
            )}
          </div>
        </div>
      )}

      {/* Faixa Unificada de KPIs M3 */}
      <section className="m3-kpi-strip">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f6]">
          {([
            ['regular', 'Enquadramento confirmado', 'CNPJ ativo e regime regular', totais.regular, 'text-[var(--m3-success)]'],
            ['atencao', 'Requer atenção', 'Divergências ou alterações recentes', totais.atencao, 'text-[var(--m3-warning)]'],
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
              <p className="text-xs font-medium text-[var(--m3-on-surface-variant)]">{label}</p>
              <p className={`mt-1.5 text-[24px] font-bold tracking-tight tabular-nums ${cor}`}>{valor}</p>
              <p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">{sub}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#eef2f6] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[16px] font-semibold text-[var(--m3-on-surface)]">Carteira fiscal</h3>
            <p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)] tabular-nums">
              {clientesFiltrados.length} de {clientes.length} clientes ativos · Consulta pública BrasilAPI / CNPJ.ws (sem certificado digital)
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <div className="relative min-w-0 sm:w-64">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775]" />
              <input
                value={busca}
                onChange={event => setBusca(event.target.value)}
                placeholder="Buscar por empresa ou CNPJ"
                className="m3-input-pill h-9 w-full pl-9 pr-4 text-xs"
              />
            </div>
            <div className="relative">
              <Filter size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#747775]" />
              <select
                value={filtro}
                onChange={event => setFiltro(event.target.value as FiltroSituacao)}
                className="h-9 w-full appearance-none rounded-full bg-[#F0F4F9] border-0 pl-9 pr-8 text-xs font-semibold text-[var(--m3-on-surface)] outline-none focus:ring-2 focus:ring-[var(--m3-primary)]/20 sm:w-48 cursor-pointer"
              >
                <option value="todos">Todas as situações</option>
                <option value="regular">Enquadramento confirmado</option>
                <option value="atencao">Requer atenção</option>
                <option value="critico">Exclusão / Irregular</option>
                <option value="nao_monitorado">Ainda não consultados</option>
              </select>
              <ChevronRight size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#747775]" />
            </div>
          </div>
        </div>

        {carregando ? (
          <div className="flex min-h-72 items-center justify-center gap-3 text-sm font-medium text-[var(--m3-on-surface-variant)]">
            <RefreshCw size={18} className="animate-spin text-[var(--m3-primary)]" /> Carregando carteira fiscal...
          </div>
        ) : erro ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 px-6 text-center">
            <AlertTriangle size={28} className="text-[#B3261E]" />
            <p className="text-sm font-semibold text-[var(--m3-on-surface)]">{erro}</p>
          </div>
        ) : clientesFiltrados.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 px-6 text-center">
            <SlidersHorizontal size={28} className="text-[#C4C7C5]" />
            <div>
              <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhum cliente encontrado</p>
              <p className="mt-1 text-xs text-[var(--m3-on-surface-variant)]">Ajuste a busca ou os filtros para ver outros resultados.</p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#f1f5f9]">
            {clientesFiltrados.map(cliente => {
              const dados = obterDadosMonitor(cliente);
              const situacao = normalizarStatus(dados);
              const status = STATUS_CONFIG[situacao];
              const pendencias = Number(dados?.pendencias || 0);
              const temCnpjValido = apenasNumeros(cliente.cnpj).length === 14;
              const consultandoEste = consultandoClienteId === cliente.id;

              return (
                <div
                  key={cliente.id}
                  onClick={() => setClienteSelecionadoId(cliente.id)}
                  className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-4 text-left transition hover:bg-[#F8FAFD] sm:px-6 lg:grid-cols-[minmax(260px,1.4fr)_minmax(180px,.8fr)_minmax(160px,.7fr)_auto]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#F0F4F9] text-[var(--m3-on-surface-variant)]">
                      <Building2 size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--m3-on-surface)]" title={cliente.nome_empresa}>
                        {cliente.nome_empresa}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--m3-on-surface-variant)] tabular-nums">
                        {formatarCnpj(cliente.cnpj)} · {cliente.regime_tributario || 'Regime não informado'}
                      </p>
                    </div>
                  </div>

                  <div className="hidden lg:block">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.classe}`}>
                      <span className={`size-1.5 rounded-full ${status.ponto}`} />
                      {dados?.statusFiscal || status.label}
                    </span>
                  </div>

                  <div className="hidden lg:block">
                    <p className="text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">
                      {situacao === 'nao_monitorado'
                        ? 'Sem consulta'
                        : pendencias > 0
                          ? `${pendencias} ${pendencias === 1 ? 'alerta detectado' : 'alertas detectados'}`
                          : 'Sem divergências'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--m3-on-surface-variant)] tabular-nums">
                      {formatarData(dados?.ultimaConsulta)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold lg:hidden ${status.classe}`}>
                      <span className={`size-1.5 rounded-full ${status.ponto}`} />
                      {status.label}
                    </span>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void consultarUmCliente(cliente);
                      }}
                      disabled={!temCnpjValido || emExecucao || Boolean(consultandoClienteId)}
                      title={temCnpjValido ? 'Consultar CNPJ agora' : 'Cadastre um CNPJ válido (14 dígitos)'}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F0F4F9] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-primary-container)] hover:text-[var(--m3-on-primary-container)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <RefreshCw size={14} className={consultandoEste ? 'animate-spin text-[var(--m3-primary)]' : ''} />
                    </button>
                    <ChevronRight size={16} className="text-[#C4C7C5]" />
                  </div>
                </div>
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
              onClick={() => setClienteSelecionadoId(null)}
              className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[2px]"
            />
            <DetalhesCliente
              cliente={clienteSelecionado}
              consultando={consultandoClienteId === clienteSelecionado.id}
              desabilitado={emExecucao || Boolean(consultandoClienteId)}
              onConsultar={() => consultarUmCliente(clienteSelecionado)}
              onClose={() => setClienteSelecionadoId(null)}
            />
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetalhesCliente({
  cliente,
  consultando,
  desabilitado,
  onConsultar,
  onClose,
}: {
  cliente: ClienteMonitorado;
  consultando: boolean;
  desabilitado: boolean;
  onConsultar: () => void;
  onClose: () => void;
}) {
  const dados = obterDadosMonitor(cliente);
  const situacao = normalizarStatus(dados);
  const status = STATUS_CONFIG[situacao];
  const temCnpjValido = apenasNumeros(cliente.cnpj).length === 14;
  const alertas: AlertaMonitorFiscal[] = Array.isArray(dados?.alertas) ? dados.alertas : [];

  return (
    <motion.aside
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 30, stiffness: 280 }}
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-y-auto bg-white shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-[#eef2f6] p-5">
        <div className="min-w-0 pr-4">
          <p className="text-[11px] font-semibold text-[var(--m3-primary)]">Consulta pública de CNPJ</p>
          <h3 className="mt-1 truncate text-lg font-bold text-[var(--m3-on-surface)]" title={cliente.nome_empresa}>
            {cliente.nome_empresa}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--m3-on-surface-variant)] tabular-nums">
            {formatarCnpj(cliente.cnpj)} · {cliente.regime_tributario || 'Regime não informado'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-2 text-[#747775] transition hover:bg-[#F0F4F9] hover:text-[#1F1F1F]"
        >
          <X size={18} />
        </button>
      </div>

      <div className="space-y-5 p-5 flex-1">
        {/* Ação direta de consulta */}
        <button
          type="button"
          onClick={onConsultar}
          disabled={!temCnpjValido || desabilitado}
          className="m3-btn-filled w-full h-10 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw size={14} className={consultando ? 'animate-spin' : ''} />
          {consultando
            ? 'Consultando Receita...'
            : !temCnpjValido
              ? 'CNPJ inválido para consulta'
              : situacao === 'nao_monitorado'
                ? 'Consultar CNPJ agora'
                : 'Atualizar consulta agora'}
        </button>

        {/* Status atual */}
        <div className={`rounded-2xl p-4 ${status.classe}`}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className={`size-2 rounded-full ${status.ponto}`} />
            {dados?.statusFiscal || status.label}
          </div>
          <p className="mt-1.5 text-xs opacity-85 leading-relaxed">{status.descricao}</p>
        </div>

        {/* Dados retornados da Receita */}
        <div className="rounded-2xl bg-[#F8FAFD] p-4 space-y-3">
          <h4 className="text-xs font-semibold text-[var(--m3-on-surface)] flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[var(--m3-primary)]" />
            Dados cadastrais e enquadramento
          </h4>

          <div className="divide-y divide-[#e9eef6] text-xs">
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--m3-on-surface-variant)]">Situação cadastral</span>
              <span className="font-semibold text-[var(--m3-on-surface)]">
                {dados?.situacaoCadastral || 'Não consultado'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--m3-on-surface-variant)]">Simples Nacional</span>
              <span className="font-semibold text-[var(--m3-on-surface)]">
                {dados?.optanteSimples === true ? 'Optante' : dados?.optanteSimples === false ? 'Não optante' : 'Não consultado'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--m3-on-surface-variant)]">MEI</span>
              <span className="font-semibold text-[var(--m3-on-surface)]">
                {dados?.optanteMei === true ? 'Optante' : dados?.optanteMei === false ? 'Não optante' : 'Não consultado'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--m3-on-surface-variant)] flex items-center gap-1">
                <Calendar size={12} /> Data de opção
              </span>
              <span className="font-semibold text-[var(--m3-on-surface)] tabular-nums">
                {formatarDataIsoBr(dados?.dataInclusao)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--m3-on-surface-variant)] flex items-center gap-1">
                <Calendar size={12} /> Data de exclusão
              </span>
              <span className={`font-semibold tabular-nums ${dados?.dataExclusao ? 'text-[#B3261E]' : 'text-[var(--m3-on-surface)]'}`}>
                {formatarDataIsoBr(dados?.dataExclusao)}
              </span>
            </div>
            {dados?.porte && (
              <div className="flex items-center justify-between py-2">
                <span className="text-[var(--m3-on-surface-variant)]">Porte</span>
                <span className="font-semibold text-[var(--m3-on-surface)]">{dados.porte}</span>
              </div>
            )}
            <div className="flex items-center justify-between py-2">
              <span className="text-[var(--m3-on-surface-variant)]">Última consulta</span>
              <span className="font-semibold text-[var(--m3-on-surface)] tabular-nums">
                {formatarData(dados?.ultimaConsulta)}
              </span>
            </div>
          </div>

          {dados?.cnaePrincipal && (
            <div className="pt-2 border-t border-[#e9eef6]">
              <p className="text-[11px] font-medium text-[var(--m3-on-surface-variant)]">CNAE principal</p>
              <p className="mt-0.5 text-xs font-medium text-[var(--m3-on-surface)] leading-relaxed">{dados.cnaePrincipal}</p>
            </div>
          )}
        </div>

        {/* Alertas detectados */}
        {alertas.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--m3-on-surface)] tabular-nums">
              Alertas e divergências ({alertas.length})
            </h4>
            <div className="space-y-2">
              {alertas.map((alerta, idx) => (
                <div
                  key={idx}
                  className={`rounded-2xl p-3.5 text-xs ${
                    alerta.severidade === 'critico'
                      ? 'bg-[#FCE8E6] text-[#B3261E]'
                      : alerta.severidade === 'atencao'
                        ? 'bg-[#FEF7E0] text-[#7A4100]'
                        : 'bg-[#F0F4F9] text-[#444746]'
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5">
                    {alerta.severidade === 'info' ? <Info size={13} /> : <AlertTriangle size={13} />}
                    {alerta.titulo}
                  </p>
                  <p className="mt-1 opacity-90 leading-relaxed">{alerta.descricao}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cobertura */}
        <div>
          <h4 className="text-xs font-semibold text-[var(--m3-on-surface-variant)]">Cobertura do monitoramento</h4>
          <div className="mt-2.5 divide-y divide-[#f1f5f9] rounded-2xl bg-[#F8FAFD] px-4">
            {[
              ['Situação cadastral do CNPJ', situacao !== 'nao_monitorado'],
              ['Enquadramento no Simples / MEI', situacao !== 'nao_monitorado'],
              ['Datas de opção e exclusão', situacao !== 'nao_monitorado'],
              ['Débitos, certidões e e-CAC (requer certificado A1)', false],
            ].map(([label, ativo]) => (
              <div key={String(label)} className="flex items-center justify-between py-2.5">
                <span className="text-xs font-medium text-[var(--m3-on-surface)]">{label}</span>
                {ativo ? (
                  <CheckCircle2 size={16} className="text-[#137333] shrink-0" />
                ) : (
                  <CircleDashed size={16} className="text-[#C4C7C5] shrink-0" />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--m3-primary-container)]/60 p-4">
          <p className="text-xs font-semibold text-[var(--m3-on-primary-container)]">
            Fonte pública integrada ({dados?.fonte || 'BrasilAPI / CNPJ.ws'})
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--m3-on-primary-container)]/80">
            Os resultados ficam salvos automaticamente na ficha do cliente no Calc. Esta consulta utiliza dados públicos oficiais da Receita Federal e não substitui certidões ou acesso ao e-CAC.
          </p>
        </div>
      </div>
    </motion.aside>
  );
}
