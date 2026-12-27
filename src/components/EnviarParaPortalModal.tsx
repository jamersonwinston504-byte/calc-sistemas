// Modal para enviar um tributo calculado para o calendário do portal do cliente.
// Usado nas calculadoras fiscais após a apuração.

import { useState } from 'react';
import { X, Globe, Check } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { pushTributoToPortal, getCompetenciaAtual } from '../services/tributosPortalService';
import type { Cliente } from '../types';
import type { TributoCalendario } from '../services/tributosPortalService';

interface EnviarParaPortalModalProps {
 titulo: string;
 valorApurado: number;
 tipo: TributoCalendario['tipo'];
 origemCalculadora: string;
 clienteSelecionado: Cliente | null;
 /** Dia de vencimento padrão para este tributo (ex: 20 para DAS) */
 diaVencimentoPadrao?: number;
 /** Data já conhecida (YYYY-MM-DD), sobrescreve diaVencimentoPadrao */
 dataVencimentoInicial?: string;
 /** ID da obrigação no Calc (se já existir) */
 obrigacaoId?: string;
 onClose: () => void;
}

function getDataVencimentoPadrao(dia: number): string {
 const hoje = new Date();
 const ano = hoje.getFullYear();
 const mes = String(hoje.getMonth() + 1).padStart(2, '0');
 const diaStr = String(dia).padStart(2, '0');
 return `${ano}-${mes}-${diaStr}`;
}

export default function EnviarParaPortalModal({
 titulo,
 valorApurado,
 tipo,
 origemCalculadora,
 clienteSelecionado,
 diaVencimentoPadrao = 20,
 dataVencimentoInicial,
 obrigacaoId,
 onClose,
}: EnviarParaPortalModalProps) {
 const { currentUser } = useAuth();
 const [dataVencimento, setDataVencimento] = useState(dataVencimentoInicial || getDataVencimentoPadrao(diaVencimentoPadrao));
 const [valor, setValor] = useState(valorApurado > 0 ? String(valorApurado) : '');
 const [enviando, setEnviando] = useState(false);
 const [erro, setErro] = useState('');
 const [sucesso, setSucesso] = useState(false);
 const [tipoEnvioPortal, setTipoEnvioPortal] = useState<'original' | 'correcao' | 'complementar'>('original');
 const [observacaoCliente, setObservacaoCliente] = useState('');

 const handleEnviar = async () => {
 if (!currentUser) return;
 if (!clienteSelecionado) { setErro('Selecione um cliente na calculadora antes de enviar.'); return; }
 if (!dataVencimento) { setErro('Informe a data de vencimento.'); return; }

 setEnviando(true);
 setErro('');
 try {
 await pushTributoToPortal({
 clienteId: clienteSelecionado.id,
 contadorUserId: currentUser.uid,
 titulo: tipoEnvioPortal === 'original'
 ? titulo
 : `${tipoEnvioPortal === 'correcao' ? 'Correção' : 'Guia complementar'} - ${titulo}`,
 tipo,
 valorApurado: parseFloat(valor.replace(',', '.')) || 0,
 dataVencimento,
 competencia: getCompetenciaAtual(),
 origemCalculadora,
 obrigacaoId,
 tipoEnvioPortal,
 observacaoCliente: observacaoCliente.trim() || undefined,
 });
 setSucesso(true);
 } catch (err: any) {
 setErro(err?.message || 'Erro ao enviar para o portal.');
 } finally {
 setEnviando(false);
 }
 };

 return (
 <div
 className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[300] flex items-center justify-center p-4"
 onClick={e => { if (e.target === e.currentTarget) onClose(); }}
 >
 <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-5">
 {/* Header */}
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center">
 <Globe size={15} className="text-emerald-600" />
 </div>
 <h2 className="text-sm font-bold text-slate-900">Enviar para o Portal do Cliente</h2>
 </div>
 <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 transition-colors">
 <X size={16} />
 </button>
 </div>

 {sucesso ? (
 <div className="text-center py-4 space-y-3">
 <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto">
 <Check size={22} className="text-emerald-600" />
 </div>
 <p className="text-sm font-bold text-slate-900">Enviado com sucesso!</p>
 <p className="text-xs text-slate-500">
 O tributo aparecerá no calendário do cliente em{' '}
 <span className="font-semibold">clientes.calcsistemas.com.br</span>
 </p>
 <button
 onClick={onClose}
 className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg transition-colors"
 >
 Fechar
 </button>
 </div>
 ) : (
 <>
 {/* Resumo do tributo */}
 <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
 <div className="flex justify-between text-xs">
 <span className="text-slate-500 font-semibold">Tributo</span>
 <span className="text-slate-800 font-bold">{titulo}</span>
 </div>
 {valorApurado > 0 && (
 <div className="flex justify-between text-xs">
 <span className="text-slate-500 font-semibold">Valor apurado</span>
 <span className="text-slate-800 font-bold">
 {valorApurado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
 </span>
 </div>
 )}
 <div className="flex justify-between text-xs">
 <span className="text-slate-500 font-semibold">Cliente</span>
 <span className="text-slate-800 font-bold truncate max-w-[60%] text-right">
 {clienteSelecionado?.nome_empresa || (
 <span className="text-amber-600">Nenhum selecionado</span>
 )}
 </span>
 </div>
 </div>

 {/* Tipo de envio */}
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Tipo de envio</label>
 <select
 value={tipoEnvioPortal}
 onChange={e => setTipoEnvioPortal(e.target.value as any)}
 className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all bg-white"
 >
 <option value="original">Guia original</option>
 <option value="correcao">Correção de arquivo enviado</option>
 <option value="complementar">Guia complementar</option>
 </select>
 </div>

 {/* Valor (editável quando não vem de calculadora) */}
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Valor da guia (R$)</label>
 <input
 type="number"
 min="0"
 step="0.01"
 value={valor}
 onChange={e => setValor(e.target.value)}
 placeholder="0,00"
 className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all"
 />
 </div>

 {/* Data de vencimento */}
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Data de vencimento</label>
 <input
 type="date"
 value={dataVencimento}
 onChange={e => setDataVencimento(e.target.value)}
 className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all"
 />
 </div>

 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-1.5">Observação para o cliente</label>
 <textarea
 value={observacaoCliente}
 onChange={e => setObservacaoCliente(e.target.value)}
 placeholder="Ex: Substitui a guia enviada anteriormente ou complementa o valor já encaminhado."
 rows={3}
 className="w-full border border-slate-200 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all resize-none"
 />
 </div>

 {erro && (
 <p className="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-lg font-semibold">{erro}</p>
 )}

 <div className="flex gap-3">
 <button
 onClick={onClose}
 className="flex-1 py-2.5 border border-slate-200 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
 >
 Cancelar
 </button>
 <button
 onClick={handleEnviar}
 disabled={enviando || !clienteSelecionado}
 className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
 >
 {enviando ? (
 <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
 ) : (
 <Globe size={14} />
 )}
 {enviando ? 'Enviando...' : 'Enviar'}
 </button>
 </div>
 </>
 )}
 </div>
 </div>
 );
}
