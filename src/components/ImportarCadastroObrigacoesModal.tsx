import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, RotateCcw, Search, Upload, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  analisarCadastroObrigacoes,
  buscarUltimaImportacaoReversivel,
  compararCadastroObrigacoes,
  desfazerImportacaoObrigacoes,
  importarCadastroObrigacoes,
  type ImpactoImportacaoObrigacoes,
  type ImportacaoReversivel,
  type PreviaImportacaoObrigacoes,
  type ResultadoImportacaoObrigacoes,
} from '../services/importacaoObrigacoesPlanilha';

interface Props {
  officeId: string;
  responsavelId: string;
  responsavelNome: string;
  onClose: () => void;
}

export default function ImportarCadastroObrigacoesModal(props: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [previa, setPrevia] = useState<PreviaImportacaoObrigacoes | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacaoObrigacoes | null>(null);
  const [impacto, setImpacto] = useState<ImpactoImportacaoObrigacoes | null>(null);
  const [ultimaImportacao, setUltimaImportacao] = useState<ImportacaoReversivel | null>(null);
  const [analisando, setAnalisando] = useState(false);
  const [comparando, setComparando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [confirmado, setConfirmado] = useState(false);

  useEffect(() => {
    buscarUltimaImportacaoReversivel(props.officeId)
      .then(setUltimaImportacao)
      .catch(error => console.error('Não foi possível consultar a última importação:', error));
  }, [props.officeId]);

  const selecionar = async (arquivo?: File) => {
    setFile(arquivo ?? null);
    setPrevia(null);
    setImpacto(null);
    setResultado(null);
    setConfirmado(false);
    if (!arquivo) return;
    setAnalisando(true);
    try {
      setPrevia(await analisarCadastroObrigacoes(arquivo));
    } catch (error) {
      console.error(error);
      toast.error('Não foi possível ler a planilha. Confirme se é o arquivo XLSX do cadastro de obrigações.');
    } finally {
      setAnalisando(false);
    }
  };

  const comparar = async () => {
    if (!file) return;
    setComparando(true);
    try {
      setImpacto(await compararCadastroObrigacoes({ file, officeId: props.officeId }));
    } catch (error) {
      console.error(error);
      toast.error('Não foi possível comparar a planilha com o cadastro atual.');
    } finally {
      setComparando(false);
    }
  };

  const importar = async () => {
    if (!file || !previa || !impacto || !confirmado) return;
    setImportando(true);
    try {
      const novoResultado = await importarCadastroObrigacoes({
        file,
        officeId: props.officeId,
        responsavelId: props.responsavelId,
      });
      setResultado(novoResultado);
      setUltimaImportacao({
        id: novoResultado.importacaoId,
        nomeArquivo: file.name,
        criadoEm: new Date(),
        modelosCriados: novoResultado.modelosCriados,
        modelosAtualizados: novoResultado.modelosAtualizados,
        vinculosAlterados: novoResultado.vinculosCriadosOuAtualizados,
        vinculosRemovidos: novoResultado.vinculosRemovidos,
      });
      toast.success('Cadastro de obrigações importado com sucesso.');
    } catch (error) {
      console.error(error);
      toast.error('A importação não foi concluída. Nenhuma nova tentativa será feita automaticamente.');
    } finally {
      setImportando(false);
    }
  };

  const desfazer = async () => {
    if (!ultimaImportacao || !window.confirm('Desfazer esta importação e restaurar os modelos e vínculos anteriores?')) return;
    setDesfazendo(true);
    try {
      await desfazerImportacaoObrigacoes(ultimaImportacao.id, props.officeId);
      setUltimaImportacao(null);
      setResultado(null);
      toast.success('A última importação foi desfeita e o cadastro anterior foi restaurado.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Não foi possível desfazer a importação.');
    } finally {
      setDesfazendo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 p-6">
          <div className="flex gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Importar cadastro de obrigações</h3>
              <p className="mt-1 text-sm text-slate-500">Leia a planilha localmente, compare o impacto e aplique com backup automático.</p>
            </div>
          </div>
          <button onClick={props.onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={19} /></button>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-bold text-emerald-950">Modelo pronto para preenchimento</div>
              <div className="mt-1 text-xs text-emerald-700">Baixe o arquivo vazio com cabeçalhos, instruções e listas suspensas.</div>
            </div>
            <a
              href="/modelos/Cadastro_Obrigacoes_CALC_Modelo.xlsx"
              download="Cadastro_Obrigacoes_CALC_Modelo.xlsx"
              className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Download size={15} />
              Baixar modelo XLSX
            </a>
          </div>

          {ultimaImportacao && !resultado && (
            <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-bold text-blue-950">Última importação disponível para restauração</div>
                <div className="mt-1 text-xs text-blue-700">
                  {ultimaImportacao.nomeArquivo} · {ultimaImportacao.modelosCriados + ultimaImportacao.modelosAtualizados} modelos · {ultimaImportacao.vinculosAlterados + ultimaImportacao.vinculosRemovidos} vínculos
                  {ultimaImportacao.criadoEm ? ` · ${ultimaImportacao.criadoEm.toLocaleString('pt-BR')}` : ''}
                </div>
              </div>
              <button onClick={desfazer} disabled={desfazendo} className="flex shrink-0 items-center justify-center gap-2 rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50">
                {desfazendo ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
                Desfazer última
              </button>
            </div>
          )}

          {!resultado && (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center hover:border-blue-400 hover:bg-blue-50/40">
              {analisando ? <Loader2 className="mb-3 animate-spin text-blue-600" /> : <Upload className="mb-3 text-blue-600" />}
              <span className="font-semibold text-slate-800">{file?.name || 'Selecionar Cadastro_Obrigacoes_CALC.xlsx'}</span>
              <span className="mt-1 text-xs text-slate-500">Somente arquivos .xlsx</span>
              <input type="file" accept=".xlsx" className="hidden" onChange={event => selecionar(event.target.files?.[0])} />
            </label>
          )}

          {previa && !resultado && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  ['Clientes', previa.clientes],
                  ['Modelos', previa.modelos],
                  ['Vínculos', previa.vinculos],
                  ['DAS → PGDAS-D', previa.substituicoesDas],
                  ['José removidos', previa.vinculosJoseRodrigoIgnorados],
                ].map(([rotulo, valor]) => (
                  <div key={String(rotulo)} className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xl font-bold text-slate-900">{valor}</div>
                    <div className="mt-1 text-[11px] font-semibold text-slate-500">{rotulo}</div>
                  </div>
                ))}
              </div>

              {!impacto && (
                <button onClick={comparar} disabled={comparando} className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50">
                  {comparando ? <Loader2 size={17} className="animate-spin" /> : <Search size={17} />}
                  Comparar com o cadastro atual
                </button>
              )}

              {impacto && (
                <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Impacto detalhado</h4>
                    <p className="mt-1 text-xs text-slate-500">Esta comparação é somente leitura. Nenhuma alteração foi aplicada.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {[
                      ['Modelos novos', impacto.modelosCriar.length, 'text-emerald-700'],
                      ['Modelos atualizados', impacto.modelosAtualizar.length, 'text-blue-700'],
                      ['Vínculos novos', impacto.vinculosCriar.length, 'text-emerald-700'],
                      ['Vínculos atualizados', impacto.vinculosAtualizar.length, 'text-blue-700'],
                      ['Vínculos removidos', impacto.vinculosRemover.length, 'text-rose-700'],
                    ].map(([rotulo, valor, cor]) => (
                      <div key={String(rotulo)} className="rounded-lg bg-slate-50 p-2.5">
                        <div className={`text-lg font-bold ${cor}`}>{valor}</div>
                        <div className="text-[10px] font-semibold text-slate-500">{rotulo}</div>
                      </div>
                    ))}
                  </div>
                  <div className="max-h-52 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs">
                    {[
                      ['Criar modelos', impacto.modelosCriar, 'text-emerald-700'],
                      ['Atualizar modelos', impacto.modelosAtualizar, 'text-blue-700'],
                      ['Criar vínculos', impacto.vinculosCriar, 'text-emerald-700'],
                      ['Atualizar vínculos', impacto.vinculosAtualizar, 'text-blue-700'],
                      ['Remover vínculos', impacto.vinculosRemover, 'text-rose-700'],
                    ].filter(([, itens]) => (itens as string[]).length > 0).map(([rotulo, itens, cor]) => (
                      <div key={String(rotulo)}>
                        <div className={`mb-1 font-bold ${cor}`}>{rotulo} ({(itens as string[]).length})</div>
                        <ul className="space-y-0.5 text-slate-600">{(itens as string[]).map(item => <li key={item}>• {item}</li>)}</ul>
                      </div>
                    ))}
                  </div>
                  {(impacto.clientesNaoEncontrados.length > 0 || impacto.modelosNaoEncontrados.length > 0) && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      {impacto.clientesNaoEncontrados.length > 0 && <div><strong>Clientes não encontrados:</strong> {impacto.clientesNaoEncontrados.join(', ')}</div>}
                      {impacto.modelosNaoEncontrados.length > 0 && <div className="mt-1"><strong>Modelos não encontrados:</strong> {impacto.modelosNaoEncontrados.join(', ')}</div>}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <div className="flex gap-3"><AlertTriangle className="mt-0.5 shrink-0" size={18} />
                  <div>
                    <strong>Revise antes de aplicar.</strong> Modelos existentes serão atualizados sem trocar seus IDs. Os vínculos DEFIS e PGDAS-D de José Rodrigo serão removidos. <strong>{props.responsavelNome}</strong> será o responsável padrão.
                  </div>
                </div>
              </div>

              {impacto && <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
                <input type="checkbox" checked={confirmado} onChange={event => setConfirmado(event.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300" />
                Confirmo que revisei o impacto e desejo aplicar esta planilha. Um backup será salvo antes de alterar modelos ou vínculos.
              </label>}
            </>
          )}

          {resultado && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
                <CheckCircle2 size={22} />
                <div><strong>Importação concluída.</strong><div className="text-sm">{resultado.modelosCriados} modelos criados, {resultado.modelosAtualizados} atualizados e {resultado.vinculosCriadosOuAtualizados} vínculos aplicados.</div></div>
              </div>
              <div className="text-sm text-slate-600">Vínculos removidos de José Rodrigo: <strong>{resultado.vinculosRemovidos}</strong></div>
              <button onClick={desfazer} disabled={desfazendo} className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50">
                {desfazendo ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={16} />}
                Desfazer esta importação
              </button>
              {resultado.clientesNaoEncontrados.length > 0 && <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><strong>Clientes não encontrados:</strong> {resultado.clientesNaoEncontrados.join(', ')}</div>}
              {resultado.modelosNaoEncontrados.length > 0 && <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><strong>Modelos não encontrados:</strong> {resultado.modelosNaoEncontrados.join(', ')}</div>}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 p-5">
          <button onClick={props.onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">{resultado ? 'Fechar' : 'Cancelar'}</button>
          {!resultado && <button onClick={importar} disabled={!previa || !impacto || !confirmado || importando} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{importando && <Loader2 size={16} className="animate-spin" />}Aplicar com backup</button>}
        </div>
      </div>
    </div>
  );
}
