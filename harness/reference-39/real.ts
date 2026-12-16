import { fstatSync, readFileSync, writeSync } from 'node:fs'
import { isatty } from 'node:tty'
import { Agent } from '@mastra/core/agent'
import { ModelRouterLanguageModel } from '@mastra/core/llm'

// Solo WSL tras el preflight de #41. La salida del SDK se descarta fuera del proceso.
let started: number | undefined
async function once() {
  if (process.getuid?.() === 0 || process.env.MASTRA_TELEMETRY_DISABLED !== '1' ||
      !fstatSync(0).isFIFO() || !(isatty(3) || fstatSync(3).isFIFO()) ||
      ![1, 2].every(fd => fstatSync(fd).isCharacterDevice() && !isatty(fd))) throw new Error()
  const apiKey = readFileSync(0, 'utf8')
  if (!/^[!-~]+$/.test(apiKey)) throw new Error()

  const model = new ModelRouterLanguageModel({
    providerId: 'nvidia', modelId: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    api: 'chat', apiKey,
  })
  const agent = new Agent({
    id: 'r001-7', name: 'Referencia', instructions: 'Responde con una palabra.', model,
  })
  started = performance.now()
  const result = await agent.generate('Escribe uno.', {
    maxSteps: 1, toolChoice: 'none',
    modelSettings: { maxRetries: 0, maxOutputTokens: 64, timeout: { totalMs: 30_000 } },
  })
  const text = result.text.trim()
  const ok = !result.error && result.finishReason !== 'error' && !result.toolCalls.length &&
    text.length > 0 && !text.includes(apiKey)
  const usage = result.usage
  return {
    status: ok ? 'OK' : 'STOP', text: ok ? text : undefined,
    inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null,
    totalTokens: usage?.totalTokens ?? null, reasoningTokens: usage?.reasoningTokens ?? null,
  }
}

const report = await once().catch(() => ({ status: 'STOP' }))
const ms = started === undefined ? null : Math.round(performance.now() - started)
if (report.status !== 'OK') process.exitCode = 1
writeSync(3, JSON.stringify({ ...report, ms }) + '\n')
