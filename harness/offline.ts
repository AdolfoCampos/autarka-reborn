import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { OfflineTrial, modelId, fixture, target } from './admission.js'

const usage = { prompt_tokens: 400, completion_tokens: 10, total_tokens: 410 }
const headers = { 'content-type': 'text/event-stream' }
function stream(text: string, metrics: unknown = usage, finish = 'stop') {
  const frame = {
    model: modelId, choices: [{ index: 0, delta: { content: text }, finish_reason: finish }],
    x_groq: { usage: metrics },
  }
  return new Response('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n', { headers })
}

// Inyectar antes de cargar Core. No se conserva el fetch original.
let calls = 0
let attempts = 0
const trial = new OfflineTrial(() => stream('respuesta' + ++calls), () => 400)
// Otro escenario, con presupuesto propio y una respuesta 429 sintética.
let rejectedCalls = 0
let rejectedAttempts = 0
const limited = new OfflineTrial(() => {
  rejectedCalls++
  return new Response(null, { status: 429, headers: { 'Retry-After': '1' } })
}, () => 400)
let testingLimit = false
globalThis.fetch = (url, init) => {
  if (testingLimit) {
    rejectedAttempts++
    return limited.fetch(url, init)
  }
  attempts++
  return trial.fetch(url, init)
}
process.on('SIGINT', () => { trial.cancel(); limited.cancel() })
const { Agent } = await import('@mastra/core/agent')
const { AgentController } = await import('@mastra/core/agent-controller')
const { Mastra } = await import('@mastra/core/mastra')
const { InMemoryStore } = await import('@mastra/core/storage')
const { Memory } = await import('@mastra/memory')
const model = { providerId: 'groq', modelId, apiKey: fixture, api: 'chat' as const }
const storage = new InMemoryStore()
const memory = new Memory({ storage, options: {
  lastMessages: 6, generateTitle: false, semanticRecall: false,
  workingMemory: { enabled: false }, observationalMemory: false,
} })
const agent = new Agent({
  id: 'prueba', name: 'Prueba', instructions: 'Ensayo local',
  model, memory, tools: {}, defaultOptions: { modelSettings: { maxRetries: 0, maxOutputTokens: 512 } },
})
const local = new AgentController({
  id: 'local', agent, memory, maxSteps: 1,
  modes: [{ id: 'prueba' }],
  includeDefaultGateways: false, modelFallbacks: false,
  disableBuiltinTools: ['ask_user', 'submit_plan', 'task_write', 'task_update',
    'task_complete', 'task_check', 'subagent'],
})
const mastra = new Mastra({ agentControllers: { local }, storage, logger: false })
try {
  await local.init()
  const session = await local.createSession({ id: 'local', resourceId: 'prueba', resumeLatestThread: false })
  const thread = session.thread.getId()
  assert.ok(thread)
  let output = ''
  let errors = 0
  const off = session.subscribe(e => {
    if (e.type === 'message_update' && e.event.type === 'text-delta') output += e.event.delta
    if (e.type === 'error') errors++
  })
  for (const content of ['uno', 'dos']) {
    if (calls) trial.advance(65000)
    trial.authorizeTurn(content)
    await session.sendMessage({ content, untilIdle: true })
    assert.equal(errors, 0)
    assert.equal(session.thread.getId(), thread)
    assert.equal(output, 'respuesta' + calls)
    output = ''
  }
  off()
  assert.equal(await local.deleteSession({ sessionId: 'local' }), true)
  assert.equal(trial.stopped, false)
  assert.throws(() => trial.authorizeTurn('tercero'), /STOP/)
  testingLimit = true
  const negative = await local.createSession({ id: 'negativa', resourceId: 'otro', resumeLatestThread: false })
  limited.authorizeTurn('rechazo')
  let failed = false
  const detach = negative.subscribe(e => {
    if (e.type === 'error') failed = true
  })
  try {
    await negative.sendMessage({ content: 'rechazo', untilIdle: true })
  } catch {
    failed = true
  }
  detach()
  assert.ok(failed && limited.stopped)
  assert.equal(await local.deleteSession({ sessionId: 'negativa' }), true)
} finally {
  await local.destroy()
  await mastra.shutdown()
}
assert.equal(rejectedCalls, 1)
assert.equal(rejectedAttempts, 1)
assert.equal(limited.reserved, 1536)
assert.equal(attempts, 2)
assert.equal(calls, 2)
assert.deepEqual(trial.starts, [0, 65000])
assert.equal(trial.reserved, 3072)
assert.deepEqual(trial.metrics.map(m => m.total), [410, 410])
console.log('Escenario 429 independiente: un intento, sin reintento del adaptador.')
console.log('Adaptador Groq offline: 2 POST, un hilo, historial OK, 3072 reservados, uso simulado 410 + 410.')

// Pruebas independientes del mismo control, sin sustituir su lógica.
const initial = [{ role: 'system', content: 'instrucción' }, { role: 'user', content: 'uno' }]
const body = { model: modelId, max_tokens: 512, stream: true, messages: initial }
function request(patch = {}): RequestInit {
  return {
    method: 'POST', body: JSON.stringify({ ...body, ...patch }),
    headers: { authorization: 'Bearer ' + fixture, 'content-type': 'application/json' },
  }
}
const second = request({ messages: [...initial, { role: 'assistant', content: 'ok' },
  { role: 'user', content: 'dos' }] })

