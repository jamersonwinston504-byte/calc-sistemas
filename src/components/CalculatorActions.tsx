import { Calculator, Check, Database, Printer, Globe } from 'lucide-react';

interface CalculatorActionsProps {
 onCalculate?: () => void;
 onSave?: () => void;
 onPrint?: () => void;
 onEnviarPortal?: () => void;
 isSaved?: boolean;
 isSaving?: boolean;
 canSave?: boolean;
 canPrint?: boolean;
 canEnviarPortal?: boolean;
 calculoType?: 'submit' | 'button'; // se submit, dispara o onSubmit do form parent
}

export function CalculatorActions({
 onCalculate,
 onSave,
 onPrint,
 onEnviarPortal,
 isSaved = false,
 isSaving = false,
 canSave = false,
 canPrint = false,
 canEnviarPortal = false,
 calculoType = 'submit'
}: CalculatorActionsProps) {
 return (
 <div className="flex flex-col sm:flex-row gap-4 pt-10 border-t border-slate-100">
 <button
 type={calculoType}
 onClick={calculoType === 'button' ? onCalculate : undefined}
 className="btn btn-primary btn-lg flex-1 shadow-sm"
 >
 <Calculator size={18} />
 Calcular
 </button>

 {canSave && onSave && (
 <button
 type="button"
 onClick={onSave}
 disabled={isSaving}
 className={`btn btn-lg flex-1 shadow-sm ${isSaving
 ? 'bg-slate-200 text-slate-500 cursor-not-allowed opacity-70 border-slate-300'
 : isSaved
 ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
 : 'btn-secondary text-blue-600 hover:bg-blue-50 border-blue-600'
 }`}
 >
 {isSaving ? (
 <div className="w-4 h-4 border-2 border-slate-500 border-t-transparent rounded-full animate-spin"></div>
 ) : isSaved ? (
 <Check size={18} />
 ) : (
 <Database size={18} />
 )}
 {isSaving ? 'Salvando...' : isSaved ? 'Salvo!' : 'Salvar'}
 </button>
 )}

 <button
 type="button"
 onClick={onPrint}
 disabled={!canPrint}
 className="btn btn-secondary btn-lg flex-1 shadow-sm bg-slate-200 hover:bg-slate-300 text-slate-700 border-transparent:bg-slate-700"
 >
 <Printer size={18} />
 Relatório
 </button>

 {onEnviarPortal && (
 <button
 type="button"
 onClick={onEnviarPortal}
 disabled={!canEnviarPortal}
 className="btn btn-lg flex-1 shadow-sm bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 disabled:opacity-40 disabled:cursor-not-allowed"
 title={canEnviarPortal ? 'Enviar para o portal do cliente' : 'Calcule primeiro para enviar'}
 >
 <Globe size={18} />
 Portal
 </button>
 )}
 </div>
 );
}
