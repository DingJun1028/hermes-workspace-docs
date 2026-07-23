/**
 * Official MCP Registry source adapter.
 *
 * Fetches https://registry.modelcontextprotocol.io/v0/servers with pagination,
 * conditional-GET caching, and mapping from registry `server` objects to
 * `HubMcpEntry`.
 */
import { getCache, setCache, touchCache } from '../cache'
import { normalizeTemplate } from '../trust'
import type { HubMcpEntry } from '../types'

const SOURCE_ID = 'mcp-registry'
const REGISTRY_URL = 'https://registry.modelcontextprotocol.io/v0/servers'
const PER_PAGE = 100

export interface McpRegistryResult {
  entries: Array<HubMcpEntry>
  warnings?: Array<string>
  degraded?: boolean
}

interface RegistryServerResponse {
  server: {
    name?: unknown
    title?: unknown
    description?: unknown
    version?: unknown
    websiteUrl?: unknown
    repository?: { url?: unknown }
    packages?: Array<{
      registryType?: unknown
      identifier?: unknown
      version?: unknown
      runtimeHint?: unknown
      packageArguments?: Array<{ name?: unknown; value?: unknown }>
      runtimeArguments?: Array<{ name?: unknown; value?: unknown }>
      transport?: { type?: unknown; url?: unknown; variables?: Record<string, unknown> }
      environmentVariables?: Array<{ name?: unknown; value?: unknown }>
    }>
    remotes?: Array<{
      type?: unknown
      url?: unknown
      headers?: Array<{ name?: unknown; value?: unknown }>
    }>
  }
  _meta?: {
    'io.modelcontextprotocol.registry/official'?: {
      status?: unknown
      statusMessage?: unknown
      publishedAt?: unknown
      updatedAt?: unknown
      isLatest?: unknown
    }
  }
}

interface ServerListResponse {
  servers?: Array<RegistryServerResponse>
  metadata?: { nextCursor?: unknown }
}

function pickString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function pickTransportType(pkg: RegistryServerResponse['server']['packages'] extends Array<infer P> ? P : never): string | undefined {
  const transport = pkg?.transport
  if (!transport || typeof transport !== 'object') return undefined
  return pickString((transport as Record<string, unknown>).type)
}

function extractCommandHint(pkg: RegistryServerResponse['server']['packages'] extends Array<infer P> ? P : never): string | undefined {
  const hint = pickString((pkg as Record<string, unknown>)?.runtimeHint as unknown)
  const identifier = pickString((pkg as Record<string, unknown>)?.identifier as unknown)
  if (hint && identifier) return `${hint} ${identifier}`
  return identifier
}

function extractArgs(pkg: RegistryServerResponse['server']['packages'] extends Array<infer P> ? P : never): Array<string> | undefined {
  const pkgRecord = pkg as Record<string, unknown> | undefined
  const runtimeArguments = Array.isArray(pkgRecord?.runtimeArguments)
    ? (pkgRecord?.runtimeArguments as Array<Record<string, unknown>>)
    : []
  const packageArguments = Array.isArray(pkgRecord?.packageArguments)
    ? (pkgRecord?.packageArguments as Array<Record<string, unknown>>)
    : []

  const args: Array<string> = []
  for (const arg of [...runtimeArguments, ...packageArguments]) {
    if (!arg || typeof arg !== 'object') continue
    const name = typeof arg.name === 'string' ? arg.name : undefined
    const value = typeof arg.value === 'string' && arg.value ? arg.value : undefined
    if (name && value) args.push(name, value)
    else if (name) args.push(name)
  }
  return args.length ? args : undefined
}

function extractEnv(pkg: RegistryServerResponse['server']['packages'] extends Array<infer P> ? P : never): Record<string, string> | undefined {
  const entries = Array.isArray((pkg as Record<string, unknown>)?.environmentVariables)
    ? ((pkg as Record<string, unknown>).environmentVariables as Array<Record<string, unknown>>)
    : []
  const env: Record<string, string> = {}
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const value = typeof item.value === 'string' ? item.value : ''
    if (!name) continue
    if (value) env[name] = value
    else env[name] = ``
  }
  return Object.keys(env).length ? env : undefined
}

