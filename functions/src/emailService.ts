import * as admin from 'firebase-admin';

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM_EMAIL = 'notificacoes@calcsistemas.com.br';
const PORTAL_CLIENTE_URL = 'https://clientes.calcsistemas.com.br';
const PORTAL_CONTADOR_URL = 'https://app.calcsistemas.com.br';

const THEME_HEX: Record<string, string> = {
  blue: '#0B57D0',
  red: '#B3261E',
  purple: '#6750A4',
  green: '#146C2E',
  pink: '#AD1457',
  orange: '#C2410C',
  gray: '#3C4043',
};

export interface OfficeEmailConfig {
  enabled?: boolean;
  senderName?: string;
  replyToEmail?: string;
  officeAlertEmail?: string;
  customGreeting?: string;
  signature?: string;
  notifyClientNewGuia?: boolean;
  notifyClientNewSolicitacao?: boolean;
  notifyOfficeDocReceived?: boolean;
  notifyOfficePaymentConfirmed?: boolean;
}

export interface OfficeEmailBranding {
  officeId: string;
  companyName: string;
  senderName: string;
  replyToEmail: string;
  officeAlertEmail: string;
  brandColor: string;
  logoUrl: string;
  phone: string;
  whatsapp: string;
  customGreeting: string;
  signature: string;
  enabled: boolean;
  notifyClientNewGuia: boolean;
  notifyClientNewSolicitacao: boolean;
  notifyOfficeDocReceived: boolean;
  notifyOfficePaymentConfirmed: boolean;
}

export interface SendEmailResult {
  sent: boolean;
  id?: string;
  reason?: string;
}

