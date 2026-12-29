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

export interface InlineLogoAttachment {
  filename: string;
  content: string;
  content_id: string;
}

export interface OfficeEmailBranding {
  officeId: string;
  companyName: string;
  senderName: string;
  replyToEmail: string;
  officeAlertEmail: string;
  brandColor: string;
  logoUrl: string;
  inlineLogo?: InlineLogoAttachment;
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

function parseInlineLogo(rawLogo: string): InlineLogoAttachment | undefined {
  const match = rawLogo.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return undefined;
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const content = match[2].replace(/\s+/g, '');
  // Limite de ~350 KB em base64 para manter o e-mail leve e rápido
  if (!content || content.length > 480000) return undefined;
  return {
    filename: `logo.${ext}`,
    content,
    content_id: 'office-logo',
  };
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
    const logoUrl = /^https:\/\//i.test(rawLogo) ? rawLogo : '';
    const inlineLogo = !logoUrl ? parseInlineLogo(rawLogo) : undefined;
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
      inlineLogo,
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

  const logoSrc = branding.logoUrl || (branding.inlineLogo ? `cid:${branding.inlineLogo.content_id}` : '');
  const headerLogoCell = logoSrc
    ? `<td style="padding-right:12px;vertical-align:middle;">
         <img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(branding.companyName)}" style="max-height:34px;max-width:120px;display:block;border:0;border-radius:6px;" />
       </td>`
    : '';

  const visibleDetails = params.details.filter((d) => Boolean(d.value));
  const detailRows = visibleDetails
    .map((d, index) => {
      const isLast = index === visibleDetails.length - 1;
      const borderStyle = isLast ? 'border-bottom:none;' : 'border-bottom:1px solid #eef2f6;';
      return `
      <tr>
        <td style="padding:10px 0;${borderStyle}color:#5f6368;font-size:13px;width:38%;vertical-align:top;">
          ${escapeHtml(d.label)}
        </td>
        <td style="padding:10px 0;${borderStyle}color:${d.highlight ? '#1f1f1f' : '#1f1f1f'};font-size:13.5px;font-weight:${d.highlight ? '600' : '500'};text-align:right;vertical-align:top;font-variant-numeric:tabular-nums;">
          ${escapeHtml(d.value)}
        </td>
      </tr>`;
    })
    .join('');

  const noteHtml = params.note
    ? `<div style="margin-top:20px;padding:2px 0 2px 14px;border-left:2px solid #d3e3fd;color:#5f6368;font-size:13px;line-height:1.6;">
         <span style="color:#1f1f1f;font-weight:600;">Observação:</span> ${escapeHtml(params.note)}
       </div>`
    : '';

  const contactParts = [
    branding.whatsapp ? `WhatsApp ${branding.whatsapp}` : '',
    branding.phone && branding.phone !== branding.whatsapp ? `Tel. ${branding.phone}` : '',
    branding.replyToEmail ? branding.replyToEmail : '',
  ].filter(Boolean);

  const signatureText = branding.signature || `Atenciosamente, ${branding.companyName}`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(params.headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafd;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f1f1f;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafd;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5eaf2;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px 18px 32px;border-bottom:1px solid #eef2f6;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  ${headerLogoCell}
                  <td style="vertical-align:middle;">
                    <div style="font-size:15px;font-weight:600;color:#1f1f1f;line-height:1.3;letter-spacing:-0.01em;">
                      ${escapeHtml(branding.companyName)}
                    </div>
                    <div style="font-size:12px;color:#5f6368;margin-top:2px;">
                      Portal do Cliente
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 26px 32px;">
              <div style="font-size:12px;font-weight:600;color:${branding.brandColor};margin:0 0 6px 0;">
                ${escapeHtml(params.badgeText)}
              </div>
              <h1 style="margin:0 0 16px 0;font-size:20px;line-height:1.35;font-weight:600;color:#1f1f1f;letter-spacing:-0.015em;">
                ${escapeHtml(params.headline)}
              </h1>
              <p style="margin:0 0 8px 0;font-size:14px;line-height:1.6;color:#444746;">
                ${escapeHtml(params.greeting)}
              </p>
              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#444746;">
                ${escapeHtml(params.intro)}
              </p>

              ${
                detailRows
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eef2f6;border-bottom:1px solid #eef2f6;">
                      ${detailRows}
                     </table>`
                  : ''
              }

              ${noteHtml}

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:26px;">
                <tr>
                  <td align="center" style="border-radius:999px;background-color:${branding.brandColor};">
                    <a href="${escapeHtml(params.ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 22px;font-size:13.5px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:999px;">
                      ${escapeHtml(params.ctaLabel)}
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0 0;font-size:13px;line-height:1.6;color:#5f6368;">
                ${escapeHtml(signatureText)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 22px 32px;border-top:1px solid #eef2f6;font-size:12px;line-height:1.6;color:#747775;">
              <div style="color:#444746;font-weight:500;">${escapeHtml(branding.companyName)}</div>
              ${contactParts.length > 0 ? `<div style="margin-top:2px;">${escapeHtml(contactParts.join(' · '))}</div>` : ''}
              <div style="margin-top:6px;font-size:11.5px;color:#8e918f;">
                Caso precise falar com o escritório, basta responder diretamente a este e-mail.
              </div>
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
  if (params.branding.inlineLogo) {
    body.attachments = [params.branding.inlineLogo];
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
  reemitida?: boolean;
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
  const tipoLabel = params.semPagamento
    ? 'Novo documento'
    : params.reemitida
      ? 'Guia atualizada disponível'
      : 'Nova guia disponível';
  const subject = `${tipoLabel}: ${params.titulo}${vencBr ? ` (venc. ${vencBr})` : ''} — ${branding.companyName}`;

  const greeting = branding.customGreeting || `Olá, ${nomeEmpresa},`;
  const intro = params.semPagamento
    ? `Um novo documento contábil foi disponibilizado pela ${branding.companyName} no seu Portal do Cliente.`
    : params.reemitida
      ? `A guia atualizada (recalculada) foi disponibilizada pela ${branding.companyName} no seu Portal do Cliente. Acesse o portal para baixar e confirmar o pagamento.`
      : `Uma nova guia de pagamento foi disponibilizada pela ${branding.companyName} no seu Portal do Cliente. Acesse o portal para visualizar, baixar e confirmar o pagamento.`;

  const html = renderEmailShell({
    branding,
    badgeText: params.semPagamento ? 'Documento disponível' : params.reemitida ? 'Guia atualizada' : 'Guia disponível',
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
    badgeText: 'E-mail de teste · Guia disponível',
    badgeBg: '#E8F0FE',
    badgeColor: branding.brandColor,
    headline: 'DAS — Simples Nacional',
    greeting: branding.customGreeting || 'Olá, Cliente Exemplo LTDA,',
    intro: `Uma nova guia de pagamento foi disponibilizada pela ${branding.companyName} no Portal do Cliente. Acesse abaixo para visualizar o arquivo e confirmar o pagamento.`,
    details: [
      { label: 'Empresa', value: 'Cliente Exemplo LTDA' },
      { label: 'Obrigação', value: 'DAS — Simples Nacional' },
      { label: 'Competência', value: '12/2026' },
      { label: 'Vencimento', value: '20/01/2027', highlight: true },
      { label: 'Valor', value: 'R$ 1.245,80', highlight: true },
    ],
    note: 'Este é um envio de teste. As respostas dos clientes são direcionadas automaticamente para o e-mail configurado do escritório.',
    ctaLabel: 'Acessar no Portal do Cliente',
    ctaUrl: PORTAL_CLIENTE_URL,
    preheader: `Prévia do e-mail de ${branding.companyName}`,
  });

  const text = `Prévia de e-mail personalizado de ${branding.companyName}. Portal: ${PORTAL_CLIENTE_URL}`;
  return sendResendEmail({
    to: [params.toEmail],
    subject: `[Teste] Guia disponível: DAS — Simples Nacional — ${branding.companyName}`,
    html,
    text,
    branding,
  });
}
