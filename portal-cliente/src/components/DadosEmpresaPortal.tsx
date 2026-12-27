import { useCallback, useEffect, useMemo, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import {
  AlertCircle, BadgeCheck, BriefcaseBusiness, Building2, Check, Clipboard,
  Copy, Loader2, Mail, MapPin, Phone, RefreshCw, Users,
} from 'lucide-react';
import { functions } from '../services/firebase';

interface Props {
  clienteId: string;
}

interface Atividade {
  id?: string;
  subclasse?: string;
  descricao?: string;
}

interface Socio {
  nome?: string;
  cpf_cnpj_socio?: string;
  tipo?: string;
  data_entrada?: string;
  qualificacao_socio?: { descricao?: string } | string;
}

interface ResultadoDadosEmpresa {
  cadastro: Record<string, any>;
  publico: Record<string, any> | null;
  atualizadoEm: number | null;
  fonte: 'cnpj.ws' | 'cache' | 'cadastro';
  aviso?: string;
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  return String(valor).trim();
}

function formatarDocumento(valor: string): string {
  const limpo = valor.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (limpo.length === 14) return limpo.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
  if (/^\d{11}$/.test(limpo)) return limpo.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return valor;
}

function formatarData(valor?: string): string {
  if (!valor) return '';
  const data = new Date(`${valor.slice(0, 10)}T00:00:00`);
  return Number.isNaN(data.getTime()) ? valor : data.toLocaleDateString('pt-BR');
}

function formatarMoeda(valor: unknown): string {
  const numero = Number(valor);
  return Number.isFinite(numero)
    ? numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : texto(valor);
}

async function copiarTexto(valor: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(valor);
    return;
  }
  const area = document.createElement('textarea');
  area.value = valor;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  document.execCommand('copy');
  area.remove();
}

