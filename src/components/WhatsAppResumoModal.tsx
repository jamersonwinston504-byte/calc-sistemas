import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, Phone, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  formatarTelefoneWhatsApp,
  gerarLinkWhatsApp,
  gerarMensagemWhatsAppObrigacao,
  type DadosMensagemWhatsAppObrigacao,
} from '../utils/whatsappObrigacao';

interface WhatsAppResumoModalProps {
  dados: DadosMensagemWhatsAppObrigacao;
  onClose: () => void;
}

export default function WhatsAppResumoModal({ dados, onClose }: WhatsAppResumoModalProps) {
  const [telefone, setTelefone] = useState(dados.clienteTelefone || '');
  const [mensagem, setMensagem] = useState(() => gerarMensagemWhatsAppObrigacao(dados));
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setTelefone(dados.clienteTelefone || '');
    setMensagem(gerarMensagemWhatsAppObrigacao(dados));
  }, [dados]);

  const telefoneValido = Boolean(formatarTelefoneWhatsApp(telefone));

  const handleCopiar = async () => {
    try {
      await navigator.clipboard.writeText(mensagem);
      setCopiado(true);
      toast.success('Mensagem copiada!');
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error('Não foi possível copiar a mensagem.');
    }
  };

  const handleAbrirWhatsApp = () => {
    const url = gerarLinkWhatsApp(telefone, mensagem);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="fixed inset-0 z-[360] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-[#eef2f6] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E6F4EA] text-[#137333]">
              <MessageCircle size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
                Avisar cliente no WhatsApp
              </h2>
              <p className="truncate text-xs text-[#5F6368]">
                {dados.clienteNome} · {dados.tituloObrigacao}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#5F6368] hover:bg-[var(--m3-surface-low)] transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div className="rounded-xl bg-[#E6F4EA]/70 px-4 py-3 text-xs text-[#137333] leading-relaxed">
            Obrigação anexada no Portal do Cliente com sucesso. A mensagem abaixo já foi montada com o resumo do pagamento — você pode editar se quiser e enviar em 1 clique.
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#5F6368]">
              WhatsApp do cliente
            </label>
            <div className="flex items-center gap-2 h-10 rounded-md bg-[var(--m3-surface-low)] px-3.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--m3-primary)]/20 transition-all">
              <Phone size={14} className="text-[#8E9196] shrink-0" />
              <input
                type="text"
                value={telefone}
                onChange={e => setTelefone(e.target.value)}
                placeholder="(82) 99999-9999 — opcional, você pode escolher o contato no WhatsApp"
                className="w-full bg-transparent text-sm font-medium text-[var(--m3-on-surface)] outline-none placeholder:text-[#8E9196] tabular-nums"
              />
            </div>
            {!telefoneValido && (
              <p className="text-[11px] text-[#5F6368]">
                Sem telefone cadastrado: ao clicar em enviar, o WhatsApp abrirá para você escolher o contato.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#5F6368]">
                Mensagem pronta
              </label>
              <button
                type="button"
                onClick={handleCopiar}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/50 transition-colors"
              >
                {copiado ? <Check size={12} /> : <Copy size={12} />}
                {copiado ? 'Copiada' : 'Copiar texto'}
              </button>
            </div>
            <textarea
              value={mensagem}
              onChange={e => setMensagem(e.target.value)}
              rows={11}
              className="w-full rounded-xl bg-[var(--m3-surface-low)] p-3.5 text-xs font-medium leading-relaxed text-[var(--m3-on-surface)] outline-none focus:bg-white focus:ring-2 focus:ring-[var(--m3-primary)]/20 transition-all resize-y"
            />
          </div>
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#eef2f6] bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-full bg-[var(--m3-surface-low)] px-5 text-xs font-semibold text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] transition-colors"
          >
            Agora não
          </button>
          <button
            type="button"
            onClick={handleAbrirWhatsApp}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#188038] px-5 text-xs font-semibold text-white hover:bg-[#137333] transition-colors"
          >
            <MessageCircle size={15} />
            Enviar no WhatsApp
            <ExternalLink size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
