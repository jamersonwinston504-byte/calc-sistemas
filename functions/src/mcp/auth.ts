import { createHash, timingSafeEqual } from 'crypto';

export type McpScope = 'read' | 'write';

export interface McpTokenEntry {
  token: string;
  officeId: string;
  operatorUid: string;
  operatorName?: string;
  scopes: McpScope[];
}

export interface McpAuthContext {
  officeId: string;
  operatorUid: string;
  operatorName: string;
  scopes: McpScope[];
}

export interface MinimalFirestoreLike {
  collection(name: string): {
    doc(id: string): {
      get(): Promise<{ exists: boolean; get(field: string): unknown }>;
    };
  };
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function constantTimeTokenEqual(left: string, right: string): boolean {
  if (!left || !right) return false;
  return timingSafeEqual(sha256(left), sha256(right));
}

function normalizeScopes(raw: unknown): McpScope[] {
  if (!Array.isArray(raw)) return ['read', 'write'];
  const valid = raw.filter((item): item is McpScope => item === 'read' || item === 'write');
  return valid.length ? [...new Set(valid)] : ['read'];
}

function normalizeEntry(raw: unknown, fallbackToken?: string): McpTokenEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const token = typeof record.token === 'string' && record.token.trim()
    ? record.token.trim()
    : (fallbackToken || '').trim();
  const operatorUid = typeof record.operatorUid === 'string' ? record.operatorUid.trim() : '';
  const officeId = typeof record.officeId === 'string' && record.officeId.trim()
    ? record.officeId.trim()
    : operatorUid;

  if (!token || !officeId || !operatorUid) return null;

  return {
    token,
    officeId,
    operatorUid,
    operatorName: typeof record.operatorName === 'string' && record.operatorName.trim()
      ? record.operatorName.trim()
      : 'Calc · Assistente MCP',
    scopes: normalizeScopes(record.scopes),
  };
}

/**
 * Aceita CALC_MCP_TOKENS em 3 formatos JSON:
 * 1) Array: [{ "token": "...", "officeId": "...", "operatorUid": "...", "scopes": ["read", "write"] }]
 * 2) Objeto único: { "token": "...", "officeId": "...", "operatorUid": "..." }
 * 3) Mapa token -> config: { "calc_mcp_...": { "officeId": "...", "operatorUid": "..." } }
 */
export function parseMcpTokensConfig(rawConfig: string): McpTokenEntry[] {
  if (!rawConfig || !rawConfig.trim()) {
    throw new Error('CALC_MCP_TOKENS não configurado.');
  }

  const parsed = JSON.parse(rawConfig) as unknown;
  const entries: McpTokenEntry[] = [];

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const normalized = normalizeEntry(item);
      if (normalized) entries.push(normalized);
    }
  } else if (parsed && typeof parsed === 'object') {
    const asSingle = normalizeEntry(parsed);
    if (asSingle) {
      entries.push(asSingle);
    } else {
      for (const [tokenKey, value] of Object.entries(parsed as Record<string, unknown>)) {
        const normalized = normalizeEntry(value, tokenKey);
        if (normalized) entries.push(normalized);
      }
    }
  }

  if (!entries.length) {
    throw new Error('CALC_MCP_TOKENS não contém nenhuma credencial válida.');
  }

  return entries;
}

export function extractBearerToken(headers: Record<string, unknown>): string {
  const authHeader = headers.authorization ?? headers.Authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) return match[1].trim();
  }

  const apiKeyHeader = headers['x-api-key'] ?? headers['X-Api-Key'];
  if (typeof apiKeyHeader === 'string' && apiKeyHeader.trim()) {
    return apiKeyHeader.trim();
  }

  return '';
}

export async function authenticateMcpRequest(
  headers: Record<string, unknown>,
  rawConfig: string,
  db: MinimalFirestoreLike,
): Promise<McpAuthContext | null> {
  const providedToken = extractBearerToken(headers);
  if (!providedToken) return null;

  const entries = parseMcpTokensConfig(rawConfig);
  let matched: McpTokenEntry | null = null;
  for (const entry of entries) {
    if (constantTimeTokenEqual(entry.token, providedToken)) {
      matched = entry;
    }
  }
  if (!matched) return null;

  let resolvedOfficeId = matched.officeId;
  try {
    const profile = await db.collection('usuarios').doc(matched.operatorUid).get();
    if (profile.exists) {
      const profileOfficeId = profile.get('officeId');
      if (typeof profileOfficeId === 'string' && profileOfficeId.trim()) {
        resolvedOfficeId = profileOfficeId.trim();
      }
    }
  } catch {
    // Mantém officeId configurado caso a leitura de perfil não esteja disponível.
  }

  return {
    officeId: resolvedOfficeId,
    operatorUid: matched.operatorUid,
    operatorName: matched.operatorName || 'Calc · Assistente MCP',
    scopes: matched.scopes,
  };
}

export function assertWriteScope(auth: McpAuthContext): void {
  if (!auth.scopes.includes('write')) {
    throw new Error('Este token MCP possui permissão somente leitura (escopo "write" ausente).');
  }
}
