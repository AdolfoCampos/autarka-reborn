import { fstatSync, readFileSync, writeSync } from 'node:fs'
import { isatty } from 'node:tty'
import { Agent } from '@mastra/core/agent'
import { ModelRouterLanguageModel } from '@mastra/core/llm'

// Solo WSL tras el preflight de #41. La salida del SDK se descarta fuera del proceso.
let started: number | undefined
let phase = 'input'
function stop(error: unknown, source: 'returned' | 'thrown') {
  let code = 'UNKNOWN'
  let http: number | null = null
  for (let i = 0; i < 5 && error instanceof Error; i++) {
    const e = error as Error & { code?: unknown, statusCode?: number }
    if (e.name === 'AI_APICallError' && typeof e.statusCode === 'number' &&
        Number.isInteger(e.statusCode) && e.statusCode >= 100 && e.statusCode <= 599) http ??= e.statusCode
    const known = ['AI_APICallError', 'AI_TypeValidationError', 'AI_JSONParseError',
      'AI_InvalidResponseDataError', 'AI_EmptyResponseBodyError', 'MastraTimeoutError',
      'AbortError', 'ERR_ACCESS_DENIED', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT',
      'ECONNREFUSED', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT', 'CERT_HAS_EXPIRED']
    code = known.find(value => value === e.code || value === e.name) ?? code
    error = e.cause
  }
  return { status: 'STOP', phase, source, code, http }
}

async function once() {
  if (process.getuid?.() === 0 || process.env.MASTRA_TELEMETRY_DISABLED !== '1' ||
      !fstatSync(0).isFIFO() || !(isatty(3) || fstatSync(3).isFIFO()) ||
      ![1, 2].every(fd => fstatSync(fd).isCharacterDevice() && !isatty(fd))) throw new Error()
  const apiKey = readFileSync(0, 'utf8')
  if (!/^[!-~]+$/.test(apiKey)) throw new Error()

  phase = 'setup'
  const model = new ModelRouterLanguageModel({
    providerId: 'nvidia', modelId: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    api: 'chat', apiKey,
  })
  const agent = new Agent({
    id: 'r001-7', name: 'Referencia', instructions: 'Responde con una palabra.', model,
  })
  phase = 'generate'
  started = performance.now()
  const result = await agent.generate('Escribe uno.', {
    maxSteps: 1, toolChoice: 'none',
    modelSettings: { maxRetries: 0, maxOutputTokens: 64, timeout: { totalMs: 30_000 } },
  })
  phase = 'output'
  if (result.error) return stop(result.error, 'returned')
  const text = result.text.trim()
  const ok = result.finishReason !== 'error' && !result.toolCalls.length &&
    text.length > 0 && !text.includes(apiKey)
  const usage = result.usage
  return {
    ...(ok ? { status: 'OK', text } : { status: 'STOP', phase, http: null,
      code: result.finishReason === 'error' ? 'UNKNOWN' : result.toolCalls.length ? 'TOOL_CALL'
        : !text ? 'EMPTY_TEXT' : 'REDACTED' }),
    inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null,
    totalTokens: usage?.totalTokens ?? null,
    reasoningTokens: usage?.reasoningTokens || null,
  }
}

const report = await once().catch(error => stop(error, 'thrown'))
const ms = started === undefined ? null : Math.round(performance.now() - started)
if (report.status !== 'OK') process.exitCode = 1
writeSync(3, JSON.stringify({ ...report, ms }) + '\n')