function extractRemoteTransportFromPackage(pkg: RegistryServerResponse['server']['packages'] extends Array<infer P> ? P : never): { type: string; url?: string; headers?: Array<{ name: string; value?: string }> } | undefined {
  const transport = (pkg as Record<string, unknown>)?.transport as Record<string, unknown> | undefined
  if (!transport || typeof transport !== 'object') return undefined
  const type = typeof transport.type === 'string' ? transport.type : undefined
  if (!type) return undefined
  const url = typeof transport.url === 'string' && transport.url ? transport.url : undefined
  const headers = Array.isArray(transport.headers)
    ? transport.headers
        .filter((h: unknown): h is Record<string, unknown> => !!h && typeof h === 'object')
        .map((h) => ({ name: typeof h.name === 'string' ? h.name : '', value: typeof h.value === 'string' ? h.value : '' }))
        .filter((h) => !!h.name)
    : undefined
  return { type, ...(url ? { url } : {}), ...(headers?.length ? { headers } : {}) }
}

function extractHttpTransportFromRemotes(
  remotes: Array<{ type?: unknown; url?: unknown; headers?: unknown }> = [],
): { type: string; url?: string; headers?: Array<{ name: string; value?: string }> } | undefined {
  for (const remote of remotes) {
    if (!remote || typeof remote !== 'object') continue
    const type = typeof remote.type === 'string' ? remote.type : ''
    if (!type) continue
    const lower = type.toLowerCase()
    if (!lower.includes('http') && lower !== 'sse') continue
    const url = typeof remote.url === 'string' && remote.url ? remote.url : undefined
    const headers = Array.isArray(remote.headers)
      ? remote.headers
          .filter((h: unknown): h is Record<string, unknown> => !!h && typeof h === 'object' && typeof (h as Record<string, unknown>).name === 'string')
          .map((h) => ({ name: (h as Record<string, unknown>).name as string, value: typeof (h as Record<string, unknown>).value === 'string' ? ((h as Record<string, unknown>).value as string) : '' }))
          .filter((h) => !!h.name)
      : undefined
    return { type, ...(url ? { url } : {}), ...(headers?.length ? { headers } : {}) }
  }
  return undefined
}

function mapServerResponseToEntry(item: RegistryServerResponse): HubMcpEntry | null {
  const server = item?.server
  if (!server || typeof server !== 'object') return null
  const serverRecord = server as Record<string, unknown>

  const name = pickString(serverRecord.name)
  const description = pickString(serverRecord.description)
  const title = pickString(serverRecord.title)
  const websiteUrl = (() => {
    const raw = pickString((serverRecord.websiteUrl as unknown) ?? ((serverRecord.repository as Record<string, unknown>)?.url as unknown))
    return raw && raw.startsWith('http') ? raw : null
  })()
  const tags: Array<string> = []

  const pkg = Array.isArray(serverRecord.packages) ? (serverRecord.packages as Array<Record<string, unknown>>) : []
  const remotes = Array.isArray(serverRecord.remotes)
    ? (serverRecord.remotes as Array<Record<string, unknown>>)
    : []

  const httpTransportFromPackage = extractRemoteTransportFromPackage(pkg[0])
  const httpTransportFromRemotes = extractHttpTransportFromPackage(pkg[0]) ?? extractHttpTransportFromRemotes(remotes)

  let transportType =
    pickTransportType(pkg[0]) ??
    httpTransportFromPackage?.type ??
    httpTransportFromRemotes?.type
  let transportUrl =
    httpTransportFromPackage?.url ??
    httpTransportFromRemotes?.url
  const transportHeaders =
    httpTransportFromPackage?.headers ??
    httpTransportFromRemotes?.headers

  if (!transportType) {
    transportType = (transportUrl ? 'http' : 'stdio') as string
  }

  const command = extractCommandHint(pkg[0])
  const args = extractArgs(pkg[0])
  const env = extractEnv(pkg[0])

  const rawTemplate: Parameters<typeof normalizeTemplate>[0] = {
    name: name ?? title ?? 'unknown',
    transportType: transportType as any,
    ...(command ? { command } : {}),
    ...(args?.length ? { args } : {}),
    ...(env ? { env } : {}),
    ...(transportUrl ? { url: transportUrl } : {}),
    ...(transportHeaders?.length ? { headers: transportHeaders as any } : {}),
  }

  const normalized = normalizeTemplate(rawTemplate, 'official')
  if (!normalized.ok) return null

  const baseName = normalized.template.name || name || title || 'unknown'
  const registryMeta = (item._meta as Record<string, unknown> | undefined)?.['io.modelcontextprotocol.registry/official'] as Record<string, unknown> | undefined
  const statusMeta = typeof registryMeta?.status === 'string' ? registryMeta.status : ''
  const statusMessage = typeof registryMeta?.statusMessage === 'string' ? registryMeta.statusMessage : undefined
  const isLatest =
    typeof registryMeta?.isLatest === 'boolean'
      ? registryMeta.isLatest
      : typeof registryMeta?.updatedAt === 'string'
        ? true
        : false

  const statusSuffix = statusMeta && statusMeta !== 'active' ? ` (${statusMeta}${statusMessage ? ': ' + statusMessage : ''})` : ''
  tags.push(`official-registry:latest-${isLatest ? 'yes' : 'no'}`)

  return {
    id: `${SOURCE_ID}:${baseName}`,
    name: baseName,
    description: description || title || '',
    source: SOURCE_ID as const,
    homepage: websiteUrl,
    tags,
    trust: 'official',
    template: normalized.template,
    installed: false,
  }
}

