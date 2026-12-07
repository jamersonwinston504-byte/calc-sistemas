import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  FileText, Download, CheckCircle2, Clock, AlertCircle,
  ExternalLink, LogOut, Bell, User, History, Filter,
  CheckCircle, Loader2, PlayCircle, Search, Calendar,
  ChevronRight, Building2, Briefcase, Phone, MessageSquare, MapPin, ShieldCheck
} from 'lucide-react';
import {
  collection, query, where, onSnapshot, doc, getDocs, updateDoc, serverTimestamp,
  orderBy, getDoc
} from 'firebase/firestore';
import { db, auth as firebaseAuth } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import { ClientePortal } from '../services/tributosPortalService';
import { Obrigacao, Processo } from '../types';
import { Page, OfficeData } from '../types';

interface PortalClienteProps {
  onNavigate?: (page: Page, data?: any) => void;
  officeData?: OfficeData | null;
}

function PortalCliente({ onNavigate, officeData: initialOfficeData }: PortalClienteProps) {
  const { currentUser } = useAuth();
  const [obrigacoes, setObrigacoes] = useState<Obrigacao[]>([]);
  const [processos, setProcessos] = useState<Processo[]>([]);
  const [loading, setLoading] = useState(true);
  const [portalInfo, setPortalInfo] = useState<ClientePortal | null>(null);
  const [officeData, setOfficeData] = useState<any>(initialOfficeData || null);
  const [officeLogo, setOfficeLogo] = useState<string | null>(null);

  // 1. Busca vínculo do portal para descobrir o clienteId
  useEffect(() => {
    if (!currentUser) return;

    const fetchPortal = async () => {
      try {
        const q = query(
          collection(db, 'clientes_portal'),
          where('id', '==', currentUser.uid)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const pInfo = { id: snap.docs[0].id, ...snap.docs[0].data() } as ClientePortal;
          setPortalInfo(pInfo);

          // Busca dados do Escritório (Whitelabel)
          if (pInfo.contadorUserId) {
            const userSnap = await getDoc(doc(db, 'usuarios', pInfo.contadorUserId));
            if (userSnap.exists()) {
              const userData = userSnap.data();
              setOfficeData(userData.officeData || null);
              setOfficeLogo(userData.officeLogo || null);
            }
          }
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error('Erro ao buscar portal:', err);
        setLoading(false);
      }
    };
    fetchPortal();
  }, [currentUser]);

  // 2. Escuta Obrigações e Processos
  useEffect(() => {
    if (!portalInfo) return;

    // Escuta Obrigações
    const qObrigacoes = query(
      collection(db, 'obrigacoes'),
      where('clienteId', '==', portalInfo.clienteId),
      where('exibirPortalCliente', '==', true)
    );

    const unsubObrigacoes = onSnapshot(qObrigacoes, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Obrigacao));
      setObrigacoes(docs.sort((a, b) => (a.dataVencimento || '').localeCompare(b.dataVencimento || '')));
      setLoading(false);
    });

    // Escuta Processos
    const qProcessos = query(
      collection(db, 'processos'),
      where('clienteId', '==', portalInfo.clienteId),
      where('exibirPortalCliente', '==', true)
    );

    const unsubProcessos = onSnapshot(qProcessos, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Processo));
      setProcessos(docs);
    });

    return () => {
      unsubObrigacoes();
      unsubProcessos();
    };
  }, [portalInfo]);

  const handleSair = () => {
    if (onNavigate) {
      onNavigate('login');
    }
    firebaseAuth.signOut();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-sm font-bold text-slate-400 animate-pulse">Acessando Portal...</p>
        </div>
      </div>
    );
  }

  if (!portalInfo && !loading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          className="w-20 h-20 bg-slate-100 rounded-xl flex items-center justify-center mb-6 text-slate-300">
          <AlertCircle size={40} />
        </motion.div>
        <h1 className="text-2xl font-bold text-slate-800 ">Acesso Restrito ao Portal</h1>
        <p className="text-slate-500 mt-2 max-w-sm leading-relaxed">Sua conta não possui permissão para acessar o Portal do Cliente. Entre em contato com seu escritório de contabilidade.</p>
        <button onClick={handleSair} className="mt-10 px-8 py-3.5 bg-slate-900 hover:bg-black text-white font-bold rounded-lg transition-all shadow-xl shadow-slate-200">Sair do Sistema</button>
      </div>
    );
  }

  const calcularProgresso = (p: Processo) => {
    const total = p.etapas?.length || 0;
    if (total === 0) return 0;
    const concluidas = p.etapas?.filter(e => e.concluido).length || 0;
    return Math.round((concluidas / total) * 100);
  };

  const getMesRef = (t: Obrigacao) => {
    if ((t as any).mesCompetencia) {
      const [ano, mes] = (t as any).mesCompetencia.split('-');
      const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      return `${meses[parseInt(mes) - 1]}/${ano}`;
    }
    return 'Atual';
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-20">
      {/* Header Premium */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            {officeLogo ? (
              <img src={officeLogo} alt="Logo" className="h-10 w-auto object-contain" />
            ) : (
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white border border-blue-500/50 shadow-sm">
                <Building2 size={20} />
              </div>
            )}
            <div>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">Calc <span className="text-blue-600">Portal</span></h1>
              <p className="text-[10px] font-bold text-slate-400 ">{officeData?.companyName || 'Portal do Cliente'}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="w-3 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <p className="text-[10px] font-bold text-slate-600 ">Conectado</p>
            </div>
            <button onClick={handleSair} title="Sair" className="w-10 h-10 flex items-center justify-center bg-white border border-slate-200 text-slate-400 rounded-lg hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 transition-all">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        {/* Boas-vindas */}
        <div className="mb-12">
          <h2 className="text-2xl font-bold text-slate-900 ">Olá, {portalInfo?.nomeEmpresa}!</h2>
          <p className="text-sm font-medium text-slate-500 mt-1">Confira o status das suas obrigações e processos abaixo.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Coluna Principal: Obrigações */}
          <div className="lg:col-span-2 space-y-8">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-slate-800">
                <Calendar className="text-blue-600" size={18} />
                <h3 className="text-lg font-bold ">Impostos e Obrigações</h3>
              </div>
              <span className="text-[10px] font-bold text-slate-400 bg-white px-2 py-1 rounded-lg border border-slate-100">{obrigacoes.length} ITENS</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="md:hidden divide-y divide-slate-100">
                {obrigacoes.length === 0 && (
                  <div className="py-16 text-center px-4">
                    <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-200"><History size={24} /></div>
                    <p className="text-sm font-bold text-slate-300 italic">Nenhuma obrigaÃ§Ã£o pendente no portal.</p>
                  </div>
                )}
                {obrigacoes.map(t => {
                  const isConcluido = t.status === 'concluido';
                  const isAtrasado = t.dataVencimento && t.dataVencimento < new Date().toISOString().split('T')[0] && !isConcluido;
                  return (
                    <div key={t.id} className="p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shadow-sm shrink-0 ${isConcluido ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-blue-50 text-blue-600 border border-blue-100'}`}>
                          {isConcluido ? <CheckCircle size={18} /> : <Clock size={18} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-800 leading-tight">{t.titulo}</p>
                          <p className="text-[10px] font-bold text-slate-400 mt-1">{getMesRef(t)}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[9px] font-bold ${isConcluido ? 'bg-emerald-100 text-emerald-700' :
                          isAtrasado ? 'bg-rose-100 text-rose-700' :
                          t.status === 'aguardando_cliente' ? 'bg-amber-100 text-amber-700' :
                          'bg-blue-100 text-blue-700'
                          }`}>
                          {isConcluido ? 'ConcluÃ­do' : isAtrasado ? 'Atrasado' : t.status === 'aguardando_cliente' ? 'Aguardando VocÃª' : 'Em AnÃ¡lise'}
                        </span>
                        <span className={`text-xs font-bold ${isAtrasado ? 'text-rose-600' : 'text-slate-600'}`}>
                          {t.dataVencimento ? new Date(t.dataVencimento + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem data'}
                        </span>
                      </div>

                      <div>
                        {isConcluido && t.tipoObrigacao === 'Pagamento' && t.linkDocumento ? (
                          <button
                            onClick={async () => {
                              try {
                                let ip = 'NÃ£o identificado';
                                try {
                                  const res = await fetch('https://api.ipify.org?format=json');
                                  const data = await res.json();
                                  ip = data.ip;
                                } catch (e) { }

                                const tRef = doc(db, 'obrigacoes', t.id);
                                await updateDoc(tRef, {
                                  lidoEm: new Date().toISOString(),
                                  lidoPor: portalInfo?.nomeEmpresa || 'Cliente',
                                  ipLeitura: ip,
                                  updatedAt: serverTimestamp()
                                });

                                window.open(t.linkDocumento, '_blank');
                              } catch (err) {
                                console.error('Erro ao confirmar ciÃªncia:', err);
                                window.open(t.linkDocumento!, '_blank');
                              }
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded-lg transition-all active:scale-95 shadow-sm"
                          >
                            <Download size={14} /> Baixar guia
                          </button>
                        ) : isConcluido && t.semMovimento ? (
                          <div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-500 rounded-lg text-[9px] font-bold border border-slate-200">
                              <AlertCircle size={10} /> Sem movimento
                            </span>
                            {t.justificativaSemMovimento && (
                              <p className="text-[9px] text-slate-400 mt-1 italic leading-tight">
                                {t.justificativaSemMovimento}
                              </p>
                            )}
                          </div>
                        ) : (
                          <button disabled className="px-4 py-2 bg-slate-50 text-slate-300 text-[10px] font-bold rounded-lg border border-slate-100 ">
                            Aguardando
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50/50 border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 ">Obrigação / Referência</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 ">Vencimento</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 ">Status</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {obrigacoes.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-20 text-center">
                          <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-200"><History size={24} /></div>
                          <p className="text-sm font-bold text-slate-300 italic">Nenhuma obrigação pendente no portal.</p>
                        </td>
                      </tr>
                    )}
                    {obrigacoes.map(t => {
                      const isConcluido = t.status === 'concluido';
                      const isAtrasado = t.dataVencimento && t.dataVencimento < new Date().toISOString().split('T')[0] && !isConcluido;
                      return (
                        <tr key={t.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-10 h-10 rounded-lg flex items-center justify-center shadow-sm ${isConcluido ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-blue-50 text-blue-600 border border-blue-100'}`}>
                                {isConcluido ? <CheckCircle size={18} /> : <Clock size={18} />}
                              </div>
                              <div>
                                <p className="text-sm font-bold text-slate-800">{t.titulo}</p>
                                <p className="text-[10px] font-bold text-slate-400 ">{getMesRef(t)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <p className={`text-xs font-bold ${isAtrasado ? 'text-rose-600' : 'text-slate-600'}`}>
                              {t.dataVencimento ? new Date(t.dataVencimento + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem data'}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[9px] font-bold ${isConcluido ? 'bg-emerald-100 text-emerald-700' :
                              isAtrasado ? 'bg-rose-100 text-rose-700' :
                              t.status === 'aguardando_cliente' ? 'bg-amber-100 text-amber-700' :
                              'bg-blue-100 text-blue-700'
                              }`}>
                              {isConcluido ? 'Concluído' : isAtrasado ? 'Atrasado' : t.status === 'aguardando_cliente' ? 'Aguardando Você' : 'Em Análise'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            {isConcluido && t.tipoObrigacao === 'Pagamento' && t.linkDocumento ? (
                              <div className="flex flex-col items-end gap-1">
                                <button
                                  onClick={async () => {
                                    try {
                                      let ip = 'Não identificado';
                                      try {
                                        const res = await fetch('https://api.ipify.org?format=json');
                                        const data = await res.json();
                                        ip = data.ip;
                                      } catch (e) { }

                                      const tRef = doc(db, 'obrigacoes', t.id);
                                      await updateDoc(tRef, {
                                        lidoEm: new Date().toISOString(),
                                        lidoPor: portalInfo?.nomeEmpresa || 'Cliente',
                                        ipLeitura: ip,
                                        updatedAt: serverTimestamp()
                                      });

                                      window.open(t.linkDocumento, '_blank');
                                    } catch (err) {
                                      console.error('Erro ao confirmar ciência:', err);
                                      window.open(t.linkDocumento!, '_blank');
                                    }
                                  }}
                                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded-lg transition-all active:scale-95 shadow-sm">
                                  <Download size={14} /> Baixar guia
                                </button>
                                {t.lidoEm ? (
                                  <span className="text-[9px] font-bold text-emerald-500 flex items-center gap-1">
                                    <CheckCircle2 size={10} /> Ciência em {new Date(t.lidoEm).toLocaleDateString('pt-BR')} às {new Date(t.lidoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-bold text-amber-500 animate-pulse">
                                    Ciência Pendente
                                  </span>
                                )}
                              </div>
                            ) : isConcluido && t.semMovimento ? (
                              <div className="text-right">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-500 rounded-lg text-[9px] font-bold border border-slate-200">
                                  <AlertCircle size={10} /> Sem movimento
                                </span>
                                {t.justificativaSemMovimento && (
                                  <p className="text-[9px] text-slate-400 mt-1 italic max-w-[150px] leading-tight text-right">
                                    {t.justificativaSemMovimento}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <button disabled className="px-4 py-2 bg-slate-50 text-slate-300 text-[10px] font-bold rounded-lg border border-slate-100 ">
                                Aguardando
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {obrigacoes.length > 0 && (
                <div className="p-4 bg-slate-50/50 border-t border-slate-50 text-center">
                  <p className="text-[10px] font-bold text-slate-400 ">Mantenha seus impostos em dia para evitar multas e juros.</p>
                </div>
              )}
            </div>
          </div>

          {/* Coluna Lateral: Processos */}
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-2">
              <Briefcase className="text-blue-600" size={18} />
              <h3 className="text-lg font-bold text-slate-800 ">Seus Processos</h3>
            </div>

            <div className="space-y-4">
              {processos.length === 0 && (
                <div className="bg-white border-2 border-dashed border-slate-200 rounded-xl p-8 text-center">
                  <p className="text-sm font-bold text-slate-300 italic">Nenhum processo em andamento.</p>
                </div>
              )}
              {processos.map(p => {
                const progresso = calcularProgresso(p);
                return (
                  <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-start justify-between mb-4">
                      <div className="w-10 h-10 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400">
                        <PlayCircle size={20} />
                      </div>
                      <span className={`px-2 py-1 rounded-lg text-[9px] font-bold ${progresso === 100 ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                        {progresso}%
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-800 line-clamp-1">{p.titulo}</h4>
                    <p className="text-[10px] text-slate-400 mt-1 font-medium">{p.etapas?.filter(e => e.concluido).length} de {p.etapas?.length} etapas concluídas</p>

                    <div className="mt-4 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progresso}%` }}
                        className={`h-full ${progresso === 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h4 className="font-bold text-slate-800 text-sm">Meu Escritório</h4>
                <ShieldCheck className="text-blue-500 w-4 h-4" />
              </div>
              <div className="p-6 space-y-5">
                <div className="flex items-center gap-4">
                  {officeLogo ? (
                    <img src={officeLogo} alt="Logo" className="w-12 h-12 object-contain bg-slate-50 p-2 rounded-lg border border-slate-100" />
                  ) : (
                    <div className="w-12 h-12 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400 border border-slate-100">
                      <Building2 size={20} />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-bold text-slate-800 leading-tight ">
                      {officeData?.companyName || 'Seu Contador'}
                    </p>
                    <p className="text-[10px] font-bold text-slate-400 mt-0.5">Gestor de Contas</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <a
                    href={`https://wa.me/${(officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-100 transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <MessageSquare size={16} />
                      <span className="text-[11px] font-bold ">WhatsApp Oficial</span>
                    </div>
                    <ChevronRight size={14} className="opacity-0 group-hover:opacity-100 transition-all" />
                  </a>

                  <a
                    href={`tel:${(officeData?.phone || '').toString().replace(/\D/g, '')}`}
                    className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-100 transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <Phone size={16} />
                      <span className="text-[11px] font-bold ">Ligar no Escritório</span>
                    </div>
                    <ChevronRight size={14} className="opacity-0 group-hover:opacity-100 transition-all" />
                  </a>
                </div>

                <div className="pt-2">
                  <p className="text-[9px] font-bold text-slate-300 text-center leading-relaxed">
                    Atendimento de Segunda a Sexta<br />das 08h às 18h
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Botão flutuante Notificações */}
      <button className="fixed bottom-8 right-8 w-14 h-14 bg-white border border-slate-200 rounded-xl shadow-xl flex items-center justify-center text-blue-600 hover:scale-110 transition-all z-40 group">
        <Bell size={20} className="group-hover:animate-bounce" />
        <div className="absolute top-0 right-0 w-3 h-3 bg-rose-500 rounded-full border-2 border-white" />
      </button>
    </div>
  );
}

export default PortalCliente;