let sends = 0
function scenario(reply: () => Response | Promise<Response> = () => stream('ok'), tokens = 1024, ceiling = 3072) {
  sends = 0
  const test = new OfflineTrial(() => {
    sends++
    return reply()
  }, () => tokens, ceiling)
  test.authorizeTurn('uno')
  return test
}

async function reject(test: OfflineTrial, expected: number, init = request(), url = target) {
  await assert.rejects(test.fetch(url, init), /STOP/)
  assert.ok(test.stopped)
  assert.throws(() => test.authorizeTurn('uno'), /STOP/)
  await assert.rejects(test.fetch(target, request()), /STOP/)
  assert.equal(sends, expected)
  assert.equal(test.reserved, expected * 1536)
}

await reject(scenario(), 0, request(), target + '?extra')
await reject(scenario(), 0, request(), target.replace('https:', 'http:'))
await reject(scenario(), 0, { ...request(), method: 'GET' })
await reject(scenario(), 0, { ...request(), redirect: 'follow' })
await reject(scenario(undefined, 1025), 0)
await reject(scenario(undefined, NaN), 0)
for (const change of [
  { model: 'otro' }, { tools: [{}] }, { stream: false }, { max_tokens: 513 },
  { max_completion_tokens: 1000 }, { messages: [{ role: 'user', content: 'auxiliar' }] },
]) await reject(scenario(), 0, request(change))

for (const reply of [
  () => new Response(null, { status: 307, headers: { location: target } }),
  () => new Response(null, { status: 429, headers: { 'Retry-After': '1' } }),
  () => stream('corte', usage, 'length'),
  () => stream('sin uso', null),
  () => stream('exceso', { ...usage, prompt_tokens: 1025, total_tokens: 1035 }),
  () => stream('exceso', { ...usage, completion_tokens: 513, total_tokens: 913 }),
  () => stream('inválido', { ...usage, total_tokens: 409 }),
  () => stream('inválido', { ...usage, completion_tokens_details: { reasoning_tokens: 11 } }),
  () => new Response('data: {}\n\n', { headers }),
  () => new Response('data: {}\n\ndata: [DONE]\n\n', { headers }),
  () => { throw new Error('desconexión') },
]) await reject(scenario(reply), 1)

for (const [delay, ceiling] of [[64999, 3072], [65000, 3071], [180000, 3072]]) {
  const test = scenario(undefined, 1024, ceiling)
  await test.fetch(target, request())
  test.authorizeTurn('dos')
  test.advance(delay)
  await reject(test, 1, second)
}
const cancelled = scenario()
cancelled.cancel()
await reject(cancelled, 0)
// La cancelación ocurre antes de que el transporte devuelva el control.
// El STOP debe llegar en las microtareas, sin depender del timeout del proceso.
const unhandled: unknown[] = []
const record = (reason: unknown) => { unhandled.push(reason) }
process.on('unhandledRejection', record)
try {
  for (const disconnect of [false, true]) {
    const test = scenario(() => {
      test.cancel()
      if (disconnect) throw new Error('desconexión tras cancelar')
      return new Promise<Response>(() => {})
    })
    const completed = reject(test, 1).then(() => true)
    const nextTurn = new Promise<false>(resolve => setImmediate(resolve, false))
    assert.equal(await Promise.race([completed, nextTurn]), true, 'STOP pendiente tras cancelar')
    await nextTurn
    assert.equal(unhandled.length, 0)
  }
} finally {
  process.off('unhandledRejection', record)
}
console.log('Cancelación síncrona: STOP inmediato, una entrega, 1536 retenidos, sin rechazos no manejados.')

// En éxito no hay abort que retire automáticamente un listener de un solo uso.
const signals: AbortSignal[] = []
const success = new OfflineTrial(signal => {
  signals.push(signal)
  return stream('ok')
}, () => 400)
success.authorizeTurn('uno')
await success.fetch(target, request())
assert.equal(getEventListeners(signals[0], 'abort').length, 0)

const auxiliary = scenario()
await auxiliary.fetch(target, request())
auxiliary.advance(65000)
await reject(auxiliary, 1, second)

const overlap = scenario()
const pending = assert.rejects(overlap.fetch(target, request()), /STOP/)
await reject(overlap, 1)
await pending

for (const action of ['cancelar', 'solicitud', 'global']) {
  let cancelled = false
  const test = scenario(() => new Response(new ReadableStream({
    cancel() { cancelled = true },
  }), { headers }))
  if (action === 'global') test.advance(170000)
  const reading = reject(test, 1)
  await new Promise<void>(resolve => setImmediate(resolve))
  if (action === 'cancelar') test.cancel()
  else test.advance(action === 'global' ? 10000 : 30000)
  await reading
  assert.ok(cancelled)
}
console.log('STOP terminal: límites, destino, concurrencia, auxiliares, 429, uso, SSE, cancelación y plazos OK.')
