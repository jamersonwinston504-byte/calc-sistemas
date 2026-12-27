import { useState, useEffect } from 'react';
import { db } from '../services/firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { Processo } from '../types';
import { motion } from 'motion/react';
import { 
 CheckCircle2, Circle, User, Building2, 
 Phone, Mail, ArrowRight, ShieldCheck, Zap, Calendar
} from 'lucide-react';

export default function AcompanhamentoPublico() {
 const [loading, setLoading] = useState(true);
 const [processo, setProcesso] = useState<Processo | null>(null);
 const [cliente, setCliente] = useState<any>(null);
 const [officeData, setOfficeData] = useState<any>(null);
 const [officeLogo, setOfficeLogo] = useState<string | null>(null);
 const [error, setError] = useState<string | null>(null);

 useEffect(() => {
 const fetchFullData = async () => {
 const token = window.location.pathname.split('/').filter(Boolean).pop();

 console.log('[Depuração] Iniciando busca. Token extraído:', token);

 if (!token || token === 'processo') {
 setError('Token inválido ou não fornecido.');
 setLoading(false);
 return;
 }

 try {
 // 1. Buscar o processo pelo Token
 console.log('[Depuração] Consultando Firestore por publicToken ==', token);
 const q = query(collection(db, 'processos'), where('publicToken', '==', token));
 const querySnap = await getDocs(q);

 if (querySnap.empty) {
 console.warn('[Depuração] Nenhum documento encontrado com este token no Firestore.');
 setError('Processo não encontrado ou link expirado (Erro: 404).');
 setLoading(false);
 return;
 }

 const docSnap = querySnap.docs[0];
 console.log('[Depuração] Sucesso! Processo encontrado no Firestore. ID:', docSnap.id);
 const procData = { id: docSnap.id, ...docSnap.data() } as Processo;
 
 // 1.5. Verificar Expiração
 if (procData.publicExpiresAt) {
 const expireDate = new Date(procData.publicExpiresAt);
 if (new Date() > expireDate) {
 console.warn('[Depuração] O link expirou em:', procData.publicExpiresAt);
 setError('Este link de acompanhamento expirou (prazo de 60 dias após a conclusão).');
 setLoading(false);
 return;
 }
 }

 setProcesso(procData);

 // 2. Buscar dados do Cliente
 if (procData.clienteId) {
 try {
 const cliSnap = await getDoc(doc(db, 'clientes', procData.clienteId));
 if (cliSnap.exists()) {
 setCliente(cliSnap.data());
 console.log('[Depuração] Cliente carregado:', cliSnap.data().nome_empresa);
 }
 } catch (e: any) {
 console.warn('[Depuração] Falha de permissão ao buscar dados do cliente vinculado:', e.code);
 }
 }

 // 3. Buscar o Office Data (Whitelabel)
 if (procData.userId) {
 try {
 const userSnap = await getDoc(doc(db, 'usuarios', procData.userId));
 if (userSnap.exists()) {
 const userData = userSnap.data();
 setOfficeData(userData.officeData);
 setOfficeLogo(userData.officeLogo || null);
 console.log('[Depuração] Whitelabel carregado:', userData.officeData?.companyName);
 }
 } catch (e: any) {
 console.warn('[Depuração] Falha de permissão ao buscar dados do escritório/whitelabel:', e.code);
 }
 }

 setLoading(false);
 } catch (err: any) {
 console.error('[Depuração] ERRO CRÍTICO NA BUSCA:', err);
 if (err.code === 'permission-denied') {
 setError('Acesso negado pelo servidor (Erro: 403). Entre em contato com seu contador.');
 } else {
 setError(`Erro técnico na sincronização: ${err.message || 'Verifique sua conexão.'}`);
 }
 setLoading(false);
 }
 };

 fetchFullData();
 }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFD]">
        <div className="flex flex-col items-center gap-4">
          <div className="size-10 border-3 border-[#D3E3FD] border-t-[#0B57D0] rounded-full animate-spin"></div>
          <p className="text-sm font-medium text-[#747775] animate-pulse">Sincronizando dados...</p>
        </div>
      </div>
    );
  }

  if (error || !processo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFD] p-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-2xl p-8 shadow-[0_1px_3px_rgba(15,23,42,0.04)] border-0 text-center"
        >
          <div className="size-16 bg-[#FCE8E6] rounded-full flex items-center justify-center mx-auto mb-6 text-[#B3261E]">
            <ShieldCheck size={32} />
          </div>
          <h1 className="text-xl font-semibold text-[#1F1F1F] mb-2">Link indisponível</h1>
          <p className="text-[#444746] text-sm leading-relaxed mb-5">
            {error || 'O link pode ter expirado ou o processo foi arquivado pelo seu contador.'}
          </p>
          <div className="p-4 bg-[#F0F4F9] rounded-2xl mb-6 text-xs text-[#444746] leading-relaxed">
            Dica: se você acabou de receber o link, peça ao seu contador para salvar as alterações do processo no sistema.
          </div>
          <button
            onClick={() => window.location.href = 'https://calcsistemas.com.br'}
            className="w-full bg-[#0B57D0] text-white font-medium text-sm py-3 rounded-full hover:bg-[#0842A0] transition-all"
          >
            Saber mais sobre o Calc
          </button>
        </motion.div>
      </div>
    );
  }

  const etapasConcluidas = processo.etapas?.filter(e => e.concluido).length || 0;
  const totalEtapas = processo.etapas?.length || 1;
  const percentual = Math.round((etapasConcluidas / totalEtapas) * 100);

  return (
    <div className="min-h-screen bg-[#F8FAFD] text-[#1F1F1F] font-sans pb-28 selection:bg-[#D3E3FD] selection:text-[#041E49]">
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-[#eef2f6] px-6 py-3.5">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            {officeLogo ? (
              <img src={officeLogo} alt={officeData?.companyName} className="h-9 w-auto object-contain" />
            ) : (
              <div className="size-9 bg-[#D3E3FD] rounded-full flex items-center justify-center text-[#041E49] font-semibold text-base">
                {officeData?.companyName?.charAt(0) || 'C'}
              </div>
            )}
            <div>
              <h3 className="text-sm font-semibold text-[#1F1F1F] leading-tight">
                {officeData?.companyName || 'Escritório Contábil'}
              </h3>
              <p className="text-[11px] font-medium text-[#0B57D0]">Portal do Cliente</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-[#E6F4EA] text-[#137333] px-3 py-1 rounded-full text-xs font-medium">
            <Zap size={12} fill="currentColor" /> Online
          </div>
        </div>
      </header>

      <main className="px-4 sm:px-6 py-8 max-w-2xl mx-auto space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden bg-white rounded-2xl p-6 sm:p-7 border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
        >
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="space-y-1">
                <p className="text-[#747775] text-xs font-medium">
                  Acompanhamento vinculado a {cliente?.nome_empresa || cliente?.nome || 'Cliente'}
                </p>
                <h1 className="text-xl sm:text-2xl font-semibold leading-tight text-[#1F1F1F] tracking-tight">
                  {processo.titulo}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[#444746] text-xs font-medium tabular-nums">
                <div className="flex items-center gap-1.5"><Calendar size={13} className="text-[#0B57D0]" /> Atualizado em {new Date().toLocaleDateString('pt-BR')}</div>
                <div className="flex items-center gap-1.5 text-[#137333]"><ShieldCheck size={13} /> Link seguro</div>
              </div>
            </div>
            <div className="relative size-24 shrink-0 flex items-center justify-center">
              <svg className="size-full transform -rotate-90">
                <circle cx="48" cy="48" r="40" stroke="currentColor" strokeWidth="7" fill="transparent" className="text-[#F0F4F9]" />
                <motion.circle
                  cx="48" cy="48" r="40" stroke="currentColor" strokeWidth="7" fill="transparent"
                  strokeLinecap="round"
                  strokeDasharray="251" initial={{ strokeDashoffset: 251 }}
                  animate={{ strokeDashoffset: 251 - (251 * percentual) / 100 }}
                  transition={{ duration: 1.2, ease: "easeOut" }} className="text-[#0B57D0]"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-semibold text-[#1F1F1F] tabular-nums">{percentual}%</span>
              </div>
            </div>
          </div>
        </motion.section>

        <section className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-semibold text-[#1F1F1F] flex items-center gap-2 tabular-nums">
              Linha do tempo <span className="text-[#C4C7C5]">/</span> {totalEtapas} etapas
            </h2>
          </div>
          <div className="space-y-3 relative">
            <div className="absolute left-6 top-8 bottom-8 w-px bg-[#e2e8f0]"></div>
            {processo.etapas?.map((etapa, idx) => {
              const prevDone = idx === 0 || processo.etapas![idx - 1].concluido;
              const isCurrent = !etapa.concluido && prevDone;
              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.07 }}
                  className={`relative pl-14 p-5 rounded-2xl border-0 transition-all ${
                    etapa.concluido
                      ? 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
                      : isCurrent
                        ? 'bg-white shadow-[0_4px_14px_rgba(15,23,42,0.07)] ring-1 ring-[#0B57D0]/25'
                        : 'bg-white/60 opacity-60'
                  }`}
                >
                  <div className={`absolute left-3.5 top-5 size-5 rounded-full z-10 flex items-center justify-center transition-colors ${
                    etapa.concluido ? 'bg-[#137333] text-white' : isCurrent ? 'bg-[#0B57D0] text-white animate-pulse' : 'bg-[#E2E8F0] text-white'
                  }`}>
                    {etapa.concluido ? <CheckCircle2 size={13} /> : <Circle size={9} fill="currentColor" />}
                  </div>
                  <div className="space-y-1">
                    <h3 className={`text-sm font-semibold leading-tight ${etapa.concluido ? 'text-[#747775] line-through' : 'text-[#1F1F1F]'}`}>{etapa.titulo}</h3>
                    <p className="text-xs text-[#444746] leading-relaxed max-w-md">{etapa.instrucoes || 'Processo em execução conforme cronograma técnico.'}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        <footer className="pt-4">
          <div className="bg-white rounded-2xl p-6 border-0 text-center space-y-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <p className="text-xs text-[#444746] font-medium">Dúvidas sobre o seu processo? Entre em contato com o escritório.</p>
            <div className="grid grid-cols-2 gap-3">
              <a
                href={`tel:${(officeData?.phone || officeData?.telefone || '').replace(/\D/g, '')}`}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#F0F4F9] hover:bg-[#E1E7F0] text-[#1F1F1F] text-xs font-medium transition-all ${!(officeData?.phone || officeData?.telefone) && 'opacity-50 pointer-events-none'}`}
              >
                <Phone size={14} /> Ligar
              </a>
              <a
                href={`https://wa.me/${((officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '').startsWith('55') ? '' : '55')}${(officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '')}?text=${encodeURIComponent('Olá! Gostaria de falar sobre o acompanhamento do meu processo.')}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#137333] hover:bg-[#0F5D29] text-white text-xs font-medium transition-all ${!(officeData?.whatsapp || officeData?.phone || '').toString().replace(/\D/g, '') && 'opacity-50 pointer-events-none'}`}
              >
                <Mail size={14} /> WhatsApp
              </a>
            </div>
          </div>
        </footer>
      </main>

      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-2xl bg-white/95 backdrop-blur-md px-4 py-3 rounded-full shadow-[0_6px_20px_rgba(15,23,42,0.1)] flex items-center justify-between border-0 no-print">
        <div className="pl-2">
          <p className="text-[10px] font-medium text-[#0B57D0]">Tecnologia por</p>
          <h5 className="text-[#1F1F1F] font-semibold text-xs leading-tight">Calc Sistemas</h5>
        </div>
        <button onClick={() => window.print()} className="bg-[#0B57D0] hover:bg-[#0842A0] text-white px-5 py-2 rounded-full text-xs font-medium transition-all flex items-center gap-2">
          Imprimir <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
