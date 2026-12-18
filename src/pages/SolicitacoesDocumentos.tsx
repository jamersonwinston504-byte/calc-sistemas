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
    <div className="mx-auto max-w-7xl space-y-6 pb-20">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-5 border-b border-slate-100 px-6 py-6 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-200">
              <FileUp size={23} />
            </div>
            <div>
              <div className="flex items-center gap-2"><h1 className="text-xl font-bold text-slate-900">Solicitações de documentos</h1><PageHelp title="Solicitações de documentos" description="Envie pedidos de arquivos ao portal do cliente e acompanhe as respostas em um só lugar." items={["Crie solicitações pontuais ou recorrentes.", "O cliente pode anexar arquivos ou informar que não houve movimento.", "Acompanhe pendências, respostas e documentos recebidos."]} /></div>
              <p className="mt-1 max-w-2xl text-sm text-slate-500">
                Solicite arquivos aos clientes e acompanhe o recebimento diretamente pelo Portal do Cliente.
              </p>
            </div>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-700">
            <ShieldCheck size={14} /> Envio protegido pelo acesso do cliente
          </div>
        </div>

        <div className="grid gap-3 bg-slate-50/60 px-6 py-4 md:grid-cols-3 md:px-8">
          {[
            ['1', 'Selecione o cliente'],
            ['2', 'Crie a solicitação'],
            ['3', 'Receba e conclua'],
          ].map(([numero, texto]) => (
            <div key={numero} className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <span className="flex size-6 items-center justify-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">{numero}</span>
              {texto}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <div className="mb-5 flex items-center gap-2">
          <Building2 size={17} className="text-blue-600" />
          <h2 className="text-sm font-bold text-slate-800">Cliente</h2>
        </div>
        <ClienteSelector
          clienteSelecionado={cliente}
          onClienteSelect={setCliente}
          label="Selecione a empresa que deverá enviar o documento"
        />
      </section>

      {!cliente && (
        <section className="rounded-2xl border-2 border-dashed border-slate-200 bg-white px-6 py-16 text-center">
          <FileUp className="mx-auto text-slate-200" size={42} />
          <p className="mt-4 text-sm font-bold text-slate-700">Selecione um cliente para começar</p>
          <p className="mt-1 text-xs text-slate-400">As solicitações e os arquivos recebidos serão exibidos aqui.</p>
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