function CampoCopiavel({ label, value, destaque = false }: { label: string; value?: string; destaque?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const exibido = value?.trim() || 'Não informado';

  const copiar = async () => {
    if (!value?.trim()) return;
    await copiarTexto(value.trim());
    setCopiado(true);
    window.setTimeout(() => setCopiado(false), 1600);
  };

  return (
    <div className={`group rounded-2xl p-3.5 transition-colors ${destaque ? 'bg-[var(--m3-primary-container)]/35' : 'bg-[var(--m3-surface)]'}`}>
      <p className="text-[11px] font-medium text-[#747775]">{label}</p>
      <div className="mt-1 flex items-start justify-between gap-2">
        <p className={`min-w-0 break-words text-[13.5px] font-semibold tabular-nums ${value ? 'text-[var(--m3-on-surface)]' : 'text-[#9aa0a6]'}`}>
          {exibido}
        </p>
        <button
          type="button"
          disabled={!value?.trim()}
          onClick={copiar}
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-[#747775] shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition hover:text-[var(--m3-primary)] disabled:cursor-not-allowed disabled:opacity-30"
          title={value ? `Copiar ${label}` : `${label} não informado`}
          aria-label={`Copiar ${label}`}
        >
          {copiado ? <Check size={13} className="text-[var(--m3-success)]" /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  );
}

function Secao({ icon: Icon, title, children }: {
  icon: typeof Building2;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="m3-card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-[#eef2f6] px-5 py-4 sm:px-6">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
          <Icon size={17} />
        </div>
        <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">{title}</h3>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

export default function DadosEmpresaPortal({ clienteId }: Props) {
  const [resultado, setResultado] = useState<ResultadoDadosEmpresa | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async (forcarAtualizacao = false) => {
    if (!clienteId) return;
    forcarAtualizacao ? setAtualizando(true) : setCarregando(true);
    setErro('');
    try {
      const consultar = httpsCallable<{ clienteId: string; forcarAtualizacao: boolean }, ResultadoDadosEmpresa>(functions, 'consultarDadosEmpresaPortal');
      const resposta = await consultar({ clienteId, forcarAtualizacao });
      setResultado(resposta.data);
    } catch (error) {
      console.error('Erro ao carregar dados da empresa:', error);
      setErro('Não foi possível carregar os dados da empresa. Tente novamente.');
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }, [clienteId]);

  useEffect(() => { carregar(false); }, [carregar]);

  const dados = useMemo(() => {
    const cadastro = resultado?.cadastro || {};
    const publico = resultado?.publico || {};
    const estabelecimento = publico.estabelecimento || {};
    const atividadePrincipal: Atividade = estabelecimento.atividade_principal || {};
    const atividadesSecundarias: Atividade[] = Array.isArray(estabelecimento.atividades_secundarias)
      ? estabelecimento.atividades_secundarias : [];
    const socios: Socio[] = Array.isArray(publico.socios) ? publico.socios : [];
    const inscricoes = Array.isArray(estabelecimento.inscricoes_estaduais)
      ? estabelecimento.inscricoes_estaduais.filter((item: any) => item?.ativo !== false) : [];
    const telefonePublico = [estabelecimento.ddd1, estabelecimento.telefone1].filter(Boolean).join(' ');
    const enderecoCompleto = [
      [estabelecimento.tipo_logradouro, estabelecimento.logradouro].filter(Boolean).join(' '),
      estabelecimento.numero,
      estabelecimento.complemento,
      estabelecimento.bairro,
      estabelecimento.cidade?.nome,
      estabelecimento.estado?.sigla,
      estabelecimento.cep,
    ].filter(Boolean).join(', ');
    return { cadastro, publico, estabelecimento, atividadePrincipal, atividadesSecundarias, socios, inscricoes, telefonePublico, enderecoCompleto };
  }, [resultado]);

  if (carregando) {
    return (
      <div className="m3-card flex min-h-72 items-center justify-center text-xs font-medium text-[#747775]">
        <Loader2 className="mr-2 animate-spin text-[var(--m3-primary)]" size={18} />
        Carregando dados da empresa...
      </div>
    );
  }

  if (erro && !resultado) {
    return (
      <div className="m3-card px-6 py-14 text-center">
        <AlertCircle className="mx-auto text-[var(--m3-error)]" size={28} />
        <p className="mt-3 text-sm font-semibold text-[var(--m3-on-surface)]">{erro}</p>
        <button onClick={() => carregar(false)} className="m3-btn-filled mt-4 h-9 px-5 text-xs">
          Tentar novamente
        </button>
      </div>
    );
  }

  const { cadastro, publico, estabelecimento, atividadePrincipal, atividadesSecundarias, socios, inscricoes, telefonePublico, enderecoCompleto } = dados;
  const cnpjCpf = estabelecimento.cnpj || cadastro.cnpj || cadastro.cpf || '';
  const atividadePrincipalTexto = [atividadePrincipal.subclasse || atividadePrincipal.id, atividadePrincipal.descricao].filter(Boolean).join(' — ');

  return (
    <div className="space-y-5">
      {/* Barra de status e atualização */}
      <div className="m3-card p-4 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#747775]">
          {resultado?.publico && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--m3-success-container)] px-3 py-1 text-xs font-medium text-[var(--m3-success)]">
              <BadgeCheck size={13} /> Dados públicos sincronizados
            </span>
          )}
          {resultado?.atualizadoEm && (
            <span className="tabular-nums">Atualizado em {new Date(resultado.atualizadoEm).toLocaleString('pt-BR')}</span>
          )}
        </div>
        <button
          disabled={atualizando}
          onClick={() => carregar(true)}
          className="m3-btn-outlined h-9 px-4 text-xs self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw size={13} className={atualizando ? 'animate-spin' : ''} />
          {atualizando ? 'Atualizando...' : 'Atualizar dados públicos'}
        </button>
      </div>

      {resultado?.aviso && (
        <p className="flex items-start gap-2.5 rounded-2xl bg-[var(--m3-warning-container)] px-4 py-3 text-xs text-[#7A4100]">
          <AlertCircle className="mt-0.5 shrink-0" size={15} />
          <span>{resultado.aviso}</span>
        </p>
      )}

      <Secao icon={Building2} title="Identificação">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CampoCopiavel label="Razão social" value={texto(publico.razao_social || cadastro.nome_empresa)} destaque />
          <CampoCopiavel label="Nome fantasia" value={texto(estabelecimento.nome_fantasia)} />
          <CampoCopiavel label={cadastro.tipoPessoa === 'fisica' ? 'CPF' : 'CNPJ'} value={formatarDocumento(texto(cnpjCpf))} destaque />
          <CampoCopiavel label="Situação cadastral" value={texto(estabelecimento.situacao_cadastral)} />
          <CampoCopiavel label="Data de abertura" value={formatarData(estabelecimento.data_inicio_atividade)} />
          <CampoCopiavel label="Matriz ou filial" value={texto(estabelecimento.tipo)} />
          <CampoCopiavel label="Natureza jurídica" value={texto(publico.natureza_juridica?.descricao)} />
          <CampoCopiavel label="Porte" value={texto(publico.porte?.descricao)} />
          <CampoCopiavel label="Capital social" value={publico.capital_social ? formatarMoeda(publico.capital_social) : ''} />
          <CampoCopiavel label="Regime tributário" value={texto(cadastro.regime_tributario)} />
          <CampoCopiavel label="Opção pelo Simples" value={texto(publico.simples?.simples)} />
          <CampoCopiavel label="MEI" value={texto(publico.simples?.mei)} />
        </div>
      </Secao>

      <Secao icon={Clipboard} title="Inscrições e contatos">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CampoCopiavel label="Inscrição estadual" value={texto(inscricoes[0]?.inscricao_estadual || cadastro.inscricao_estadual)} />
          <CampoCopiavel label="Inscrição municipal" value={texto(cadastro.inscricao_municipal)} />
          <CampoCopiavel label="E-mail" value={texto(estabelecimento.email || cadastro.email)} />
          <CampoCopiavel label="Telefone" value={texto(telefonePublico || cadastro.telefone)} />
          <CampoCopiavel label="Contato responsável" value={texto(cadastro.contato)} />
        </div>
        {(estabelecimento.email || cadastro.email || telefonePublico || cadastro.telefone) && (
          <div className="mt-3 flex flex-wrap gap-3">
            {(estabelecimento.email || cadastro.email) && <span className="inline-flex items-center gap-1.5 text-xs text-[#747775]"><Mail size={13} /> E-mail cadastrado</span>}
            {(telefonePublico || cadastro.telefone) && <span className="inline-flex items-center gap-1.5 text-xs text-[#747775]"><Phone size={13} /> Telefone cadastrado</span>}
          </div>
        )}
      </Secao>

      <Secao icon={MapPin} title="Endereço">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3"><CampoCopiavel label="Endereço completo" value={enderecoCompleto} destaque /></div>
          <CampoCopiavel label="Logradouro" value={texto([estabelecimento.tipo_logradouro, estabelecimento.logradouro].filter(Boolean).join(' '))} />
          <CampoCopiavel label="Número" value={texto(estabelecimento.numero)} />
          <CampoCopiavel label="Complemento" value={texto(estabelecimento.complemento)} />
          <CampoCopiavel label="Bairro" value={texto(estabelecimento.bairro)} />
          <CampoCopiavel label="Cidade" value={texto(estabelecimento.cidade?.nome)} />
          <CampoCopiavel label="Estado" value={texto(estabelecimento.estado?.sigla || cadastro.estado)} />
          <CampoCopiavel label="CEP" value={texto(estabelecimento.cep)} />
        </div>
      </Secao>

      <Secao icon={BriefcaseBusiness} title="Atividades econômicas">
        <CampoCopiavel label="Atividade principal" value={atividadePrincipalTexto} destaque />
        {atividadesSecundarias.length > 0 ? (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {atividadesSecundarias.map((atividade, index) => {
              const valor = [atividade.subclasse || atividade.id, atividade.descricao].filter(Boolean).join(' — ');
              return <CampoCopiavel key={`${atividade.id || index}`} label={`Atividade secundária ${index + 1}`} value={valor} />;
            })}
          </div>
        ) : <p className="mt-3 text-xs text-[#747775]">Nenhuma atividade secundária disponível.</p>}
      </Secao>

      <Secao icon={Users} title="Quadro societário">
        {socios.length > 0 ? (
          <div className="grid gap-3.5 lg:grid-cols-2">
            {socios.map((socio, index) => {
              const qualificacao = typeof socio.qualificacao_socio === 'string' ? socio.qualificacao_socio : socio.qualificacao_socio?.descricao;
              return (
                <div key={`${socio.nome || 'socio'}-${index}`} className="rounded-2xl bg-[var(--m3-surface)] p-3.5 space-y-2">
                  <CampoCopiavel label="Nome" value={texto(socio.nome)} destaque />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <CampoCopiavel label="Qualificação" value={texto(qualificacao)} />
                    <CampoCopiavel label="CPF/CNPJ" value={texto(socio.cpf_cnpj_socio)} />
                    <CampoCopiavel label="Tipo" value={texto(socio.tipo)} />
                    <CampoCopiavel label="Entrada na sociedade" value={formatarData(socio.data_entrada)} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-[#C4C7C5] py-8 text-center text-xs text-[#747775]">
            Nenhum sócio disponível para este cadastro.
          </p>
        )}
      </Secao>
    </div>
  );
}
