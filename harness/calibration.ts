// El agente sigue sin sockets. Solo el broker separado importa el transporte.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { Readable } from 'node:stream'
import { checkServerIdentity, type PeerCertificate } from 'node:tls'
import { connect } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { fixture, modelId as groqModel, OfflineTrial, target as groqTarget, nimModel, nimTarget, profile, reasoningBudget } from './admission.js'

// Selección fija por el lanzador de pruebas. No se recibe por el canal del agente.
requireValid(process.argv[4] === 'groq' || process.argv[4] === 'nim')
const nim = process.argv[4] === 'nim'
const modelId = nim ? nimModel : groqModel
const target = nim ? nimTarget : groqTarget
const hostname = nim ? 'integrate.api.nvidia.com' : 'api.groq.com'
const reply = nim ? 'sí 🧪' : 'respuesta'
const turns = ['uno', 'dos']
const first = [{ role: 'system', content: 'Ensayo local' }, { role: 'user', content: turns[0] }]
const history = (content: string) => [...first, { role: 'assistant', content }, { role: 'user', content: turns[1] }]
const bytes = (messages: typeof first) => Buffer.byteLength(JSON.stringify(messages))
const headers = { 'content-type': 'text/event-stream' }
const maxRequest = 768
const maxReply = 32768

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('STOP')
}

// Un mensaje por turno. No aceptar líneas adicionales ni acumular sin límite.
async function receive(limit: number, source: Readable = process.stdin) {
  let buffer = Buffer.alloc(0)
  for await (const part of source.iterator({ destroyOnReturn: false })) {
    requireValid(buffer.length + part.length <= limit + 1)
    buffer = Buffer.concat([buffer, part])
    const end = buffer.indexOf(10)
    if (end < 0) continue
    requireValid(end === buffer.length - 1 && end <= limit)
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, end))
  }
  throw new Error('STOP')
}

function write(line: string, limit: number) {
  requireValid(!line.includes('\n') && Buffer.byteLength(line) <= limit)
  process.stdout.write(line + '\n')
}

const route = Object.freeze({
  url: target, method: 'POST', redirect: 'error', checkServerIdentity, servername: hostname, rejectUnauthorized: true,
})
type Sender = (destination: typeof route, json: string, signal: AbortSignal) => Response | Promise<Response>

const reduced = { gap: 65, call: 3000, global: 18000 }

function intermediary(send: Sender, permit?: { db: DatabaseSync, id: string }, native?: typeof reduced) {
  let outgoing = ''
  const trial = new OfflineTrial(signal => send(route, outgoing, signal), messages => {
    const size = bytes(messages)
    requireValid(size <= 512 && messages[0].content === first[0].content)
    // OfflineTrial ya exigió el modelo y max_tokens=512 del SDK, sin extras.
    outgoing = JSON.stringify(nim ? {
      model: modelId, messages, stream: true, max_tokens: 512, reasoning_budget: reasoningBudget,
    } : {
      model: modelId, messages, stream: true, max_completion_tokens: 512,
      reasoning_effort: 'low', include_reasoning: false,
    })
    return size + 512
  }, 3072, { calibration: !nim, nim, permit, native })
  return {
    trial,
    async accept(line: string) {
      try {
        requireValid(Buffer.byteLength(line) <= maxRequest && JSON.stringify(JSON.parse(line)) === line)
        trial.authorizeTurn(turns[trial.starts.length])
        const response = await trial.fetch(target, {
          method: 'POST', redirect: 'error', body: line,
          headers: { authorization: 'Bearer ' + fixture, 'content-type': 'application/json' },
        })
        return await response.text()
      } catch {
        trial.cancel()
        throw new Error('STOP')
      }
    },
  }
}

