// Exclusivamente offline. Ningún proceso dispone de un transporte conectado.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { Readable } from 'node:stream'
import { checkServerIdentity, type PeerCertificate } from 'node:tls'
import { connect } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { fixture, modelId, OfflineTrial, target } from './admission.js'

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
  url: target, method: 'POST', redirect: 'error', checkServerIdentity, servername: 'api.groq.com', rejectUnauthorized: true,
})
type Sender = (destination: typeof route, json: string, signal: AbortSignal) => Response | Promise<Response>

function intermediary(send: Sender, permit?: { db: DatabaseSync, id: string }) {
  let outgoing = ''
  const trial = new OfflineTrial(signal => send(route, outgoing, signal), messages => {
    const size = bytes(messages)
    requireValid(size <= 512 && messages[0].content === first[0].content)
    // OfflineTrial ya exigió el modelo y max_tokens=512 del SDK, sin extras.
    outgoing = JSON.stringify({
      model: modelId, messages, stream: true, max_completion_tokens: 512,
      reasoning_effort: 'low', include_reasoning: false,
    })
    return size + 512
  }, 3072, { calibration: true, permit })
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

function synthetic(input: number, text = 'respuesta', output = 512, reasoning = 500) {
  const usage = { prompt_tokens: input, completion_tokens: output, total_tokens: input + output,
    completion_tokens_details: { reasoning_tokens: reasoning } }
  const choice = { index: 0, delta: { content: text }, finish_reason: 'stop' }
  const frame = { model: modelId, choices: [choice], x_groq: { usage } }
  return new Response('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n', { headers })
}

async function broker(mode: string) {
  const db = new DatabaseSync(join(process.env.HOME!, mode + '.sqlite'))
  db.exec(`CREATE TABLE trials(id TEXT PRIMARY KEY, state TEXT, reserved INTEGER);
           INSERT INTO trials VALUES ('fixture','ready',0)`)
  let calls = 0
  const { trial, accept } = intermediary((destination, json, signal) => {
    signal.throwIfAborted()
    calls++
    requireValid(destination.url === 'https://api.groq.com/openai/v1/chat/completions' &&
      destination.method === 'POST' && destination.redirect === 'error' &&
      destination.servername === 'api.groq.com' && destination.rejectUnauthorized)
    const messages = calls === 1 ? first : history('respuesta')
    // Comparar sin imprimir el cuerpo en caso de error.
    requireValid(json === JSON.stringify({ model: 'openai/gpt-oss-120b', messages,
      stream: true, max_completion_tokens: 512, reasoning_effort: 'low', include_reasoning: false }))
    requireValid(db.prepare('SELECT reserved FROM trials').get()?.reserved === calls * 1536)
    if (mode === '429') return new Response(null, { status: 429, headers: { 'Retry-After': '1' } })
    return synthetic(bytes(messages) + 512)
  }, { db, id: 'fixture' })
  process.stdin.on('end', trial.cancel)
  process.stdin.on('error', trial.cancel)
  process.once('SIGINT', trial.cancel)
  try {
    for (const turn of turns) {
      if (turn === turns[1]) trial.advance(65000) // reloj virtual de #17
      const line = await receive(maxRequest)
      if (mode === '429') {
        await assert.rejects(accept(line), /STOP/)
        assert.ok(trial.stopped && calls === 1)
        write('STOP', maxReply)
        return
      }
      write(JSON.stringify(await accept(line)), maxReply)
    }
    assert.equal(calls, 2)
  } finally {
    console.error('Calibración sintética', JSON.stringify({
      stopped: trial.stopped, reserved: trial.reserved, attempts: trial.metrics,
    }))
    trial.cancel()
    db.close()
  }
}

async function agent(mode: string) {
  await assert.rejects(new Promise<void>((resolve, reject) => {
    const socket = connect(1, '127.0.0.1')
    socket.once('error', reject)
    socket.once('connect', () => { socket.destroy(); resolve() })
  }), { code: 'EPERM' })
  let attempts = 0
  globalThis.fetch = async (url, init) => {
    attempts++
    requireValid(attempts <= 2 && url === target && init?.method === 'POST' && typeof init.body === 'string' &&
      (init.redirect ?? 'error') === 'error')
    const cancel = () => { process.stdout.end(); process.stdin.destroy() }
    init.signal?.throwIfAborted()
    init.signal?.addEventListener('abort', cancel, { once: true })
    let line
    try {
      write(init.body, maxRequest)
      line = await receive(maxReply)
    } finally {
      init.signal?.removeEventListener('abort', cancel)
    }
    requireValid(line !== 'STOP')
    return new Response(JSON.parse(line), { headers })
  }
  const { createLocal } = await import('./native.js')
  const { local, mastra } = await createLocal()
  try {
    await local.init()
    const session = await local.createSession({ id: 'local', resourceId: 'prueba', resumeLatestThread: false })
    let failed = false
    let text = ''
    const off = session.subscribe(e => {
      if (e.type === 'error') failed = true
      if (e.type === 'message_update' && e.event.type === 'text-delta') text += e.event.delta
    })
    for (const content of turns) {
      text = ''
      try {
        await session.sendMessage({ content, untilIdle: true })
      } catch {
        failed = true
      }
      if (failed) break
      requireValid(text === 'respuesta')
    }
    off()
    requireValid(failed === (mode === '429') && attempts === (failed ? 1 : 2))
    assert.ok(await local.deleteSession({ sessionId: 'local' }))
    console.error('Agente sin sockets EPERM. Intentos:', attempts, mode)
  } finally {
    await local.destroy()
    await mastra.shutdown()
  }
}

async function negatives() {
  // Solo identidad de hostname con SAN sintético. No hay handshake TLS.
  const cert = { subjectaltname: 'DNS:api.groq.com' } as PeerCertificate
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
    { model: 'otro' }, { tools: [] }, { max_tokens: 511 }, { max_completion_tokens: 512 },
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
      reasoning: known ? 500 : null, difference: known ? input - 588 : null,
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

const [, , phase, mode] = process.argv
try {
  if (phase === 'agent') await agent(mode)
  else if (phase === 'success' || phase === '429') await broker(phase)
  else if (phase === 'negative') await negatives()
  else throw new Error('STOP')
} finally {
  process.stdin.destroy()
}
