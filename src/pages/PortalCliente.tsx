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
      <div className="min-h-screen bg-[#F8FAFD] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-[#0B57D0] animate-spin" />
          <p className="text-sm font-medium text-[#747775] animate-pulse">Acessando portal...</p>
        </div>
      </div>
    );
  }

  if (!portalInfo && !loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFD] flex flex-col items-center justify-center p-6 text-center">
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-white rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-8 max-w-md w-full"
        >
          <div className="w-16 h-16 bg-[#F0F4F9] rounded-full flex items-center justify-center mx-auto mb-5 text-[#747775]">
            <AlertCircle size={32} />
          </div>
          <h1 className="text-xl font-semibold text-[#1F1F1F]">Acesso restrito ao portal</h1>
          <p className="text-[#444746] text-sm mt-2 leading-relaxed">Sua conta não possui permissão para acessar o Portal do Cliente. Entre em contato com seu escritório de contabilidade.</p>
          <button onClick={handleSair} className="mt-7 px-7 py-2.5 bg-[#0B57D0] hover:bg-[#0842A0] text-white text-sm font-medium rounded-full transition-all">Sair do sistema</button>
        </motion.div>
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
    <div className="min-h-screen bg-[#F8FAFD] font-sans text-[#1F1F1F] pb-20">
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-[#eef2f6] sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {officeLogo ? (
              <img src={officeLogo} alt="Logo" className="h-9 w-auto object-contain" />
            ) : (
              <div className="w-9 h-9 bg-[#D3E3FD] rounded-full flex items-center justify-center text-[#041E49]">
                <Building2 size={18} />
              </div>
            )}
            <div>
              <h1 className="text-base font-semibold text-[#1F1F1F] leading-tight">Calc <span className="text-[#0B57D0]">Portal</span></h1>
              <p className="text-[11px] font-medium text-[#747775]">{officeData?.companyName || 'Portal do Cliente'}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 bg-[#E6F4EA] rounded-full">
              <div className="w-2 h-2 rounded-full bg-[#137333] animate-pulse" />
              <p className="text-xs font-medium text-[#137333]">Conectado</p>
            </div>
            <button onClick={handleSair} title="Sair" className="w-9 h-9 flex items-center justify-center bg-[#F0F4F9] text-[#444746] rounded-full hover:bg-[#FCE8E6] hover:text-[#B3261E] transition-all">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        {/* Boas-vindas */}
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-[#1F1F1F] tracking-tight">Olá, {portalInfo?.nomeEmpresa}!</h2>
          <p className="text-sm text-[#444746] mt-1">Confira o status das suas obrigações e processos abaixo.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Coluna Principal: Obrigações */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#1F1F1F]">
                <Calendar className="text-[#0B57D0]" size={18} />
                <h3 className="text-base font-semibold">Impostos e obrigações</h3>
              </div>
              <span className="text-xs font-medium text-[#444746] bg-white px-3 py-1 rounded-full shadow-[0_1px_2px_rgba(15,23,42,0.04)] tabular-nums">{obrigacoes.length} itens</span>
            </div>

            <div className="bg-white border-0 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="md:hidden divide-y divide-[#f1f5f9]">
                {obrigacoes.length === 0 && (
                  <div className="py-16 text-center px-4">
                    <div className="w-12 h-12 bg-[#F0F4F9] rounded-full flex items-center justify-center mx-auto mb-3 text-[#747775]"><History size={22} /></div>
                    <p className="text-sm font-medium text-[#747775]">Nenhuma obrigação pendente no portal.</p>
                  </div>
                )}
                {obrigacoes.map(t => {
                  const isConcluido = t.status === 'concluido';
                  const isAtrasado = t.dataVencimento && t.dataVencimento < new Date().toISOString().split('T')[0] && !isConcluido;
                  return (
                    <div key={t.id} className="p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${isConcluido ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#D3E3FD] text-[#041E49]'}`}>
                          {isConcluido ? <CheckCircle size={17} /> : <Clock size={17} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#1F1F1F] leading-tight">{t.titulo}</p>
                          <p className="text-xs text-[#747775] mt-0.5 tabular-nums">{getMesRef(t)}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium ${isConcluido ? 'bg-[#E6F4EA] text-[#137333]' :
                          isAtrasado ? 'bg-[#FCE8E6] text-[#B3261E]' :
                          t.status === 'aguardando_cliente' ? 'bg-[#FEF7E0] text-[#7A4100]' :
                          'bg-[#D3E3FD] text-[#041E49]'
                          }`}>
                          {isConcluido ? 'Concluído' : isAtrasado ? 'Atrasado' : t.status === 'aguardando_cliente' ? 'Aguardando você' : 'Em análise'}
                        </span>
                        <span className={`text-xs font-medium tabular-nums ${isAtrasado ? 'text-[#B3261E]' : 'text-[#444746]'}`}>
                          {t.dataVencimento ? new Date(t.dataVencimento + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem data'}
                        </span>
                      </div>

                      <div>
                        {isConcluido && t.tipoObrigacao === 'Pagamento' && t.linkDocumento ? (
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
                            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-medium rounded-full transition-all"
                          >
                            <Download size={14} /> Baixar guia
                          </button>
                        ) : isConcluido && t.semMovimento ? (
                          <div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#F0F4F9] text-[#444746] rounded-full text-[11px] font-medium">
                              <AlertCircle size={11} /> Sem movimento
                            </span>
                            {t.justificativaSemMovimento && (
                              <p className="text-[11px] text-[#747775] mt-1 leading-tight">
                                {t.justificativaSemMovimento}
                              </p>
                            )}
                          </div>
                        ) : (
                          <button disabled className="px-4 py-1.5 bg-[#F0F4F9] text-[#747775] text-xs font-medium rounded-full">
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
                  <thead className="bg-[#F8FAFD] border-b border-[#eef2f6]">
                    <tr>
                      <th className="px-6 py-3.5 text-xs font-medium text-[#747775]">Obrigação / Referência</th>
                      <th className="px-6 py-3.5 text-xs font-medium text-[#747775]">Vencimento</th>
                      <th className="px-6 py-3.5 text-xs font-medium text-[#747775]">Status</th>
                      <th className="px-6 py-3.5 text-xs font-medium text-[#747775] text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f5f9]">
                    {obrigacoes.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-16 text-center">
                          <div className="w-12 h-12 bg-[#F0F4F9] rounded-full flex items-center justify-center mx-auto mb-3 text-[#747775]"><History size={22} /></div>
                          <p className="text-sm font-medium text-[#747775]">Nenhuma obrigação pendente no portal.</p>
                        </td>
                      </tr>
                    )}
                    {obrigacoes.map(t => {
                      const isConcluido = t.status === 'concluido';
                      const isAtrasado = t.dataVencimento && t.dataVencimento < new Date().toISOString().split('T')[0] && !isConcluido;
                      return (
                        <tr key={t.id} className="hover:bg-[#F8FAFD] transition-colors group">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${isConcluido ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#D3E3FD] text-[#041E49]'}`}>
                                {isConcluido ? <CheckCircle size={17} /> : <Clock size={17} />}
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-[#1F1F1F]">{t.titulo}</p>
                                <p className="text-xs text-[#747775] tabular-nums">{getMesRef(t)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <p className={`text-xs font-medium tabular-nums ${isAtrasado ? 'text-[#B3261E]' : 'text-[#444746]'}`}>
                              {t.dataVencimento ? new Date(t.dataVencimento + 'T12:00:00').toLocaleDateString('pt-BR') : 'Sem data'}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium ${isConcluido ? 'bg-[#E6F4EA] text-[#137333]' :
                              isAtrasado ? 'bg-[#FCE8E6] text-[#B3261E]' :
                              t.status === 'aguardando_cliente' ? 'bg-[#FEF7E0] text-[#7A4100]' :
                              'bg-[#D3E3FD] text-[#041E49]'
                              }`}>
                              {isConcluido ? 'Concluído' : isAtrasado ? 'Atrasado' : t.status === 'aguardando_cliente' ? 'Aguardando você' : 'Em análise'}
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
                                  className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#0B57D0] hover:bg-[#0842A0] text-white text-xs font-medium rounded-full transition-all"
                                >
                                  <Download size={13} /> Baixar guia
                                </button>
                                {t.lidoEm ? (
                                  <span className="text-[11px] font-medium text-[#137333] flex items-center gap-1 tabular-nums">
                                    <CheckCircle2 size={11} /> Ciência em {new Date(t.lidoEm).toLocaleDateString('pt-BR')} às {new Date(t.lidoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-medium text-[#B06000]">
                                    Ciência pendente
                                  </span>
                                )}
                              </div>
                            ) : isConcluido && t.semMovimento ? (
                              <div className="text-right">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#F0F4F9] text-[#444746] rounded-full text-[11px] font-medium">
                                  <AlertCircle size={11} /> Sem movimento
                                </span>
                                {t.justificativaSemMovimento && (
                                  <p className="text-[11px] text-[#747775] mt-1 max-w-[160px] ml-auto leading-tight text-right">
                                    {t.justificativaSemMovimento}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <button disabled className="px-4 py-1.5 bg-[#F0F4F9] text-[#747775] text-xs font-medium rounded-full">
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
                <div className="p-3.5 bg-[#F8FAFD] border-t border-[#f1f5f9] text-center">
                  <p className="text-xs text-[#747775]">Mantenha seus impostos em dia para evitar multas e juros.</p>
                </div>
              )}
            </div>
          </div>

          {/* Coluna Lateral: Processos */}
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <Briefcase className="text-[#0B57D0]" size={18} />
              <h3 className="text-base font-semibold text-[#1F1F1F]">Seus processos</h3>
            </div>

            <div className="space-y-3">
              {processos.length === 0 && (
                <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-8 text-center">
                  <p className="text-sm text-[#747775]">Nenhum processo em andamento.</p>
                </div>
              )}
              {processos.map(p => {
                const progresso = calcularProgresso(p);
                return (
                  <div key={p.id} className="bg-white border-0 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)] transition-all">
                    <div className="flex items-start justify-between mb-3">
                      <div className="w-9 h-9 bg-[#F0F4F9] rounded-full flex items-center justify-center text-[#0B57D0]">
                        <PlayCircle size={18} />
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums ${progresso === 100 ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#D3E3FD] text-[#041E49]'}`}>
                        {progresso}%
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#1F1F1F] line-clamp-1">{p.titulo}</h4>
                    <p className="text-xs text-[#747775] mt-1 tabular-nums">{p.etapas?.filter(e => e.concluido).length} de {p.etapas?.length} etapas concluídas</p>

                    <div className="mt-3.5 h-2 bg-[#F0F4F9] rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progresso}%` }}
                        className={`h-full rounded-full ${progresso === 100 ? 'bg-[#137333]' : 'bg-[#0B57D0]'}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-white border-0 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between">
                <h4 className="font-semibold text-[#1F1F1F] text-sm">Meu escritório</h4>
                <ShieldCheck className="text-[#0B57D0] w-4 h-4" />
              </div>
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  {officeLogo ? (
                    <img src={officeLogo} alt="Logo" className="w-11 h-11 object-contain bg-[#F8FAFD] p-1.5 rounded-xl" />
                  ) : (
                    <div className="w-11 h-11 bg-[#F0F4F9] rounded-xl flex items-center justify-center text-[#444746]">
                      <Building2 size={20} />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[#1F1F1F] leading-tight">
                      {officeData?.companyName || 'Seu Contador'}
                    </p>
                    <p className="text-xs text-[#747775] mt-0.5">Gestor de contas</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <a
                    href={`https://wa.me/${(officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-4 py-2.5 bg-[#E6F4EA] hover:bg-[#CEEAD6] text-[#137333] rounded-full transition-all group"
                  >
                    <div className="flex items-center gap-2.5">
                      <MessageSquare size={15} />
                      <span className="text-xs font-medium">WhatsApp oficial</span>
                    </div>
                    <ChevronRight size={14} className="opacity-70 group-hover:translate-x-0.5 transition-all" />
                  </a>

                  <a
                    href={`tel:${(officeData?.phone || '').toString().replace(/\D/g, '')}`}
                    className="flex items-center justify-between px-4 py-2.5 bg-[#F0F4F9] hover:bg-[#E1E7F0] text-[#1F1F1F] rounded-full transition-all group"
                  >
                    <div className="flex items-center gap-2.5">
                      <Phone size={15} />
                      <span className="text-xs font-medium">Ligar no escritório</span>
                    </div>
                    <ChevronRight size={14} className="opacity-70 group-hover:translate-x-0.5 transition-all" />
                  </a>
                </div>

                <div className="pt-2 border-t border-[#f1f5f9]">
                  <p className="text-[11px] text-[#747775] text-center leading-relaxed">
                    Atendimento de segunda a sexta<br />das 08h às 18h
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Botão flutuante Notificações */}
      <button className="fixed bottom-6 right-6 w-12 h-12 bg-white border-0 rounded-full shadow-[0_4px_16px_rgba(15,23,42,0.12)] flex items-center justify-center text-[#0B57D0] hover:bg-[#F0F4F9] transition-all z-40 group">
        <Bell size={19} />
        <div className="absolute top-0.5 right-0.5 w-2.5 h-2.5 bg-[#B3261E] rounded-full border-2 border-white" />
      </button>
    </div>
  );
}

export default PortalCliente;