function synthetic(input: number, text = reply, output = 512, reasoning = nim ? 128 : 500) {
  const usage = { prompt_tokens: input, completion_tokens: output, total_tokens: input + output,
    completion_tokens_details: { reasoning_tokens: reasoning } }
  if (nim) {
    const data = (choices: object[], counts?: object) =>
      'data: ' + JSON.stringify({ model: modelId, choices, usage: counts }) + '\n\n'
    const raw = data([{ index: 0, delta: { role: 'assistant' }, finish_reason: null }]) +
      data([{ index: 0, delta: { content: text }, finish_reason: null }]) +
      data([{ index: 0, delta: {}, finish_reason: 'stop' }]) + data([], usage) + 'data: [DONE]\n\n'
    const encoded = Buffer.from(raw)
    const split = encoded.indexOf(0xc3) + 1
    return new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(encoded.subarray(0, split))
        controller.enqueue(encoded.subarray(split))
        controller.close()
      },
    }), { headers })
  }
  const choice = { index: 0, delta: { content: text }, finish_reason: 'stop' }
  const frame = { model: modelId, choices: [choice], x_groq: { usage } }
  return new Response('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n', { headers })
}

function assertAmbiguousUsage(trial: OfflineTrial) {
  assert.ok(trial.stopped && trial.reserved === 1536)
  assert.deepEqual(trial.metrics, [{ bytes: 76, estimate: 588, reserved: 1536, http: 200,
    status: 'STOP', input: null, output: null, total: null, reasoning: null, difference: null }])
}

async function broker(mode: string) {
  console.error('Intermediario sin sockets EPERM.')
  const db = new DatabaseSync(join(process.env.HOME!, (nim ? 'nim-' : '') + mode + '.sqlite'))
  db.exec(`CREATE TABLE trials(id TEXT PRIMARY KEY, state TEXT, reserved INTEGER);
           INSERT INTO trials VALUES ('fixture','ready',0)`)
  let calls = 0
  const { trial, accept } = intermediary((destination, json, signal) => {
    signal.throwIfAborted()
    calls++
    requireValid(destination.url === (nim ? 'https://integrate.api.nvidia.com/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions') &&
      destination.method === 'POST' && destination.redirect === 'error' &&
      destination.servername === hostname && destination.rejectUnauthorized)
    const messages = calls === 1 ? first : history(reply)
    // Comparar sin imprimir el cuerpo en caso de error.
    requireValid(json === JSON.stringify(nim ? {
      model: 'nvidia/nemotron-3.5-lightning-30b-a3b', messages, stream: true,
      max_tokens: 512, reasoning_budget: 128,
    } : { model: 'openai/gpt-oss-120b', messages,
      stream: true, max_completion_tokens: 512, reasoning_effort: 'low', include_reasoning: false }))
    requireValid(db.prepare('SELECT reserved FROM trials').get()?.reserved === calls * 1536)
    if (mode === 'cancel') {
      trial.cancel()
      signal.throwIfAborted()
    }
    if (mode === 'duplicate') {
      const excessive = { prompt_tokens: 1025, completion_tokens: 512, total_tokens: 1537,
        completion_tokens_details: { reasoning_tokens: 128 } }
      return synthetic(588).text().then(raw => new Response(
        raw.replace('"usage":', '"usage":' + JSON.stringify(excessive) + ',"usage":'), { headers }))
    }
    if (mode === '202') return new Response(null, { status: 202 })
    if (mode === '429') return new Response(null, { status: 429, headers: { 'Retry-After': '1' } })
    return synthetic(bytes(messages) + 512)
  }, { db, id: 'fixture' }, nim ? reduced : undefined)
  process.stdin.on('end', trial.cancel)
  process.stdin.on('error', trial.cancel)
  process.once('SIGINT', trial.cancel)
  try {
    if (mode === 'eof') {
      await assert.rejects(receive(maxRequest), /STOP/)
      assert.ok(process.stdin.readableEnded && trial.stopped && calls === 0 && trial.reserved === 0)
      console.error('EOF sin entrega.')
      return
    }
    for (const turn of turns) {
      const line = await receive(maxRequest)
      if (turn === turns[1]) {
        if (nim) await new Promise(resolve => setTimeout(resolve, reduced.gap + 5))
        else trial.advance(profile.gap)
      }
      if (mode !== 'success') {
        await assert.rejects(accept(line), /STOP/)
        assert.ok(trial.stopped && calls === (mode === 'invalid' ? 0 : 1))
        if (mode === 'duplicate') {
          assertAmbiguousUsage(trial)
        } else if (mode === 'invalid') {
          assert.ok(line === '{}' && trial.reserved === 0)
        } else if (mode === 'cancel') {
          assert.ok(trial.reserved === 1536 && trial.metrics[0].status === 'STOP' && trial.metrics[0].http === null)
        } else assert.equal(trial.metrics[0]?.http, Number(mode))
        write('STOP', maxReply)
        return
      }
      write(JSON.stringify(await accept(line)), maxReply)
    }
    assert.equal(calls, 2)
    if (nim) {
      assert.ok(trial.starts[1] - trial.starts[0] >= reduced.gap)
      assert.equal(trial.reserved, 3072)
      console.error('NIM: POST fijo, max_tokens=512, reasoning_budget=128, intervalo real >=65 ms.')
    }
  } finally {
    console.error('Calibración sintética', JSON.stringify({
      stopped: trial.stopped, reserved: trial.reserved, attempts: trial.metrics,
    }))
    trial.cancel()
    db.close()
  }
}

