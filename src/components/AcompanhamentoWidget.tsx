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

  const hasClientSelected = Boolean(form?.clienteId);

  return (
    <div className="relative">
      <h4 className="text-xs font-semibold text-[var(--m3-on-surface)] mb-2 flex items-center gap-2">
        Acompanhamento Externo
        <span className="size-1.5 bg-[var(--m3-primary)] rounded-full" />
      </h4>

      {!form.publicToken ? (
        <div className="space-y-3">
          <p className="text-[11px] text-[var(--m3-on-surface-variant)] leading-relaxed">
            Libere um link exclusivo para seu cliente acompanhar o progresso em tempo real sem precisar de senha.
          </p>
          <button
            type="button"
            disabled={!hasAccess}
            onClick={(e) => { e.stopPropagation(); generateToken(); }}
            className={`w-full py-2.5 px-4 rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              !hasAccess
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : hasClientSelected
                  ? 'bg-[var(--m3-primary)] hover:bg-[var(--m3-primary-hover)] text-white'
                  : 'bg-[#D3E3FD] hover:bg-[#c2d9fc] text-[#041E49]'
            }`}
          >
            <Zap size={13} />
            {hasAccess ? 'Ativar Link de Status' : 'Disponível nos Planos Superiores'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-center gap-2 bg-white border border-[#e5eaf2] px-3 py-2 rounded-full">
              <input
                readOnly
                value={`https://app.calcsistemas.com.br/processo/${form.publicToken}`}
                className="flex-1 bg-transparent border-0 text-[11px] font-medium text-[var(--m3-primary)] outline-none truncate"
              />
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--m3-primary)] hover:underline px-1.5 shrink-0"
              >
                <Copy size={11} />
                Copiar
              </button>
            </div>
            {form.publicToken && !processoId && (
              <p className="text-[11px] font-medium text-amber-700 bg-[#FEF7E0] px-3 py-2 rounded-xl text-center">
                Clique em &ldquo;Iniciar Processo&rdquo; para ativar o link.
              </p>
            )}
            <p className="text-[11px] text-[var(--m3-on-surface-variant)] leading-relaxed">
              O acesso é seguro e restrito a este tracking ID.
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={shareWhatsApp}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageSquare size={13} /> WhatsApp do Cliente
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (confirm('Desativar acesso público?')) setForm({ ...form, publicToken: undefined });
              }}
              className="text-[11px] font-medium text-[var(--m3-on-surface-variant)] hover:text-rose-600 transition-colors py-1.5 rounded-full hover:bg-rose-50/70 text-center"
            >
              Desativar acesso
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