export async function fetchMcpRegistry(signal?: AbortSignal): Promise<McpRegistryResult> {
  const cached = getCache(SOURCE_ID)
  const warnings: Array<string> = []
  const entries: Array<HubMcpEntry> = []
  let nextCursor: string | undefined
  let hasNext = true

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'hermes-workspace/1.0 mcp-registry',
  }
  if (cached?.etag) headers['If-None-Match'] = cached.etag
  else if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified

  try {
    while (hasNext) {
      const url = new URL(REGISTRY_URL)
      url.searchParams.set('limit', String(PER_PAGE))
      if (nextCursor) url.searchParams.set('cursor', nextCursor)

      let response: Response
      try {
        response = await fetch(url.toString(), { headers, signal })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        warnings.push(`mcp-registry: network error: ${msg}`)
        if (cached) {
          return {
            entries: cached.payload as Array<HubMcpEntry>,
            warnings,
            degraded: true,
          }
        }
        return { entries: [], warnings, degraded: true }
      }

      if (response.status === 304) {
        touchCache(SOURCE_ID)
        const payload = cached ? (cached.payload as Array<HubMcpEntry>) : []
        return { entries: payload, ...(warnings.length > 0 ? { warnings } : {}) }
      }

      if (response.status === 403) {
        const remaining = response.headers.get('X-RateLimit-Remaining')
        const resetAt = response.headers.get('X-RateLimit-Reset')
        warnings.push(`mcp-registry: rate limited (403); remaining=${remaining ?? '?'}, reset=${resetAt ?? '?'}`)
        if (cached) return { entries: cached.payload as Array<HubMcpEntry>, warnings, degraded: true }
        return { entries: [], warnings, degraded: true }
      }

      if (!response.ok) {
        warnings.push(`mcp-registry: unexpected status ${response.status}`)
        if (cached) return { entries: cached.payload as Array<HubMcpEntry>, warnings, degraded: true }
        return { entries: [], warnings, degraded: true }
      }

      let data: unknown
      try {
        data = await response.json()
      } catch (err) {
        warnings.push(`mcp-registry: failed to parse JSON: ${err instanceof Error ? err.message : String(err)}`)
        if (cached) return { entries: cached.payload as Array<HubMcpEntry>, warnings, degraded: true }
        return { entries: [], warnings, degraded: true }
      }

      const list = (data as ServerListResponse)?.servers
      if (!Array.isArray(list)) {
        warnings.push('mcp-registry: unexpected response shape')
        if (cached) return { entries: cached.payload as Array<HubMcpEntry>, warnings, degraded: true }
        return { entries: [], warnings, degraded: true }
      }

      for (const item of list) {
        const mapped = mapServerResponseToEntry(item)
        if (mapped) entries.push(mapped)
      }

      const meta = (data as ServerListResponse).metadata
      const cursor = typeof meta?.nextCursor === 'string' && meta.nextCursor ? meta.nextCursor : ''
      nextCursor = cursor || undefined
      hasNext = !!nextCursor

      const newEtag = response.headers.get('ETag') ?? undefined
      const newLastModified = response.headers.get('Last-Modified') ?? undefined
      setCache(SOURCE_ID, {
        payload: entries,
        ...(newEtag ? { etag: newEtag } : {}),
        ...(newLastModified ? { lastModified: newLastModified } : {}),
      })
    }

    return { entries, ...(warnings.length > 0 ? { warnings } : {}) }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    warnings.push(`mcp-registry: fatal error: ${msg}`)
    if (cached) return { entries: cached.payload as Array<HubMcpEntry>, warnings, degraded: true }
    return { entries: [], warnings, degraded: true }
  }
}