async function denySockets() {
  await assert.rejects(new Promise<void>((resolve, reject) => {
    const socket = connect(1, '127.0.0.1')
    socket.once('error', reject)
    socket.once('connect', () => { socket.destroy(); resolve() })
  }), { code: 'EPERM' })
}

async function agent(mode: string) {
  const single = nim && mode === 'single'
  let expected = reply
  let attempts = 0
  globalThis.fetch = async (url, init) => {
    attempts++
    requireValid(new Headers(init?.headers).get('authorization') === 'Bearer ' + fixture)
    requireValid(attempts <= (single ? 1 : 2) && url === target && init?.method === 'POST' && typeof init.body === 'string' &&
      (init.redirect ?? 'error') === 'error')
    const cancel = () => { process.stdout.end(); process.stdin.destroy() }
    init.signal?.throwIfAborted()
    init.signal?.addEventListener('abort', cancel, { once: true })
    let line
    try {
      if (mode === 'eof') { process.stdout.end(); throw new Error('STOP') }
      else write(mode === 'invalid' ? '{}' : init.body, maxRequest)
      line = await receive(maxReply)
    } finally {
      init.signal?.removeEventListener('abort', cancel)
    }
    requireValid(line !== 'STOP')
    const raw = JSON.parse(line)
    if (single) {
      expected = JSON.parse(raw.split('\n')[0].slice(6)).choices[0].delta.content
      requireValid(typeof expected === 'string' && expected.trim())
    }
    return new Response(raw, { headers })
  }
  const { createLocal } = await import('./native.js')
  const { local, mastra } = await createLocal(nim)
  try {
    await local.init()
    const session = await local.createSession({ id: 'local', resourceId: 'prueba', resumeLatestThread: false })
    const thread = session.thread.getId()
    requireValid(thread)
    let failed = false
    let text = ''
    const off = session.subscribe(e => {
      if (e.type === 'error') failed = true
      if (e.type === 'message_update' && e.event.type === 'text-delta') text += e.event.delta
    })
    for (const content of single ? ['uno'] : turns) {
      text = ''
      try {
        await session.sendMessage({ content, untilIdle: true })
      } catch {
        failed = true
      }
      if (failed) {
        requireValid(text === '')
        break
      }
      requireValid(text === expected && session.thread.getId() === thread)
    }
    off()
    if (single) requireValid(!failed && attempts === 1)
    else requireValid(failed === (mode !== 'success') && attempts === (failed ? 1 : 2))
    assert.ok(await local.deleteSession({ sessionId: 'local' }))
    console.error('Agente sin sockets EPERM. Intentos:', attempts, mode)
  } finally {
    await local.destroy()
    await mastra.shutdown()
  }
}