function db() {
  return admin.firestore();
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseEmails(raw?: unknown): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(/[;,]+/)
    .map((part) => part.trim().toLowerCase())
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

function sanitizeHeaderName(name: string): string {
  return name.replace(/[\r\n<>"]/g, ' ').replace(/\s+/g, ' ').trim() || 'Calc Sistemas';
}

export function formatCurrencyBr(value?: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '';
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBr(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function formatCompetenciaBr(comp?: string): string {
  if (!comp) return '';
  const m = String(comp).match(/^(\d{4})-(\d{2})$/);
  if (m) return `${m[2]}/${m[1]}`;
  return String(comp);
}

export async function loadOfficeEmailBranding(officeId: string): Promise<OfficeEmailBranding> {
  const fallback: OfficeEmailBranding = {
    officeId,
    companyName: 'Calc Sistemas',
    senderName: 'Calc Sistemas',
    replyToEmail: '',
    officeAlertEmail: '',
    brandColor: '#0B57D0',
    logoUrl: '',
    phone: '',
    whatsapp: '',
    customGreeting: '',
    signature: '',
    enabled: true,
    notifyClientNewGuia: true,
    notifyClientNewSolicitacao: true,
    notifyOfficeDocReceived: false,
    notifyOfficePaymentConfirmed: false,
  };

  if (!officeId) return fallback;

  try {
    const snap = await db().collection('usuarios').doc(officeId).get();
    if (!snap.exists) return fallback;

    const data = snap.data() as Record<string, any>;
    const officeData = (data.officeData || {}) as Record<string, any>;
    const personalData = (data.personalData || {}) as Record<string, any>;
    const cfg = (officeData.emailConfig || {}) as OfficeEmailConfig;

    const companyName = String(
      officeData.companyName || data.nomeEscritorio || personalData.officeName || 'Calc Sistemas'
    ).trim();
    const rawLogo = String(data.officeLogo || officeData.logo || '').trim();
    // Apenas URLs HTTPS públicas funcionam com confiabilidade em clientes de e-mail (Gmail/Outlook bloqueiam data: URI)
    const logoUrl = /^https:\/\//i.test(rawLogo) ? rawLogo : '';
    const defaultEmail = String(personalData.email || data.email || '').trim();
    const replyToEmail = String(cfg.replyToEmail || defaultEmail).trim();
    const officeAlertEmail = String(cfg.officeAlertEmail || defaultEmail).trim();
    const themeKey = String(data.appTheme || 'blue');

    return {
      officeId,
      companyName,
      senderName: String(cfg.senderName || companyName).trim() || companyName,
      replyToEmail,
      officeAlertEmail,
      brandColor: THEME_HEX[themeKey] || '#0B57D0',
      logoUrl,
      phone: String(officeData.phone || personalData.phone || data.telefone || '').trim(),
      whatsapp: String(officeData.whatsapp || '').trim(),
      customGreeting: String(cfg.customGreeting || '').trim(),
      signature: String(cfg.signature || '').trim(),
      enabled: cfg.enabled !== false,
      notifyClientNewGuia: cfg.notifyClientNewGuia !== false,
      notifyClientNewSolicitacao: cfg.notifyClientNewSolicitacao !== false,
      notifyOfficeDocReceived: cfg.notifyOfficeDocReceived === true,
      notifyOfficePaymentConfirmed: cfg.notifyOfficePaymentConfirmed === true,
    };
  } catch (error) {
    console.error('Erro ao carregar identidade de e-mail do escritório:', error);
    return fallback;
  }
}

export async function resolveClientEmailInfo(
  clienteId: string,
  officeId?: string
): Promise<{ nomeEmpresa: string; emails: string[] }> {
  let nomeEmpresa = 'Cliente';
  const emailSet = new Set<string>();

  if (!clienteId) return { nomeEmpresa, emails: [] };

  try {
    const cliSnap = await db().collection('clientes').doc(clienteId).get();
    if (cliSnap.exists) {
      const cliData = cliSnap.data() as Record<string, any>;
      if (cliData.nome_empresa) nomeEmpresa = String(cliData.nome_empresa).trim();
      parseEmails(cliData.email).forEach((e) => emailSet.add(e));
    }
  } catch (error) {
    console.warn('Erro ao ler cliente para e-mail:', error);
  }

  try {
    const portalQuery1 = db().collection('clientes_portal').where('clienteId', '==', clienteId).limit(5).get();
    const portalQuery2 = db().collection('clientes_portal').where('clienteIds', 'array-contains', clienteId).limit(5).get();
    const [s1, s2] = await Promise.all([portalQuery1, portalQuery2]);
    for (const snap of [s1, s2]) {
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (officeId && d.contadorUserId && d.contadorUserId !== officeId) return;
        if (nomeEmpresa === 'Cliente' && d.nomeEmpresa) nomeEmpresa = String(d.nomeEmpresa).trim();
        parseEmails(d.email).forEach((e) => emailSet.add(e));
      });
    }
  } catch (error) {
    console.warn('Erro ao ler clientes_portal para e-mail:', error);
  }

  return { nomeEmpresa, emails: Array.from(emailSet) };
}

function renderEmailShell(params: {
  branding: OfficeEmailBranding;
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
  headline: string;
  greeting: string;
  intro: string;
  details: { label: string; value: string; highlight?: boolean }[];
  note?: string;
  ctaLabel: string;
  ctaUrl: string;
  preheader: string;
}): string {
  const { branding } = params;
  const initials = branding.companyName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'CS';

  const headerLogoHtml = branding.logoUrl
    ? `<img src="${escapeHtml(branding.logoUrl)}" alt="${escapeHtml(branding.companyName)}" style="max-height:38px;max-width:160px;display:block;border:0;" />`
    : `<div style="width:38px;height:38px;border-radius:10px;background:${branding.brandColor};color:#ffffff;font-weight:700;font-size:15px;line-height:38px;text-align:center;">${escapeHtml(initials)}</div>`;

  const detailRows = params.details
    .filter((d) => Boolean(d.value))
    .map(
      (d) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #eef2f6;color:#5f6368;font-size:13px;width:36%;vertical-align:top;">
          ${escapeHtml(d.label)}
        </td>
        <td style="padding:9px 0;border-bottom:1px solid #eef2f6;color:${d.highlight ? branding.brandColor : '#1f1f1f'};font-size:13.5px;font-weight:${d.highlight ? '700' : '600'};text-align:right;vertical-align:top;">
          ${escapeHtml(d.value)}
        </td>
      </tr>`
    )
    .join('');

  const noteHtml = params.note
    ? `<div style="margin-top:16px;padding:12px 14px;border-radius:12px;background:#f8fafd;color:#444746;font-size:13px;line-height:1.55;">
         <strong style="color:#1f1f1f;">Observação:</strong> ${escapeHtml(params.note)}
       </div>`
    : '';

  const contactParts = [
    branding.whatsapp ? `WhatsApp: ${branding.whatsapp}` : '',
    branding.phone && branding.phone !== branding.whatsapp ? `Tel.: ${branding.phone}` : '',
    branding.replyToEmail ? branding.replyToEmail : '',
  ].filter(Boolean);

  const signatureText = branding.signature || `Atenciosamente, equipe ${branding.companyName}`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafd;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f1f1f;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafd;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 2px 12px rgba(15,23,42,0.06);">
          <tr>
            <td style="height:5px;background-color:${branding.brandColor};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:26px 32px 18px 32px;border-bottom:1px solid #eef2f6;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding-right:12px;vertical-align:middle;">${headerLogoHtml}</td>
                        <td style="vertical-align:middle;">
                          <div style="font-size:15px;font-weight:700;color:#1f1f1f;line-height:1.25;">${escapeHtml(branding.companyName)}</div>
                          <div style="font-size:11.5px;color:#5f6368;margin-top:2px;">Portal do Cliente · Calc Sistemas</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:${params.badgeBg};color:${params.badgeColor};font-size:11px;font-weight:700;letter-spacing:0.01em;">
                      ${escapeHtml(params.badgeText)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 32px 28px 32px;">
              <h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;font-weight:700;color:#1f1f1f;">
                ${escapeHtml(params.headline)}
              </h1>
              <p style="margin:0 0 10px 0;font-size:14px;line-height:1.6;color:#444746;">
                ${escapeHtml(params.greeting)}
              </p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#444746;">
                ${escapeHtml(params.intro)}
              </p>

              ${
                detailRows
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafd;border-radius:14px;padding:6px 18px;">
                      ${detailRows}
                     </table>`
                  : ''
              }

              ${noteHtml}

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:26px;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:${branding.brandColor};">
                    <a href="${escapeHtml(params.ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:13.5px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;">
                      ${escapeHtml(params.ctaLabel)} &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0 0;font-size:12.5px;line-height:1.6;color:#5f6368;">
                ${escapeHtml(signatureText)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#f8fafd;border-top:1px solid #eef2f6;font-size:11.5px;line-height:1.6;color:#747775;">
              <div><strong style="color:#444746;">${escapeHtml(branding.companyName)}</strong></div>
              ${contactParts.length > 0 ? `<div>${escapeHtml(contactParts.join(' · '))}</div>` : ''}
              <div style="margin-top:4px;">Este é um aviso automático. Para falar conosco, basta responder a este e-mail.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendResendEmail(params: {
  to: string[];
  subject: string;
  html: string;
  text: string;
  branding: OfficeEmailBranding;
}): Promise<SendEmailResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    console.warn('RESEND_API_KEY não configurada — envio de e-mail ignorado.');
    return { sent: false, reason: 'missing_resend_api_key' };
  }

  const recipients = Array.from(new Set(params.to.map((e) => e.trim().toLowerCase()).filter(Boolean)));
  if (recipients.length === 0) {
    return { sent: false, reason: 'no_recipients' };
  }

  const fromEmail = (process.env.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  const from = `${sanitizeHeaderName(params.branding.senderName)} <${fromEmail}>`;

  const body: Record<string, any> = {
    from,
    to: recipients,
    subject: params.subject,
    html: params.html,
    text: params.text,
  };
  if (params.branding.replyToEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.branding.replyToEmail)) {
    body.reply_to = params.branding.replyToEmail;
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, any>;
    if (!response.ok) {
      console.error('Erro na API Resend:', response.status, json);
      return { sent: false, reason: String(json.message || `http_${response.status}`) };
    }
    return { sent: true, id: String(json.id || '') };
  } catch (error: any) {
    console.error('Falha de rede ao chamar Resend:', error);
    return { sent: false, reason: error?.message || 'network_error' };
  }
}

// ── Templates prontos ─────────────────────────────────────────

export async function sendNovaGuiaEmailToClient(params: {
  officeId: string;
  clienteId: string;
  titulo: string;
  competencia?: string;
  dataVencimento?: string;
  valorApurado?: number;
  infoAdicionalPortal?: string;
  semPagamento?: boolean;
}): Promise<SendEmailResult> {
  const branding = await loadOfficeEmailBranding(params.officeId);
  if (!branding.enabled || !branding.notifyClientNewGuia) {
    return { sent: false, reason: 'disabled_by_office' };
  }

  const { nomeEmpresa, emails } = await resolveClientEmailInfo(params.clienteId, params.officeId);
  if (emails.length === 0) {
    return { sent: false, reason: 'client_has_no_email' };
  }

  const compBr = formatCompetenciaBr(params.competencia);
  const vencBr = formatDateBr(params.dataVencimento);
  const valorBr = params.semPagamento ? '' : formatCurrencyBr(params.valorApurado);
  const tipoLabel = params.semPagamento ? 'Novo documento' : 'Nova guia disponível';
  const subject = `${tipoLabel}: ${params.titulo}${vencBr ? ` (venc. ${vencBr})` : ''} — ${branding.companyName}`;

  const greeting = branding.customGreeting || `Olá, ${nomeEmpresa},`;
  const intro = params.semPagamento
    ? `Um novo documento contábil foi disponibilizado pela ${branding.companyName} no seu Portal do Cliente.`
    : `Uma nova guia de pagamento foi disponibilizada pela ${branding.companyName} no seu Portal do Cliente. Acesse o portal para visualizar, baixar e confirmar o pagamento.`;

  const html = renderEmailShell({
    branding,
    badgeText: params.semPagamento ? 'Documento disponível' : 'Guia disponível',
    badgeBg: '#E8F0FE',
    badgeColor: branding.brandColor,
    headline: params.titulo,
    greeting,
    intro,
    details: [
      { label: 'Empresa', value: nomeEmpresa },
      { label: params.semPagamento ? 'Documento' : 'Obrigação / Guia', value: params.titulo },
      { label: 'Competência', value: compBr },
      { label: 'Vencimento', value: vencBr, highlight: true },
      { label: 'Valor', value: valorBr, highlight: Boolean(valorBr) },
    ],
    note: params.infoAdicionalPortal,
    ctaLabel: params.semPagamento ? 'Visualizar no Portal do Cliente' : 'Acessar guia no Portal',
    ctaUrl: PORTAL_CLIENTE_URL,
    preheader: `${tipoLabel}: ${params.titulo}${vencBr ? ` · Vencimento em ${vencBr}` : ''}`,
  });

  const text = [
    greeting,
    '',
    intro,
    '',
    `Empresa: ${nomeEmpresa}`,
    `Documento: ${params.titulo}`,
    compBr ? `Competência: ${compBr}` : '',
    vencBr ? `Vencimento: ${vencBr}` : '',
    valorBr ? `Valor: ${valorBr}` : '',
    params.infoAdicionalPortal ? `Observação: ${params.infoAdicionalPortal}` : '',
    '',
    `Acesse o Portal do Cliente: ${PORTAL_CLIENTE_URL}`,
    '',
    branding.signature || branding.companyName,
  ]
    .filter(Boolean)
    .join('\n');

  return sendResendEmail({ to: emails, subject, html, text, branding });
}

export async function sendNovaSolicitacaoEmailToClient(params: {
  officeId: string;
  clienteId: string;
  titulo: string;
  descricao?: string;
  dataLimite?: string;
}): Promise<SendEmailResult> {
  const branding = await loadOfficeEmailBranding(params.officeId);
  if (!branding.enabled || !branding.notifyClientNewSolicitacao) {
    return { sent: false, reason: 'disabled_by_office' };
  }

  const { nomeEmpresa, emails } = await resolveClientEmailInfo(params.clienteId, params.officeId);
  if (emails.length === 0) {
    return { sent: false, reason: 'client_has_no_email' };
  }

  const limiteBr = formatDateBr(params.dataLimite);
  const subject = `Documento solicitado: ${params.titulo}${limiteBr ? ` (até ${limiteBr})` : ''} — ${branding.companyName}`;
  const greeting = branding.customGreeting || `Olá, ${nomeEmpresa},`;
  const intro = `A ${branding.companyName} solicitou o envio de um documento pelo Portal do Cliente. Você pode anexar o arquivo diretamente pelo computador ou celular.`;

  const html = renderEmailShell({
    branding,
    badgeText: 'Solicitação de documento',
    badgeBg: '#F3E8FF',
    badgeColor: '#6B21A8',
    headline: params.titulo,
    greeting,
    intro,
    details: [
      { label: 'Empresa', value: nomeEmpresa },
      { label: 'Documento solicitado', value: params.titulo },
      { label: 'Prazo de envio', value: limiteBr || 'O quanto antes', highlight: Boolean(limiteBr) },
    ],
    note: params.descricao,
    ctaLabel: 'Enviar documento pelo Portal',
    ctaUrl: PORTAL_CLIENTE_URL,
    preheader: `Solicitação de documento: ${params.titulo}${limiteBr ? ` · Prazo ${limiteBr}` : ''}`,
  });

  const text = [
    greeting,
    '',
    intro,
    '',
    `Empresa: ${nomeEmpresa}`,
    `Solicitação: ${params.titulo}`,
    limiteBr ? `Prazo: ${limiteBr}` : '',
    params.descricao ? `Instruções: ${params.descricao}` : '',
    '',
    `Enviar pelo Portal do Cliente: ${PORTAL_CLIENTE_URL}`,
    '',
    branding.signature || branding.companyName,
  ]
    .filter(Boolean)
    .join('\n');

  return sendResendEmail({ to: emails, subject, html, text, branding });
}

export async function sendDocumentoRecebidoEmailToOffice(params: {
  officeId: string;
  clienteId: string;
  titulo: string;
  arquivoNome?: string;
  tipoResposta?: string;
  mensagemCliente?: string;
}): Promise<SendEmailResult> {
  const branding = await loadOfficeEmailBranding(params.officeId);
  if (!branding.enabled || !branding.notifyOfficeDocReceived) {
    return { sent: false, reason: 'disabled_by_office' };
  }

  const officeEmails = parseEmails(branding.officeAlertEmail);
  if (officeEmails.length === 0) {
    return { sent: false, reason: 'office_has_no_email' };
  }

  const { nomeEmpresa } = await resolveClientEmailInfo(params.clienteId, params.officeId);
  const semMovimento = params.tipoResposta === 'sem_movimento';
  const subject = `Documento recebido: ${nomeEmpresa} — ${params.titulo}`;
  const intro = semMovimento
    ? `O cliente ${nomeEmpresa} respondeu à solicitação informando que não houve movimento no período.`
    : `O cliente ${nomeEmpresa} enviou o documento solicitado pelo Portal do Cliente.`;

  const html = renderEmailShell({
    branding,
    badgeText: 'Documento recebido',
    badgeBg: '#E6F4EA',
    badgeColor: '#137333',
    headline: `${params.titulo}`,
    greeting: `Olá, equipe ${branding.companyName},`,
    intro,
    details: [
      { label: 'Cliente', value: nomeEmpresa },
      { label: 'Solicitação', value: params.titulo },
      { label: 'Resposta', value: semMovimento ? 'Sem movimento' : params.arquivoNome || 'Arquivo anexado', highlight: true },
    ],
    note: params.mensagemCliente,
    ctaLabel: 'Abrir Solicitações no Calc',
    ctaUrl: `${PORTAL_CONTADOR_URL}/?page=solicitacoes-documentos`,
    preheader: `${nomeEmpresa} respondeu: ${params.titulo}`,
  });

  const text = [
    intro,
    '',
    `Cliente: ${nomeEmpresa}`,
    `Solicitação: ${params.titulo}`,
    semMovimento ? 'Resposta: Sem movimento' : `Arquivo: ${params.arquivoNome || 'Arquivo anexado'}`,
    params.mensagemCliente ? `Mensagem do cliente: ${params.mensagemCliente}` : '',
    '',
    `Abrir no sistema: ${PORTAL_CONTADOR_URL}/?page=solicitacoes-documentos`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendResendEmail({ to: officeEmails, subject, html, text, branding });
}

export async function sendPagamentoConfirmadoEmailToOffice(params: {
  officeId: string;
  clienteId: string;
  titulo: string;
  competencia?: string;
  comprovanteNome?: string;
}): Promise<SendEmailResult> {
  const branding = await loadOfficeEmailBranding(params.officeId);
  if (!branding.enabled || !branding.notifyOfficePaymentConfirmed) {
    return { sent: false, reason: 'disabled_by_office' };
  }

  const officeEmails = parseEmails(branding.officeAlertEmail);
  if (officeEmails.length === 0) {
    return { sent: false, reason: 'office_has_no_email' };
  }

  const { nomeEmpresa } = await resolveClientEmailInfo(params.clienteId, params.officeId);
  const compBr = formatCompetenciaBr(params.competencia);
  const subject = params.comprovanteNome
    ? `Comprovante enviado: ${nomeEmpresa} — ${params.titulo}`
    : `Pagamento confirmado: ${nomeEmpresa} — ${params.titulo}`;

  const html = renderEmailShell({
    branding,
    badgeText: params.comprovanteNome ? 'Comprovante enviado' : 'Pagamento confirmado',
    badgeBg: '#E6F4EA',
    badgeColor: '#137333',
    headline: params.titulo,
    greeting: `Olá, equipe ${branding.companyName},`,
    intro: `O cliente ${nomeEmpresa} registrou o pagamento da obrigação diretamente no Portal do Cliente.`,
    details: [
      { label: 'Cliente', value: nomeEmpresa },
      { label: 'Obrigação', value: params.titulo },
      { label: 'Competência', value: compBr },
      { label: 'Comprovante', value: params.comprovanteNome || 'Confirmado no portal', highlight: true },
    ],
    ctaLabel: 'Abrir Obrigações no Calc',
    ctaUrl: `${PORTAL_CONTADOR_URL}/?page=obrigacoes`,
    preheader: `${nomeEmpresa} confirmou pagamento de ${params.titulo}`,
  });

  const text = [
    `O cliente ${nomeEmpresa} registrou o pagamento de ${params.titulo}.`,
    compBr ? `Competência: ${compBr}` : '',
    params.comprovanteNome ? `Comprovante: ${params.comprovanteNome}` : '',
    `Abrir no sistema: ${PORTAL_CONTADOR_URL}/?page=obrigacoes`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendResendEmail({ to: officeEmails, subject, html, text, branding });
}

export async function sendTestBrandedEmail(params: {
  officeId: string;
  toEmail: string;
}): Promise<SendEmailResult> {
  const branding = await loadOfficeEmailBranding(params.officeId);
  const html = renderEmailShell({
    branding,
    badgeText: 'E-mail de teste',
    badgeBg: '#E8F0FE',
    badgeColor: branding.brandColor,
    headline: 'Seu modelo de e-mail está pronto!',
    greeting: branding.customGreeting || 'Olá, Cliente Exemplo LTDA,',
    intro: `É exatamente com esta aparência personalizada que os clientes da ${branding.companyName} receberão avisos de novas guias, certidões e solicitações de documentos.`,
    details: [
      { label: 'Empresa', value: 'Cliente Exemplo LTDA' },
      { label: 'Obrigação / Guia', value: 'DAS — Simples Nacional' },
      { label: 'Competência', value: '12/2026' },
      { label: 'Vencimento', value: '20/01/2027', highlight: true },
      { label: 'Valor', value: 'R$ 1.245,80', highlight: true },
    ],
    note: 'Os clientes podem responder este e-mail diretamente para o endereço configurado do seu escritório.',
    ctaLabel: 'Acessar guia no Portal',
    ctaUrl: PORTAL_CLIENTE_URL,
    preheader: `Prévia do e-mail personalizado de ${branding.companyName}`,
  });

  const text = `Prévia de e-mail personalizado de ${branding.companyName}. Portal: ${PORTAL_CLIENTE_URL}`;
  return sendResendEmail({
    to: [params.toEmail],
    subject: `[Teste] E-mail personalizado — ${branding.companyName}`,
    html,
    text,
    branding,
  });
}
