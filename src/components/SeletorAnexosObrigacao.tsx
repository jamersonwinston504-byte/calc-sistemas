import { useId } from 'react';
import { FileCheck, Plus, Star, Upload, X } from 'lucide-react';
import {
  ROTULOS_ANEXO_PADRAO,
  detectarRotuloAnexo,
} from '../utils/anexosObrigacao';

export interface ArquivoPendenteAnexo {
  id: string;
  file: File;
  rotulo: string;
  tipoDocumento: 'guia' | 'folha' | 'declaracao' | 'recibo' | 'outros';
  prioridadePrincipal: number;
  principal: boolean;
}

export function criarArquivosPendentes(
  files: FileList | File[],
  existentes: ArquivoPendenteAnexo[] = [],
): ArquivoPendenteAnexo[] {
  const lista = Array.from(files);
  const novos: ArquivoPendenteAnexo[] = lista.map((file, idx) => {
    const det = detectarRotuloAnexo(file.name);
    return {
      id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      file,
      rotulo: det.rotulo,
      tipoDocumento: det.tipoDocumento,
      prioridadePrincipal: det.prioridadePrincipal,
      principal: false,
    };
  });

  const combinados = [...existentes, ...novos];
  if (combinados.length === 0) return [];

  // Mantém principal já escolhido manualmente ou promove o de maior prioridade (ex: Guia de pagamento)
  const jaTemPrincipal = existentes.some(a => a.principal);
  if (jaTemPrincipal) {
    const principalAtual = combinados.find(a => a.principal);
    const novoMaisForte = novos.find(n => n.prioridadePrincipal > (principalAtual?.prioridadePrincipal ?? 0));
    if (!novoMaisForte) return combinados;
    return combinados.map(a => ({ ...a, principal: a.id === novoMaisForte.id }));
  }

  let bestIdx = 0;
  let bestScore = -1;
  combinados.forEach((item, idx) => {
    if (item.prioridadePrincipal > bestScore) {
      bestScore = item.prioridadePrincipal;
      bestIdx = idx;
    }
  });
  return combinados.map((item, idx) => ({ ...item, principal: idx === bestIdx }));
}

interface SeletorAnexosObrigacaoProps {
  arquivos: ArquivoPendenteAnexo[];
  onChange: (proximos: ArquivoPendenteAnexo[]) => void;
  tituloVazio?: string;
  subtituloVazio?: string;
}

export default function SeletorAnexosObrigacao({
  arquivos,
  onChange,
  tituloVazio = 'Clique ou arraste um ou mais documentos',
  subtituloVazio = 'Ex.: Guia DAS + Declaração + Recibo, ou Recibos + Resumo + Extrato (PDF ou imagem)',
}: SeletorAnexosObrigacaoProps) {
  const inputId = useId();

  const handleAddFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onChange(criarArquivosPendentes(files, arquivos));
  };

  const handleRemove = (id: string) => {
    const restantes = arquivos.filter(a => a.id !== id);
    if (restantes.length > 0 && !restantes.some(a => a.principal)) {
      restantes[0] = { ...restantes[0], principal: true };
    }
    onChange(restantes);
  };

  const handleSetPrincipal = (id: string) => {
    onChange(arquivos.map(a => ({ ...a, principal: a.id === id })));
  };

  const handleChangeRotulo = (id: string, rotulo: string) => {
    onChange(arquivos.map(a => (a.id === id ? { ...a, rotulo } : a)));
  };

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault();
          handleAddFiles(e.dataTransfer.files);
        }}
        className={`border border-dashed rounded-2xl p-5 transition-all text-center ${
          arquivos.length > 0
            ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/25'
            : 'border-[#C4C7C5] bg-[var(--m3-surface)] hover:border-[var(--m3-primary)] hover:bg-[var(--m3-primary-container)]/20'
        }`}
      >
        <input
          type="file"
          id={inputId}
          multiple
          accept="application/pdf,image/png,image/jpeg,image/jpg"
          className="hidden"
          onChange={e => {
            handleAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <label htmlFor={inputId} className="cursor-pointer space-y-1.5 block">
          <div className="w-10 h-10 bg-white rounded-full shadow-[0_1px_3px_rgba(15,23,42,0.06)] flex items-center justify-center mx-auto">
            {arquivos.length > 0 ? (
              <FileCheck className="text-[var(--m3-primary)]" size={18} />
            ) : (
              <Upload className="text-[#5F6368]" size={18} />
            )}
          </div>
          {arquivos.length > 0 ? (
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[var(--m3-on-surface)]">
                {arquivos.length === 1
                  ? '1 arquivo pronto para envio'
                  : `${arquivos.length} arquivos selecionados na mesma obrigação`}
              </p>
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--m3-primary)]">
                <Plus size={12} /> Clique ou arraste para adicionar mais arquivos
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[var(--m3-on-surface)]">{tituloVazio}</p>
              <p className="text-[11px] text-[#5F6368]">{subtituloVazio}</p>
            </div>
          )}
        </label>
      </div>

      {arquivos.length > 0 && (
        <div className="space-y-1.5 rounded-xl bg-[var(--m3-surface)] p-2.5">
          {arquivos.map(item => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {item.principal ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--m3-primary-container)] px-2 py-0.5 text-[10px] font-semibold text-[var(--m3-on-primary-container)] shrink-0"
                    title="Documento principal"
                  >
                    <Star size={10} className="fill-current" /> Principal
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSetPrincipal(item.id)}
                    className="rounded-full bg-[var(--m3-surface-low)] px-2 py-0.5 text-[10px] font-medium text-[#5F6368] hover:bg-[var(--m3-primary-container)]/60 hover:text-[var(--m3-primary)] shrink-0 transition-colors"
                    title="Definir como arquivo principal"
                  >
                    Anexo
                  </button>
                )}

                <select
                  value={
                    (ROTULOS_ANEXO_PADRAO as readonly string[]).includes(item.rotulo)
                      ? item.rotulo
                      : 'Documento'
                  }
                  onChange={e => handleChangeRotulo(item.id, e.target.value)}
                  className="rounded-full bg-[var(--m3-surface-low)] px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-on-surface)] outline-none shrink-0"
                  title="Rótulo exibido ao cliente"
                >
                  {ROTULOS_ANEXO_PADRAO.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>

                <span className="truncate text-xs font-medium text-[var(--m3-on-surface)]" title={item.file.name}>
                  {item.file.name}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleRemove(item.id)}
                className="rounded-full p-1 text-[#8E9196] hover:bg-rose-50 hover:text-rose-600 transition-colors shrink-0"
                title="Remover arquivo"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