async function negatives() {
  // Solo identidad de hostname con SAN sintético. No hay handshake TLS.
  const cert = { subjectaltname: 'DNS:' + hostname } as PeerCertificate
  assert.equal(route.checkServerIdentity(route.servername, cert), undefined)
  assert.ok(route.checkServerIdentity('otro.invalid', cert))
  const chunks = (...parts: string[]) => Readable.from(parts.map(p => Buffer.from(p)))
  assert.equal(await receive(2, chunks('ñ', '\n')), 'ñ')
  await assert.rejects(receive(2, chunks('ñ', 'a\n')))
  await assert.rejects(receive(2, chunks('a\nb\n')))
  await assert.rejects(receive(2, chunks('a')))

  const body = { model: modelId, stream: true, max_tokens: 512, messages: first }
  const line = JSON.stringify(body)
  for (const extra of [
    { url: target }, { method: 'POST' }, { headers: {} }, { proxy: true }, { redirect: 'follow' },
    { reasoning_budget: -1 }, { response_format: {} }, { model: 'otro' }, { tools: [] }, { max_tokens: 511 }, { max_completion_tokens: 512 },
    { reasoning_effort: 'high' }, { include_reasoning: true }, { stream: false },
    { messages: [{ ...first[0], content: 'otro' }, first[1]] },
    { messages: [first[0], { ...first[1], content: 'otro' }] },
  ]) {
    let calls = 0
    const gate = intermediary(() => { calls++; return synthetic(588) })
    await assert.rejects(gate.accept(JSON.stringify({ ...body, ...extra })), /STOP/)
    assert.ok(gate.trial.stopped && !calls && !gate.trial.reserved)
  }

  // El segundo historial se reconstruye a partir de la respuesta realmente recibida.
  for (const size of [512, 513]) {
    const text = 'ñ' + 'a'.repeat(size - bytes(history('ñ')))
    let calls = 0
    const gate = intermediary(() => ++calls === 1 ? synthetic(588, text) : synthetic(1024))
    await gate.accept(line)
    gate.trial.advance(65000)
    const followup = gate.accept(JSON.stringify({ ...body, messages: history(text) }))
    if (size === 512) await followup
    else await assert.rejects(followup, /STOP/)
    assert.equal(calls, size === 512 ? 2 : 1)
    assert.equal(gate.trial.reserved, calls * 1536)
  }

  const mismatch = intermediary(() => synthetic(588))
  await mismatch.accept(line)
  mismatch.trial.advance(65000)
  await assert.rejects(mismatch.accept(JSON.stringify({ ...body, messages: history('alterada') })), /STOP/)
  assert.equal(mismatch.trial.starts.length, 1)

  const missing = { model: modelId, choices: [{ index: 0, delta: { content: 'x' }, finish_reason: 'stop' }] }
  // Exigir el esquema completo sin volcar la respuesta ante un fallo.
  for (const [http, input] of [[200, 587], [200, 589], [200, 1025], [429, null], [200, null]] as const) {
    let calls = 0
    const gate = intermediary(() => {
      calls++
      if (http === 429) return new Response(null, { status: 429 })
      if (input === null) return new Response('data: ' + JSON.stringify(missing) + '\n\ndata: [DONE]\n\n', { headers })
      return synthetic(input)
    })
    await assert.rejects(gate.accept(line), /STOP/)
    await assert.rejects(gate.accept(line), /STOP/)
    assert.ok(gate.trial.stopped && calls === 1 && gate.trial.reserved === 1536)
    const known = input !== null
    const expected = {
      bytes: 76, estimate: 588, reserved: 1536, http, status: 'STOP',
      input, output: known ? 512 : null, total: known ? input + 512 : null,
      reasoning: known ? (nim ? 128 : 500) : null, difference: known ? input - 588 : null,
    }
    assert.ok(isDeepStrictEqual(gate.trial.metrics, [expected]), 'evidencia STOP incompleta')
    console.error('STOP sintético sin reenvío', JSON.stringify(gate.trial.metrics[0]))
  }
  for (const response of [
    () => synthetic(588, 'x', 513), () => synthetic(588, 'x', 512, 513),
    () => new Response(null, { status: 307, headers: { location: target } }),
    () => new Response('data: {"error":{}}\n\ndata: [DONE]\n\n', { headers }),
    () => new Response('data: [DONE]\n\n', { headers }),
  ]) {
    let calls = 0
    const gate = intermediary(() => { calls++; return response() })
    await assert.rejects(gate.accept(line), /STOP/)
    await assert.rejects(gate.accept(line), /STOP/)
    assert.ok(gate.trial.stopped && calls === 1 && gate.trial.reserved === 1536)
  }
  if (nim) await nimNegatives(line)
  let cancelled = false
  const gate = intermediary((_, __, signal) => {
    signal.addEventListener('abort', () => { cancelled = true })
    return new Promise<Response>(() => {})
  })
  const pending = gate.accept(line)
  gate.trial.cancel()
  await assert.rejects(pending, /STOP/)
  assert.ok(cancelled && gate.trial.stopped && gate.trial.reserved === 1536)
  console.error('Canal, SAN sintético, esquema, 512/513 bytes, salida, discrepancias y STOP OK.')
}

