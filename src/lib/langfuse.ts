import { Langfuse } from 'langfuse'

export type LangfuseConfig = {
  publicKey?: string
  secretKey?: string
  baseUrl?: string
  enabled?: boolean
}

let client: Langfuse | null = null
let initialized = false

export function initLangfuse(config: LangfuseConfig = {}): Langfuse | null {
  if (initialized) return client
  const enabled = config.enabled ?? process.env.LANGFUSE_ENABLED !== 'false'
  if (!enabled) {
    console.info('[langfuse] tracing disabled via LANGFUSE_ENABLED=false')
    return null
  }
  const publicKey = config.publicKey || process.env.LANGFUSE_PUBLIC_KEY
  const secretKey = config.secretKey || process.env.LANGFUSE_SECRET_KEY
  const baseUrl =
    config.baseUrl ||
    process.env.LANGFUSE_BASE_URL ||
    'https://cloud.langfuse.com'

  if (!publicKey || !secretKey) {
    console.warn('[langfuse] missing public/secret key; tracing disabled')
    return null
  }

  client = new Langfuse({
    publicKey,
    secretKey,
    baseUrl,
    // Flush config: async, non-blocking
    flushAt: 15,
    flushInterval: 10_000,
  })

  initialized = true
  console.info(`[langfuse] initialized -> ${baseUrl}`)
  return client
}

export function getLangfuse(): Langfuse | null {
  if (!client && !initialized) {
    return initLangfuse()
  }
  return client
}

export async function traceLangfuse<T>(
  name: string,
  input: unknown,
  work: (trace: ReturnType<Langfuse['trace']>) => Promise<T>,
  meta?: Record<string, unknown>,
): Promise<T> {
  const langfuse = getLangfuse()
  if (!langfuse) {
    return work({
      id: 'noop',
      update: async () => {},
      span: async () => ({}),
    } as any)
  }

  const trace = langfuse.trace({
    name,
    input,
    metadata: meta,
    sessionId: meta?.sessionId as string | undefined,
  })

  try {
    const result = await work(trace)
    trace.update({ output: result })
    return result
  } catch (error) {
    trace.update({
      output: { error: error instanceof Error ? error.message : String(error) },
    })
    throw error
  }
}

export async function shutdownLangfuse() {
  if (!client) return
  try {
    await client.flushAsync();
    if (typeof (client as any).shutdownAsync === "function") {
      await (client as any).shutdownAsync();
    }
  } catch {
    // ignore flush errors in cleanup
  }
}
