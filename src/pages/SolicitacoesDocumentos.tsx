import { useEffect, useState } from 'react';
import PageHelp from '../components/PageHelp';
import { ArrowRight, Building2, CalendarClock, CheckCircle2, FileUp, Info, Send, ShieldCheck } from 'lucide-react';
import { ClienteSelector } from '../components/ClienteSelector';
import RecorrenciasSolicitacoesDocumentos from '../components/RecorrenciasSolicitacoesDocumentos';
import SolicitacoesDocumentosEscritorio from '../components/SolicitacoesDocumentosEscritorio';
import { useAuth } from '../contexts/AuthContext';
import { getClientePortalByClienteId, type ClientePortal } from '../services/tributosPortalService';
import type { Cliente, Page } from '../types';

interface Props {
  onNavigate: (page: Page) => void;
}

export default function SolicitacoesDocumentos({ onNavigate }: Props) {
  const { currentUser } = useAuth();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [portal, setPortal] = useState<ClientePortal | null>(null);
  const [carregandoPortal, setCarregandoPortal] = useState(false);
  const [aba, setAba] = useState<'avulsas' | 'recorrencias'>('avulsas');

  useEffect(() => {
    if (!cliente || !currentUser) {
      setPortal(null);
      setCarregandoPortal(false);
      return;
    }

    let ativo = true;
    setCarregandoPortal(true);
    setPortal(null);

    getClientePortalByClienteId(cliente.id, currentUser.uid)
      .then(resultado => {
        if (ativo) setPortal(resultado);
      })
      .catch(error => {
        console.error('Erro ao verificar acesso do cliente ao portal:', error);
        if (ativo) setPortal(null);
      })
      .finally(() => {
        if (ativo) setCarregandoPortal(false);
      });

    return () => { ativo = false; };
  }, [cliente, currentUser]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-20">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Solicitações de documentos</h1>
            <PageHelp title="Solicitações de documentos" description="Envie pedidos de arquivos ao portal do cliente e acompanhe as respostas em um só lugar." items={["Crie solicitações pontuais ou recorrentes.", "O cliente pode anexar arquivos ou informar que não houve movimento.", "Acompanhe pendências, respostas e documentos recebidos."]} />
          </div>
          <p className="mt-0.5 max-w-2xl text-[13px] text-slate-500">
            Solicite arquivos aos clientes e acompanhe o recebimento diretamente pelo Portal do Cliente.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-[var(--m3-success-container)] px-3.5 py-1.5 text-xs font-semibold text-[var(--m3-success)]">
          <ShieldCheck size={14} /> Envio protegido pelo portal
        </div>
      </div>

      <section className="m3-card p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-3 pb-4 border-b border-[var(--m3-surface-low)]">
          {[
            ['1', 'Selecione o cliente'],
            ['2', 'Crie a solicitação'],
            ['3', 'Receba e conclua'],
          ].map(([numero, texto]) => (
            <div key={numero} className="flex items-center gap-2.5 text-xs font-medium text-slate-600">
              <span className="flex size-6 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-[11px] font-bold text-[var(--m3-on-primary-container)]">{numero}</span>
              {texto}
            </div>
          ))}
        </div>

        <div>
          <div className="mb-3 flex items-center gap-2">
            <Building2 size={16} className="text-[var(--m3-primary)]" />
            <h2 className="text-[14px] font-semibold text-[var(--m3-on-surface)]">Cliente</h2>
          </div>
          <ClienteSelector
            clienteSelecionado={cliente}
            onClienteSelect={setCliente}
            label="Selecione a empresa que deverá enviar o documento"
          />
        </div>
      </section>

      {!cliente && (
        <section className="m3-card border-dashed px-6 py-16 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[var(--m3-surface-low)] text-slate-400">
            <FileUp size={22} />
          </div>
          <p className="mt-3.5 text-[15px] font-semibold text-[var(--m3-on-surface)]">Selecione um cliente para começar</p>
          <p className="mt-1 text-xs text-slate-500">As solicitações e os arquivos recebidos serão exibidos aqui.</p>
        </section>
      )}

      {cliente && carregandoPortal && (
        <section className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-xs font-semibold text-slate-400">
          <div className="mr-2 size-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
          Verificando o acesso ao portal...
        </section>
      )}

      {cliente && !carregandoPortal && !portal && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 md:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 shrink-0 text-amber-600" size={19} />
              <div>
                <p className="text-sm font-bold text-amber-900">Este cliente ainda não possui acesso ao portal</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-700">
                  Crie o acesso em Clientes → Portal do cliente. Depois disso, as solicitações aparecerão automaticamente para ele.
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('clientes')}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-700"
            >
              Ir para Clientes <ArrowRight size={14} />
            </button>
          </div>
        </section>
      )}

      {cliente && !carregandoPortal && portal && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="mb-6 flex flex-col gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-slate-900">{cliente.nome_empresa}</p>
              <p className="mt-1 text-xs text-slate-400">Acesso ativo: {portal.email}</p>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
              <CheckCircle2 size={12} /> Portal conectado
            </span>
          </div>
          <div className="mb-6 grid gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setAba('avulsas')}
              className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition ${aba === 'avulsas' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <Send size={14} /> Solicitações avulsas
            </button>
            <button
              type="button"
              onClick={() => setAba('recorrencias')}
              className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition ${aba === 'recorrencias' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <CalendarClock size={14} /> Recorrências
            </button>
          </div>

          {aba === 'avulsas' ? (
            <SolicitacoesDocumentosEscritorio
              clienteId={cliente.id}
              contadorUserId={portal.contadorUserId}
            />
          ) : (
            <RecorrenciasSolicitacoesDocumentos
              clienteId={cliente.id}
              clienteNome={cliente.nome_empresa}
              contadorUserId={portal.contadorUserId}
            />
          )}
        </section>
      )}
    </div>
  );
}