async function nimNegatives(line: string) {
  assert.deepEqual(profile, { gap: 65000, call: 30000, global: 180000 })
  // Perfil íntegro con reloj nativo: el segundo envío inmediato debe fallar.
  const early = intermediary(() => synthetic(588), undefined, profile)
  try {
    await early.accept(line)
    await assert.rejects(early.accept(JSON.stringify({ ...JSON.parse(line), messages: history(reply) })), /STOP/)
    assert.ok(early.trial.stopped && early.trial.starts.length === 1 && early.trial.reserved === 1536)
  } finally {
    early.trial.cancel()
  }
  const raw = await synthetic(588).text()
  const frames = raw.trim().split('\n\n')
  // Las comillas y llaves dentro del texto no declaran propiedades.
  const quoted = intermediary(() => synthetic(588, 'sí {"usage":1,"usage":2}'))
  await quoted.accept(line)
  assert.equal(quoted.trial.metrics[0].status, 'OK')
  const duplicates = {
    usage: null, prompt_tokens: 1025, completion_tokens: 513, total_tokens: 1537,
    completion_tokens_details: { reasoning_tokens: 129 }, reasoning_tokens: 129,
  }
  for (const [key, invalid] of Object.entries(duplicates)) {
    const escaped = '\\u' + key.charCodeAt(0).toString(16).padStart(4, '0') + key.slice(1)
    for (const name of [key, escaped]) {
      const field = JSON.stringify(key) + ':'
      const candidate = raw.replace(field, '"' + name + '" : ' + JSON.stringify(invalid) + ', ' + field)
      assert.notEqual(candidate, raw)
      let calls = 0
      const gate = intermediary(() => { calls++; return new Response(candidate, { headers }) })
      await assert.rejects(gate.accept(line), /STOP/)
      await assert.rejects(gate.accept(line), /STOP/)
      assert.equal(calls, 1)
      assertAmbiguousUsage(gate.trial)
    }
  }
  console.error('NIM: 12 duplicados literales o escapados con último valor válido, STOP y uso null.')
  const malformed = [
    raw.replace(modelId, 'otro'), raw.replace('assistant', 'user'),
    raw.replace('"content"', '"tool_calls"'), raw.replace('"content"', '"reasoning_content"'),
    raw.replace('"stop"', '"length"'), raw.replace('data: [DONE]', ''),
    raw.replace(frames[3], frames[3] + '\n\n' + frames[3]),
    raw.replace('"total_tokens":1100', '"total_tokens":1099'),
    raw.replace('"reasoning_tokens":128', '"reasoning_tokens":129'),
    raw.replace('"reasoning_tokens":128', ''), raw.replace('"usage"', '"x_groq"'),
    raw.replace(reply, 'ñ'.repeat(16384)),
  ]
  for (const candidate of malformed) {
    assert.ok(candidate !== raw)
    let calls = 0
    const gate = intermediary(() => { calls++; return new Response(candidate, { headers }) })
    await assert.rejects(gate.accept(line), /STOP/)
    await assert.rejects(gate.accept(line), /STOP/)
    const [metric] = gate.trial.metrics
    assert.ok(calls === 1 && gate.trial.stopped && metric.status === 'STOP' && metric.reserved === 1536)
    if (candidate.includes('"length"')) assert.equal(metric.total, 1100)
    if (candidate.includes('"reasoning_tokens":129')) assert.equal(metric.reasoning, 129)
    if (candidate.split('"usage"').length > 2) assert.equal(metric.total, null)
  }
  for (const response of [
    new Response(Uint8Array.of(0xff), { headers }),
    ...[302, 422, 500].map(status => new Response(null, { status })),
  ]) {
    const gate = intermediary(() => response)
    await assert.rejects(gate.accept(line), /STOP/)
    assert.ok(gate.trial.stopped && gate.trial.starts.length === 1)
    assert.equal(gate.trial.metrics[0].http, response.status)
    assert.equal(gate.trial.metrics[0].total, null)
  }

  // Superar 3072 en dos intentos implica también superar un límite individual.
  let calls = 0
  const gate = intermediary(() => synthetic(++calls === 1 ? 588 : 1500))
  await gate.accept(line)
  gate.trial.advance(profile.gap)
  const followup = JSON.stringify({ ...JSON.parse(line), messages: history(reply) })
  await assert.rejects(gate.accept(followup), /STOP/)
  await assert.rejects(gate.accept(followup), /STOP/)
  assert.deepEqual(gate.trial.metrics.map(m => m.total), [1100, 2012])
  assert.ok(gate.trial.stopped && calls === 2 && gate.trial.reserved === 3072)

  for (const globalFirst of [true, false]) {
    let cancelled = false
    const timed = intermediary(() => new Response(new ReadableStream({
      cancel() { cancelled = true },
    }), { headers }), undefined, {
      gap: 65, call: globalFirst ? 1000 : 40, global: globalFirst ? 40 : 1000,
    })
    await assert.rejects(timed.accept(line), /STOP/)
    assert.ok(cancelled && timed.trial.stopped && timed.trial.starts.length === 1)
  }
  console.error('NIM: SSE, UTF-8, uso ambiguo, límites, 302/422/500 y vencimientos nativos OK.')
}

const [, , phase, mode] = process.argv
try {
  await denySockets()
  if (phase === 'agent') await agent(mode)
  else if (nim && phase === 'transport') {
    const { run } = await import('./transport.js')
    try {
      await run(async signal => {
        signal.addEventListener('abort', () => process.stdin.destroy(), { once: true })
        return receive(maxRequest)
      }, line => write(line, maxReply))
    } catch {
      process.exitCode = 1
    }
  }
  else if (nim && phase === 'single-fixture') {
    const { runFixture } = await import('./single.js')
    const { fakeChannel } = await import('./single_fixture.js')
    await runFixture(JSON.parse(process.argv[5]), BigInt(process.argv[6]), async signal => {
      signal.addEventListener('abort', () => process.stdin.destroy(), { once: true })
      return receive(maxRequest)
    }, line => write(line, maxReply), fakeChannel(async () => synthetic(43, 'Medición local 🧪')))
  } else if (phase === 'success' || phase === '429' || (nim && ['202', 'duplicate', 'invalid', 'cancel', 'eof'].includes(phase))) await broker(phase)
  else if (phase === 'negative') await negatives()
  else throw new Error('STOP')
} finally {
  process.stdin.destroy()
}
