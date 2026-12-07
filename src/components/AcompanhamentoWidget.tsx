import React from 'react';
import { Zap, MessageSquare, Copy } from 'lucide-react';

interface AcompanhamentoWidgetProps {
  form: any;
  setForm: (form: any) => void;
  hasAccess: boolean;
  processoId?: string;
  clienteNome?: string;
  clienteCelular?: string;
}

export const AcompanhamentoWidget: React.FC<AcompanhamentoWidgetProps> = ({ 
  form, setForm, hasAccess, clienteNome, clienteCelular, processoId 
}) => {
  const getWhatsAppNumber = () => {
    const digits = (clienteCelular || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.startsWith('55') ? digits : `55${digits}`;
  };

  const generateToken = () => {
    if (!hasAccess) return;
    const token = Array.from(crypto.getRandomValues(new Uint8Array(8)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    setForm({ ...form, publicToken: token });
  };

  const copyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = `https://app.calcsistemas.com.br/processo/${form.publicToken}`;
    navigator.clipboard.writeText(link);
    const btn = e.currentTarget as HTMLButtonElement;
    const originalText = btn.innerHTML;
    btn.innerHTML = 'Copiado!';
    setTimeout(() => { btn.innerHTML = originalText; }, 2000);
  };

  const shareWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = `https://app.calcsistemas.com.br/processo/${form.publicToken}`;
    const msg = `Olá! Acompanhe o status do seu processo (${clienteNome || form.titulo}) em tempo real através deste link seguro: ${link}`;
    const numero = getWhatsAppNumber();
    const url = numero ? `https://wa.me/${numero}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl relative overflow-hidden shadow-sm">
      <Zap className="absolute -right-2 -bottom-2 size-12 text-blue-500/5" />
      <h4 className="text-[10px] font-bold text-blue-600 mb-3 flex items-center gap-2">
        Acompanhamento Externo 
        <div className="size-1.5 bg-blue-600 rounded-full animate-pulse shadow-[0_0_8px_rgba(37,99,235,0.6)]" />
      </h4>

      {!form.publicToken ? (
        <div className="space-y-3">
          <p className="text-[10px] text-slate-500 font-medium leading-relaxed italic">
            Libere um link exclusivo para seu cliente acompanhar o progresso em tempo real sem precisar de senha.
          </p>
          <button 
            disabled={!hasAccess}
            onClick={(e) => { e.stopPropagation(); generateToken(); }}
            className={`w-full py-3 ${hasAccess ? 'bg-blue-600 hover:bg-blue-700' : 'bg-slate-200 cursor-not-allowed'} text-white rounded-xl text-[10px] font-bold flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95`}
          >
            {hasAccess ? 'Ativar Link de Status' : 'Disponível nos Planos Superiores'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 bg-white border border-blue-100 p-2 rounded-xl">
              <input 
                readOnly 
                value={`https://app.calcsistemas.com.br/processo/${form.publicToken}`}
                className="flex-1 bg-transparent border-none text-[10px] font-bold text-blue-600 outline-none truncate"
              />
              <button 
                onClick={copyLink}
                className="text-[9px] font-bold text-blue-600 hover:text-blue-800 px-2 transition-colors "
              >
                Copiar
              </button>
            </div>
            {form.publicToken && !processoId && (
              <p className="text-[9px] font-bold text-rose-500 bg-rose-50 p-2 rounded-lg border border-rose-100 animate-pulse text-center">
                ⚠️ Clique em "Salvar Alterações" para ativar.
              </p>
            )}
            <p className="text-[9px] text-slate-400 font-medium leading-relaxed">
              O acesso é seguro e restrito a este tracking ID.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-2 border-t border-blue-50">
            <button 
              onClick={shareWhatsApp}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[10px] font-bold flex items-center justify-center gap-2 transition-all shadow-md active:scale-95"
            >
              <MessageSquare size={12} /> WhatsApp do Cliente
            </button>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                if (confirm('Desativar acesso público?')) setForm({ ...form, publicToken: undefined });
              }}
              className="text-[9px] font-bold text-slate-400 hover:text-rose-500 transition-colors py-2 bg-slate-50 rounded-xl mt-1 text-center"
            >
              Desativar Acesso
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
