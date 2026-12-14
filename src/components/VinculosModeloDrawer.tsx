import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, Search, Users, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { toast } from 'react-hot-toast';
import { db, functions } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { Cliente, Funcionario, ModeloObrigacao, VinculoObrigacao } from '../types';

type FiltroStatus = 'todos' | 'vinculado' | 'nao';

interface VinculosModeloDrawerProps {
  modelo: ModeloObrigacao;
  clientes: Cliente[];
  funcionarios: Funcionario[];
  vinculos: VinculoObrigacao[];
  userData: any;
  onClose: () => void;
}

function competenciaInicialPadrao() {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  d.setDate(1);
  return d.toISOString().slice(0, 7);
}

function initials(nome: string) {
  return nome
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export default function VinculosModeloDrawer({
  modelo,
  clientes,
  funcionarios,
  vinculos,
  userData,
  onClose,
}: VinculosModeloDrawerProps) {
  const { currentUser } = useAuth();
  const [estados, setEstados] = useState<Record<string, boolean>>({});
  const [responsaveis, setResponsaveis] = useState<Record<string, string>>({});
  const [inicioPorCliente, setInicioPorCliente] = useState<Record<string, string>>({});
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [inicioControle, setInicioControle] = useState(competenciaInicialPadrao());
  const [responsavelLote, setResponsavelLote] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroStatus>('todos');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const proximosEstados: Record<string, boolean> = {};
    const proximosResponsaveis: Record<string, string> = {};
    const proximosInicio: Record<string, string> = {};

    clientes.forEach((cliente) => {
      const vinculo = vinculos.find((item) => item.modeloId === modelo.id && item.clienteId === cliente.id);
      proximosEstados[cliente.id] = vinculo?.status === 'ativo';
      proximosResponsaveis[cliente.id] = vinculo?.responsavelEspecificoId || '';
      proximosInicio[cliente.id] = vinculo?.startMonth || competenciaInicialPadrao();
    });

    setEstados(proximosEstados);
    setResponsaveis(proximosResponsaveis);
    setInicioPorCliente(proximosInicio);
    setSelecionados([]);
  }, [clientes, modelo.id, vinculos]);

  const vinculados = useMemo(() => Object.values(estados).filter(Boolean).length, [estados]);
  const naoVinculados = Math.max(0, clientes.length - vinculados);
  const cobertura = clientes.length ? Math.round((vinculados / clientes.length) * 100) : 0;

  const clientesFiltrados = useMemo(() => {
    const term = busca.toLowerCase().trim();

    return clientes.filter((cliente) => {
      const vinculado = !!estados[cliente.id];
      const matchBusca = !term
        || cliente.nome_empresa.toLowerCase().includes(term)
        || (cliente.cnpj || '').includes(term);
      const matchFiltro = filtro === 'todos'
        ? true
        : filtro === 'vinculado'
          ? vinculado
          : !vinculado;

      return matchBusca && matchFiltro;
    });
  }, [busca, clientes, estados, filtro]);

  const toggleCliente = (clienteId: string) => {
    setSelecionados((prev) => (
      prev.includes(clienteId)
        ? prev.filter((id) => id !== clienteId)
        : [...prev, clienteId]
    ));
  };

  const toggleTodosFiltrados = () => {
    const ids = clientesFiltrados.filter((cliente) => cliente.status !== 'inativo').map((cliente) => cliente.id);
    const todosSelecionados = ids.length > 0 && ids.every((id) => selecionados.includes(id));

    setSelecionados((prev) => (
      todosSelecionados
        ? prev.filter((id) => !ids.includes(id))
        : [...new Set([...prev, ...ids])]
    ));
  };

  const vincularSelecionados = async () => {
    if (!currentUser || selecionados.length === 0) return;

    const effectiveId = userData?.officeId || currentUser.uid;
    const vinculosAtivos = selecionados.map((clienteId) => `${clienteId}_${modelo.id}`);
    setSalvando(true);

    try {
      await Promise.all(selecionados.map(async (clienteId) => {
        const vinculoId = `${clienteId}_${modelo.id}`;
        const vinculoAtual = vinculos.find((item) => item.id === vinculoId);

        await setDoc(doc(db, 'vinculos_obrigacoes', vinculoId), {
          id: vinculoId,
          clienteId,
          modeloId: modelo.id,
          userId: effectiveId,
          status: 'ativo',
          autoGenerate: true,
          recorrencia: modelo.recorrencia || 'mensal',
          responsavelEspecificoId: responsavelLote || responsaveis[clienteId] || null,
          startMonth: inicioControle || inicioPorCliente[clienteId] || vinculoAtual?.startMonth,
          dataVinculo: vinculoAtual?.dataVinculo || serverTimestamp(),
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }));

      const gerarObrigacoes = httpsCallable(functions, 'gerarObrigacoes');
      await gerarObrigacoes({ competencia: inicioControle, vinculoIds: vinculosAtivos });

      toast.success('Vínculos salvos e obrigações geradas.');
      onClose();
    } catch (error) {
      console.error('Erro ao salvar vínculos do modelo:', error);
      toast.error('Erro ao salvar vínculos do modelo.');
    } finally {
      setSalvando(false);
    }
  };

  const desvincularSelecionados = () => {
    const vinculadosSelecionados = selecionados.filter((clienteId) => estados[clienteId]);
    if (vinculadosSelecionados.length === 0) {
      toast.error('Selecione ao menos um cliente vinculado.');
      return;
    }

    setEstados((prev) => {
      const next = { ...prev };
      vinculadosSelecionados.forEach((clienteId) => {
        next[clienteId] = false;
      });
      return next;
    });
    setSelecionados([]);
    toast('Vínculo marcado para exclusão. Clique em “Salvar alterações” para confirmar.');
  };

  const salvar = async () => {
    if (!currentUser) return;

    const effectiveId = userData?.officeId || currentUser.uid;
    setSalvando(true);

    try {
      await Promise.all(clientes.map(async (cliente) => {
        const vinculoId = `${cliente.id}_${modelo.id}`;
        const deveFicarAtivo = !!estados[cliente.id] && cliente.status !== 'inativo';
        const vinculoAtual = vinculos.find((item) => item.id === vinculoId);

        if (deveFicarAtivo) {
          await setDoc(doc(db, 'vinculos_obrigacoes', vinculoId), {
            id: vinculoId,
            clienteId: cliente.id,
            modeloId: modelo.id,
            userId: effectiveId,
            status: 'ativo',
            autoGenerate: true,
            recorrencia: modelo.recorrencia || 'mensal',
            responsavelEspecificoId: responsaveis[cliente.id] || null,
            startMonth: inicioPorCliente[cliente.id] || vinculoAtual?.startMonth || inicioControle,
            dataVinculo: vinculoAtual?.dataVinculo || serverTimestamp(),
            updatedAt: serverTimestamp(),
          }, { merge: true });
        } else if (vinculoAtual) {
          await setDoc(doc(db, 'vinculos_obrigacoes', vinculoId), {
            status: 'inativo',
            autoGenerate: false,
            updatedAt: serverTimestamp(),
          }, { merge: true });
        }
      }));

      toast.success('Vínculos do modelo atualizados.');
      onClose();
    } catch (error) {
      console.error('Erro ao salvar vínculos do modelo:', error);
      toast.error('Erro ao salvar vínculos do modelo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[280]"
        onClick={onClose}
      />

      <motion.aside
        initial={{ x: 520 }}
        animate={{ x: 0 }}
        exit={{ x: 520 }}
        transition={{ type: 'spring', damping: 28, stiffness: 220 }}
        className="fixed right-0 top-0 bottom-0 z-[290] flex w-full max-w-[980px] flex-col bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="border-b border-slate-100 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">Gerenciar vínculos</p>
              <h3 className="truncate text-base font-bold leading-snug text-slate-900">{modelo.titulo}</h3>
              <p className="mt-0.5 text-[11px] font-medium text-slate-400">{modelo.recorrencia || 'mensal'} · {modelo.departamentoPrincipal || 'Geral'}</p>
            </div>
            <button onClick={onClose} className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100">
              <X size={18} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { label: 'Vinculadas', value: vinculados },
              { label: 'Não vinculadas', value: naoVinculados },
              { label: 'Total', value: clientes.length },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                <p className="text-[10px] font-medium text-slate-400">{item.label}</p>
                <p className="mt-0.5 text-xl font-bold text-slate-900">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={cobertura === 100 ? 'h-full bg-emerald-500' : 'h-full bg-blue-500'} style={{ width: `${cobertura}%` }} />
          </div>
        </div>

        <div className="space-y-3 border-b border-slate-100 px-6 py-3">
          <div className="grid gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
                placeholder="Buscar empresa ou CNPJ..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-xs font-medium text-slate-700 outline-none transition-all focus:border-blue-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex gap-1.5">
            {([
              { id: 'todos', label: 'Todos' },
              { id: 'vinculado', label: 'Vinculados' },
              { id: 'nao', label: 'Não vinculados' },
            ] as { id: FiltroStatus; label: string }[]).map((item) => (
              <button
                key={item.id}
                onClick={() => setFiltro(item.id)}
                className={`rounded-lg border px-3 py-1 text-[10px] font-bold transition-all ${
                  filtro === item.id
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 grid grid-cols-[40px_90px_1fr_130px_150px_160px] items-center gap-3 border-b border-slate-100 bg-slate-50 px-6 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
            <button
              type="button"
              onClick={toggleTodosFiltrados}
              className={`h-4 w-4 rounded border ${clientesFiltrados.length > 0 && clientesFiltrados.every((cliente) => selecionados.includes(cliente.id)) ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-white'}`}
            />
            <span>Código</span>
            <span>Cliente</span>
            <span>Status</span>
            <span>Início</span>
            <span>Responsável</span>
          </div>

          {clientesFiltrados.length === 0 ? (
            <div className="py-16 text-center">
              <Users size={28} className="mx-auto mb-3 text-slate-200" />
              <p className="text-xs font-bold text-slate-400">Nenhum cliente encontrado</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-50">
              {clientesFiltrados.map((cliente) => {
                const vinculado = !!estados[cliente.id];
                const inativo = cliente.status === 'inativo';

                return (
                  <div
                    key={cliente.id}
                    onClick={() => !inativo && toggleCliente(cliente.id)}
                    className={`grid grid-cols-[40px_90px_1fr_130px_150px_160px] items-center gap-3 px-6 py-3.5 transition-colors ${inativo ? 'bg-slate-50 opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}
                  >
                    <button
                      type="button"
                      disabled={inativo}
                      onClick={(event) => { event.stopPropagation(); toggleCliente(cliente.id); }}
                      className={`h-4 w-4 rounded border transition-all disabled:cursor-not-allowed ${selecionados.includes(cliente.id) ? 'border-blue-600 bg-blue-600' : 'border-slate-300 bg-white'}`}
                    />

                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">
                        {initials(cliente.nome_empresa)}
                      </div>
                      <span className="truncate text-[11px] font-bold text-slate-500">{cliente.codigo || cliente.cnpj?.slice(0, 2) || '--'}</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-bold leading-snug text-slate-800">{cliente.nome_empresa}</p>
                      <p className="text-[10px] font-medium text-slate-400">{cliente.cnpj || 'sem CNPJ'} · {cliente.regime_tributario || 'Sem regime'}</p>
                    </div>

                    <span className={`justify-self-start rounded border px-2 py-1 text-[10px] font-bold ${vinculado ? 'border-blue-100 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-500'}`}>
                      {vinculado ? 'Vinculado' : 'Não vinculado'}
                    </span>

                    <input
                      type="month"
                      value={inicioPorCliente[cliente.id] || inicioControle}
                      disabled={inativo || !vinculado}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => setInicioPorCliente((prev) => ({ ...prev, [cliente.id]: event.target.value }))}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-600 outline-none disabled:bg-slate-50 disabled:text-slate-300"
                    />

                    <select
                      value={responsaveis[cliente.id] || ''}
                      disabled={inativo || !vinculado}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => setResponsaveis((prev) => ({ ...prev, [cliente.id]: event.target.value }))}
                      className="w-32 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-bold text-slate-600 outline-none disabled:bg-slate-50 disabled:text-slate-300"
                    >
                      <option value="">Equipe</option>
                      {funcionarios.map((funcionario) => (
                        <option key={funcionario.id} value={funcionario.id}>{funcionario.nome}</option>
                      ))}
                    </select>

                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid gap-3 border-t border-slate-100 px-6 py-4 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
              <span>{selecionados.length} item(ns) selecionado(s)</span>
              {selecionados.length > 0 && (
                <>
                  <button type="button" onClick={() => setSelecionados([])} className="text-blue-600 hover:underline">Limpar seleção</button>
                  <button type="button" onClick={desvincularSelecionados} className="text-rose-600 hover:underline">Excluir vínculo</button>
                </>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-[260px_180px_auto]">
              <select
                value={responsavelLote}
                onChange={(event) => setResponsavelLote(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
              >
                <option value="">Responsável pelo cliente no departamento</option>
                {funcionarios.map((funcionario) => (
                  <option key={funcionario.id} value={funcionario.id}>{funcionario.nome}</option>
                ))}
              </select>
              <input
                type="month"
                value={inicioControle}
                onChange={(event) => setInicioControle(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={vincularSelecionados}
                disabled={selecionados.length === 0 || salvando}
                className="rounded-lg bg-blue-600 px-5 py-2 text-xs font-bold text-white transition-all hover:bg-blue-700 disabled:opacity-50"
              >
                {salvando ? 'Salvando...' : 'Vincular'}
              </button>
            </div>
          </div>

          <div className="flex gap-2 lg:justify-end">
            <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-50">
              Fechar
            </button>
            <button
              type="button"
              onClick={salvar}
              disabled={salvando}
              className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-bold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {salvando ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </div>
      </motion.aside>
    </AnimatePresence>
  );
}
