import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Plus, Trash2, Pencil, Check, X,
  Settings2, Landmark, Tag, Target,
  ChevronRight, AlertCircle, BookOpen
} from 'lucide-react';
import {
  ContaBancaria, CategoriaConfig, CentroCusto,
  DREGrupo, FinanceiroConfig
} from '../types';

interface Props {
  contas: ContaBancaria[];
  config: FinanceiroConfig;
  onSaveConta: (conta: any) => Promise<void>;
  onDeleteConta: (id: string) => Promise<void>;
  onSaveConfig: (config: Partial<FinanceiroConfig>) => Promise<void>;
  onEditConta: (conta: ContaBancaria) => void;
}

const GRUPOS_DRE: { id: DREGrupo; label: string }[] = [
  { id: 'receita_bruta', label: 'Receita Bruta' },
  { id: 'impostos_receita', label: 'Impostos sobre Receita' },
  { id: 'despesas_pessoal', label: 'Despesas com Pessoal' },
  { id: 'despesas_operacionais', label: 'Despesas Operacionais' },
  { id: 'outros', label: 'Outros' },
];

export function FinanceiroSettings({
  contas, config, onSaveConta, onDeleteConta, onSaveConfig, onEditConta
}: Props) {
  const [activeTab, setActiveTab] = useState<'contas' | 'categorias' | 'centros' | 'regime'>('contas');

  // States para novas entradas
  const [newCat, setNewCat] = useState({ nome: '', tipo: 'receita' as 'receita' | 'despesa', grupo: 'receita_bruta' as DREGrupo });
  const [newCentro, setNewCentro] = useState('');
  const [salvandoRegime, setSalvandoRegime] = useState(false);

  const handleAddCategory = async () => {
    if (!newCat.nome.trim()) return;
    const cat: CategoriaConfig = {
      id: crypto.randomUUID(),
      nome: newCat.nome.trim(),
      tipo: newCat.tipo,
      grupoDRE: newCat.grupo,
    };
    await onSaveConfig({ categorias: [...(config.categorias || []), cat] });
    setNewCat({ nome: '', tipo: 'receita', grupo: 'receita_bruta' });
  };

  const handleDeleteCategory = async (id: string) => {
    if (!confirm('Excluir esta categoria?')) return;
    await onSaveConfig({ categorias: config.categorias.filter(c => c.id !== id) });
  };

  const handleAddCentro = async () => {
    if (!newCentro.trim()) return;
    const centro: CentroCusto = {
      id: crypto.randomUUID(),
      nome: newCentro.trim(),
    };
    await onSaveConfig({ centrosCusto: [...(config.centrosCusto || []), centro] });
    setNewCentro('');
  };

  const handleDeleteCentro = async (id: string) => {
    if (!confirm('Excluir este centro de custo?')) return;
    await onSaveConfig({ centrosCusto: config.centrosCusto.filter(c => c.id !== id) });
  };

  const handleSaveRegime = async (regime: 'competencia' | 'caixa') => {
    setSalvandoRegime(true);
    try {
      await onSaveConfig({ regime });
    } finally {
      setSalvandoRegime(false);
    }
  };

  return (
    <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl overflow-hidden min-h-[500px] flex flex-col md:flex-row">
      {/* Sidebar de Navegação */}
      <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#eef2f6] bg-[#F8FAFD] p-4 space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--m3-on-surface-variant)] px-3 mb-3 flex items-center gap-2">
          <Settings2 size={13} /> Configurações
        </p>

        <button type="button" onClick={() => setActiveTab('contas')}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition-colors text-xs font-semibold ${activeTab === 'contas' ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface-variant)] hover:bg-white/80'}`}>
          <div className="flex items-center gap-2.5">
            <Landmark size={14} /> Contas Bancárias
          </div>
          <ChevronRight size={12} opacity={activeTab === 'contas' ? 1 : 0} />
        </button>

        <button type="button" onClick={() => setActiveTab('categorias')}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition-colors text-xs font-semibold ${activeTab === 'categorias' ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface-variant)] hover:bg-white/80'}`}>
          <div className="flex items-center gap-2.5">
            <Tag size={14} /> Categorias
          </div>
          <ChevronRight size={12} opacity={activeTab === 'categorias' ? 1 : 0} />
        </button>

        <button type="button" onClick={() => setActiveTab('centros')}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-full transition-colors text-xs font-semibold ${activeTab === 'centros' ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]' : 'text-[var(--m3-on-surface-variant)] hover:bg-white/80'}`}>
          <div className="flex items-center gap-2.5">
            <Target size={14} /> Centros de Custo
          </div>
          <ChevronRight size={12} opacity={activeTab === 'centros' ? 1 : 0} />
        </button>
      </div>

      {/* Conteúdo Principal */}
      <div className="flex-1 p-5 md:p-7">
        {activeTab === 'contas' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--m3-on-surface)]">Contas e Caixas</h3>
                <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">Gerencie suas contas correntes, poupanças e caixas físicos.</p>
              </div>
              <button
                type="button"
                onClick={() => onEditConta({} as any)}
                className="m3-btn-filled h-9 px-4 text-xs w-full sm:w-auto"
              >
                <Plus size={14} /> Nova conta
              </button>
            </div>

            <div className="grid gap-3">
              {contas.length === 0 ? (
                <div className="border-2 border-dashed border-slate-100 rounded-xl py-12 flex flex-col items-center justify-center text-slate-400">
                  <Landmark size={32} strokeWidth={1.5} className="mb-2 opacity-20" />
                  <p className="text-sm">Nenhuma conta cadastrada</p>
                </div>
              ) : (
                contas.map(conta => (
                  <div key={conta.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50/50 border border-slate-100 rounded-xl hover:bg-white hover:shadow-md hover:border-blue-100 transition-all group">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="size-10 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: conta.cor }}>
                        <Landmark size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800">{conta.nome}</p>
                        <p className="text-[10px] text-slate-500 capitalize">{conta.tipo.replace('_', ' ')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button onClick={() => onEditConta(conta)} className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600"><Pencil size={14} /></button>
                      <button onClick={() => onDeleteConta(conta.id)} className="p-2 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'categorias' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-800">Categorias de Lançamento</h3>
              <p className="text-xs text-slate-500">Personalize suas categorias e vincule-as aos grupos do DRE.</p>
            </div>

            {/* Novo Cadastro */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 gap-3 grid grid-cols-1 md:grid-cols-4 items-end">
              <div className="md:col-span-1">
                <label className="text-[10px] font-bold text-slate-400 mb-1 block">Nome da Categoria</label>
                <input type="text" value={newCat.nome} onChange={e => setNewCat({ ...newCat, nome: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400 bg-white" placeholder="ex: manutenção" />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 mb-1 block">Tipo</label>
                <select value={newCat.tipo} onChange={e => {
                  const tipo = e.target.value as 'receita' | 'despesa';
                  setNewCat({ ...newCat, tipo, grupo: 'outros' });
                }}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white">
                  <option value="receita">Receita</option>
                  <option value="despesa">Despesa</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 mb-1 block">
                  Grupo no DRE <span className="text-red-500">*</span>
                </label>
                <select value={newCat.grupo} onChange={e => setNewCat({ ...newCat, grupo: e.target.value as any })}
                  className="w-full text-xs border border-blue-300 rounded-xl px-3 py-2 outline-none bg-white font-bold text-slate-700">
                  <option value="" disabled>Selecione um Grupo...</option>
                  {GRUPOS_DRE.filter(g =>
                    newCat.tipo === 'receita' ? (g.id === 'receita_bruta' || g.id === 'outros') : true
                  ).map(g => (
                    <option key={g.id} value={g.id}>{g.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <button onClick={handleAddCategory} disabled={!newCat.nome.trim() || !newCat.grupo}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[10px] font-bold h-9 rounded-xl transition-all"
                >
                  Adicionar
                </button>
              </div>
            </div>

            <div className="grid gap-2">
              <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl text-amber-700 text-[11px] font-medium mb-2">
                <AlertCircle size={14} /> As categorias padrão do sistema são integradas e não podem ser excluídas.
              </div>

              <div className="divide-y divide-slate-50">
                {config.categorias?.map(cat => (
                  <div key={cat.id} className="flex items-center justify-between py-3 group">
                    <div className="flex items-center gap-3">
                      <div className={`size-2 rounded-full ${cat.tipo === 'receita' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      <div>
                        <p className="text-sm font-bold text-slate-700">{cat.nome}</p>
                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                          Vínculo DRE: <span className="font-bold text-slate-500">{GRUPOS_DRE.find(g => g.id === cat.grupoDRE)?.label ?? '—'}</span>
                        </p>
                      </div>
                    </div>
                    <button onClick={() => handleDeleteCategory(cat.id)} className="p-2 hover:bg-red-50 rounded-lg text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {(!config.categorias || config.categorias.length === 0) && (
                  <div className="py-8 text-center text-slate-400 text-xs">Nenhuma categoria personalizada.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'centros' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-800">Centros de Custo</h3>
              <p className="text-xs text-slate-500">Defina setores ou departamentos para segmentar seus gastos e lucros.</p>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 flex gap-3 items-end">
              <div className="flex-1">
                <label className="text-[10px] font-bold text-slate-400 mb-1 block">Nome do Centro de Custo</label>
                <input type="text" value={newCentro} onChange={e => setNewCentro(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400 bg-white" placeholder="ex: marketing, matriz, filial 1" />
              </div>
              <button
                onClick={handleAddCentro}
                disabled={!newCentro.trim()}
                className="bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-[11px] font-bold px-6 py-2 rounded-xl transition-all flex items-center gap-2"
              >
                <Plus size={14} /> Adicionar
              </button>
            </div>

            <div className="grid gap-2">
              <div className="divide-y divide-slate-50">
                {config.centrosCusto?.map(c => (
                  <div key={c.id} className="flex items-center justify-between py-3 group">
                    <div className="flex items-center gap-3">
                      <div className="size-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                        <Target size={14} />
                      </div>
                      <p className="text-sm font-bold text-slate-700">{c.nome}</p>
                    </div>
                    <button onClick={() => handleDeleteCentro(c.id)} className="p-2 hover:bg-red-50 rounded-lg text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {(!config.centrosCusto || config.centrosCusto.length === 0) && (
                  <div className="py-8 text-center text-slate-400 text-xs">Nenhum centro de custo cadastrado.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'regime' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-800">Regime Contábil Padrão</h3>
              <p className="text-xs text-slate-500 mt-1">
                Defina como o escritório prefere enxergar a saúde financeira. Esta preferência é aplicada automaticamente
                no dashboard, no DRE e nos gráficos.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-lg">
              {/* Competência */}
              <button
                onClick={() => handleSaveRegime('competencia')}
                disabled={salvandoRegime}
                className={`relative rounded-xl border-2 p-5 text-left transition-all ${(config.regime ?? 'competencia') === 'competencia'
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-slate-100 bg-white hover:border-slate-200'
                  }`}
              >
                {(config.regime ?? 'competencia') === 'competencia' && (
                  <div className="absolute top-3 right-3 size-5 rounded-full bg-blue-600 flex items-center justify-center">
                    <Check size={11} className="text-white" />
                  </div>
                )}
                <p className="text-sm font-bold text-slate-800 mb-1">Competência</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Lançamentos registrados pela data de <strong>vencimento</strong>. Mostra o direito e a obrigação,
                  independente de ter sido pago.
                </p>
                <span className="mt-3 inline-block text-[10px] font-bold text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full">Padrão Contábil</span>
              </button>

              {/* Caixa */}
              <button
                onClick={() => handleSaveRegime('caixa')}
                disabled={salvandoRegime}
                className={`relative rounded-xl border-2 p-5 text-left transition-all ${config.regime === 'caixa'
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-slate-100 bg-white hover:border-slate-200'
                  }`}
              >
                {config.regime === 'caixa' && (
                  <div className="absolute top-3 right-3 size-5 rounded-full bg-emerald-600 flex items-center justify-center">
                    <Check size={11} className="text-white" />
                  </div>
                )}
                <p className="text-sm font-bold text-slate-800 mb-1">Caixa</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Lançamentos registrados pela data de <strong>pagamento</strong>. Mostra apenas o dinheiro que efetivamente
                  entrou ou saiu do caixa.
                </p>
                <span className="mt-3 inline-block text-[10px] font-bold text-emerald-600 bg-emerald-100 px-2 py-0.5 rounded-full">Fluxo Real</span>
              </button>
            </div>

            {salvandoRegime && (
              <p className="text-xs text-slate-400 flex items-center gap-2">
                <span className="size-3 rounded-full border-2 border-slate-200 border-t-blue-500 animate-spin inline-block" />
                Salvando preferência...
              </p>
            )}

            <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl max-w-lg">
              <p className="text-[11px] text-slate-500 leading-relaxed">
                <strong className="text-slate-700">Dica:</strong> Escritórios contábeis geralmente utilizam o regime de
                <strong> Competência</strong> como padrão. O regime de <strong>Caixa</strong> é útil para
                acompanhar a liquidez imediata do escritório.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
