import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { chmodSync, copyFileSync, linkSync, lstatSync, mkdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Socket } from 'node:net'
import { connect, type PeerCertificate } from 'node:tls'
import { request, checkRoute, connected, runFixture, type Ticket, type Channel } from './single.js'
import { fakeChannel } from './single_fixture.js'
import { nimModel, profile } from './admission.js'

const messages = [{ role: 'system', content: 'Ensayo local' }, { role: 'user', content: 'uno' }]
const line = JSON.stringify({ model: nimModel, max_tokens: 512, messages, stream: true })
const receive = async () => line
const pathOf = (t: Ticket) => join(t.directory, 'nim-single.sqlite')
const now = () => process.hrtime.bigint()
const headers = { 'content-type': 'text/event-stream' }
function stream(input = 42, output = 512, reasoning = 128, text = 'válido 🧪') {
  const event = (choices: unknown[], usage?: object) =>
    'data: ' + JSON.stringify({ model: nimModel, choices, usage }) + '\n\n'
  return event([{ index: 0, delta: { content: text }, finish_reason: null }]) +
    event([{ index: 0, delta: {}, finish_reason: 'stop' }]) +
    event([], { prompt_tokens: input, completion_tokens: output, total_tokens: input + output,
      completion_tokens_details: { reasoning_tokens: reasoning } }) + 'data: [DONE]\n\n'
}
const sse = (raw = stream()) => new Response(raw, { headers })

// Solo el emisor de fixtures crea la BD. Nunca se invoca desde el broker.
function seed(): Ticket {
  const id = randomBytes(16).toString('hex')
  const directory = join(process.env.HOME!, id)
  mkdirSync(directory, { mode: 0o700 })
  const path = join(directory, 'nim-single.sqlite')
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE trials(id TEXT PRIMARY KEY,state TEXT,reserved INTEGER,started_ms INTEGER,report TEXT)')
  db.prepare("INSERT INTO trials VALUES (?,'ready',0,NULL,NULL)").run(id)
  db.close()
  chmodSync(path, 0o600)
  const file = lstatSync(path, { bigint: true })
  return { id, directory, device: String(file.dev), inode: String(file.ino),
    sha256: createHash('sha256').update(readFileSync(path)).digest('hex') }
}

function inspect(ticket: Ticket) {
  const db = new DatabaseSync(pathOf(ticket), { readOnly: true })
  const record = db.prepare('SELECT * FROM trials').get()!
  db.close()
  return record
}

function verifyWire(wire: Buffer) {
  const [head, json, extra] = wire.toString().split('\r\n\r\n')
  assert.ok(extra === undefined && head.startsWith('POST /v1/chat/completions HTTP/1.1\r\nHost: integrate.api.nvidia.com\r\n'))
  assert.ok(/^Authorization: Bearer [0-9a-f]{64}$/m.test(head) && head.endsWith('Content-Length: ' + Buffer.byteLength(json)))
  assert.deepEqual(JSON.parse(json), { model: nimModel, messages, stream: true, max_tokens: 512,
    reasoning_budget: 128, chat_template_kwargs: { enable_thinking: false } })
  return head.split('Bearer ')[1].split('\r')[0]
}

const never = () => { throw new Error('entrega inesperada') }

async function tests() {
  assert.throws(connected, /STOP/)
  assert.deepEqual(profile, { gap: 65000, call: 30000, global: 180000 })
  for (const patch of [{ method: 'GET' }, { hostname: 'otro' }, { path: '/' }, { path: request.path + '?x' },
    { address: '127.0.0.1' }, { port: 80 }, { servername: 'otro' }, { ca: 'otro' }, { proxy: true },
    { rejectUnauthorized: false }, { redirect: 'follow' }, { body: '{}' }]) {
    assert.throws(() => checkRoute({ ...request, ...patch }, request.address, 443))
  }
  for (const input of [42, 588, 1024]) {
    const ticket = seed()
    let calls = 0, deliveries = 0, secret = ''
    let retained: Buffer | undefined
    const channel = fakeChannel(async wire => {
      calls++
      retained = wire
      secret = verifyWire(wire)
      const row = inspect(ticket)
      assert.ok(row.state === 'spent' && row.reserved === 1536 && row.started_ms)
      return sse(stream(input))
    })
    await runFixture(ticket, now(), receive, data => {
      deliveries++
      assert.equal(inspect(ticket).state, 'closed')
      assert.ok(data.includes('válido 🧪') && !data.includes(secret) && !data.includes('reasoning'))
    }, channel)
    assert.ok(retained && retained.every(byte => byte === 0))
    const row = inspect(ticket)
    assert.ok(!readFileSync(pathOf(ticket)).includes(secret))
    const report = JSON.parse(String(row.report))
    assert.ok(row.state === 'closed' && report.result === 'OK' && report.metric.difference === input - 588)
    await assert.rejects(runFixture(ticket, now(), receive, never, channel))
    assert.ok(calls === 1 && deliveries === 1)
    console.log('Medición sintética', row.report)
  }
  async function reject(exchange: Channel['exchange'], callsExpected = 1, raw = line, overrides = {},
                        origin = now(), read = async (_: AbortSignal) => raw) {
    let calls = 0, deliveries = 0
    const ticket = seed()
    const channel = fakeChannel(async (...args) => { calls++; return exchange(...args) })
    await assert.rejects(runFixture(ticket, origin, read, () => { deliveries++ }, { ...channel, ...overrides }))
    assert.ok(calls === callsExpected && deliveries === 0)
    const row = inspect(ticket)
    assert.ok(row.state === 'closed' && row.reserved === callsExpected * 1536)
    const report = JSON.parse(String(row.report))
    assert.equal(report.result, 'STOP')
    return report.metric
  }
  for (const raw of [line.replace('uno', 'otro'), line.replace('Ensayo local', 'otro'), line.replace(nimModel, 'otro'),
    line.replace('512', '513'), line.replace('{', '{"stream":false,'), line.replace('{', '{"tools":[],'), '{}',
    line.replace('{', '{"url":"otro",'), line.replace('{', '{"headers":{},'), 'x'.repeat(769), 'null']) {
    await reject(never, 0, raw)
  }
  for (const patch of [{ address: '192.0.2.2' }, { port: 444 }, { authorized: false },
    { certificate: { subjectaltname: 'DNS:otro.invalid' } as PeerCertificate }]) await reject(never, 0, line, patch)
  process.env.HTTPS_PROXY = 'deshabilitado'
  try { await reject(never, 0) } finally { delete process.env.HTTPS_PROXY }
  for (const status of [202, 302, 307, 422, 429, 500]) {
    const m = await reject(async () => new Response(null, { status, headers: { location: 'https://otro.invalid' } }))
    assert.ok(m.http === status && m.input === null && m.total === null)
  }
  const valid = stream()
  const usage = valid.trim().split('\n\n')[2]
  for (const bad of [stream(1025), stream(1, 513), stream(10, 512, 129), stream(1, 2, 3),
    stream(1, 2, 0, '  '), stream(1, 2, 0, '<think>datos</think>'),
    valid.replace(usage, ''), valid.replace(usage, usage + '\n\n' + usage),
    valid.replace('"usage":', '"usage":null,"usage":'), valid.replace('"reasoning_tokens":128', ''),
    valid.replace('"total_tokens":554', '"total_tokens":555'), valid.replace('content', 'reasoning_content'),
    valid.replace('stop', 'length'), valid.replace('[DONE]', ''), 'x'.repeat(32769)]) {
    await reject(async () => sse(bad))
  }
  await reject(async wire => sse(stream(1, 2, 0, verifyWire(wire))))
  await reject(async () => new Response(Uint8Array.of(255), { headers }))
  console.log('STOP: IPC, esquema, credencial reflejada, ruta, certificado, proxy, HTTP, SSE, límites y uso.')
  const passed = () => now() - 179800000000n
  let cancelled = false
  await reject(async () => new Response(new ReadableStream({ cancel() { cancelled = true } }), { headers }),
    1, line, {}, passed())
  assert.ok(cancelled)
  cancelled = false
  await reject(async (_, signal) => new Promise(() => {
    signal.addEventListener('abort', () => { cancelled = true })
  }), 1, line, {}, passed())
  assert.ok(cancelled)
  await reject(never, 0, line, {}, passed(), signal => new Promise((_, fail) => signal.addEventListener('abort', () => fail())))
  let pending: Buffer | undefined
  const before = performance.now()
  await reject(async wire => new Promise(() => { pending = wire }))
  const duration = performance.now() - before
  assert.ok(duration >= 29990 && duration < 35000 && pending && pending.every(b => b === 0))
  console.log('Plazo por llamada real (ms)', Math.round(duration), 'buffer borrado al cancelar.')
  console.log('Plazo global monotónico: espera, transporte y lectura cancelados, sin reenvíos.')
  for (const change of ['dir', 'file', 'missing', 'symlink', 'hardlink', 'sidecar', 'swap', 'edit', 'id']) {
    const t = seed(), path = pathOf(t)
    if (change === 'dir') chmodSync(t.directory, 0o755)
    if (change === 'file') chmodSync(path, 0o644)
    if (change === 'missing') unlinkSync(path)
    if (change === 'hardlink') linkSync(path, path + '.other')
    if (change === 'sidecar') symlinkSync(path, path + '-journal')
    if (change === 'id') t.id = '0'.repeat(32)
    if (change === 'swap' || change === 'symlink') {
      renameSync(path, path + '.old')
      if (change === 'swap') copyFileSync(path + '.old', path)
      else symlinkSync(path + '.old', path)
    }
    if (change === 'edit') t.sha256 = '0'.repeat(64)
    let calls = 0
    await assert.rejects(runFixture(t, now(), receive, never, fakeChannel(async () => { calls++; return sse() })))
    assert.ok(calls === 0 && (change !== 'missing' || !existsSync(path)))
  }
  console.log('SQLite: propietario/modos, ausencia, enlaces, sustitución e identidad comprobados.')
}

const [phase, arg] = process.argv.slice(2)
if (phase === 'test') await tests()
else if (phase === 'loopback') {
  const socket = new Socket({ fd: Number(arg), readable: true, writable: true })
  assert.equal(socket.remoteAddress, '127.0.0.1')
  assert.throws(() => checkRoute(request, socket.remoteAddress!, socket.remotePort!))
  const tls = connect({ socket, servername: request.servername, rejectUnauthorized: true })
  const error = await new Promise<NodeJS.ErrnoException>((resolve, reject) => {
    tls.once('secureConnect', () => reject(new Error('certificado aceptado')))
    tls.once('error', resolve)
  })
  assert.equal(error.code, 'DEPTH_ZERO_SELF_SIGNED_CERT')
  console.log('TLS local: certificado autofirmado rechazado antes de HTTP.')
} else if (phase === 'worker') {
  const ticket: Ticket = JSON.parse(arg)
  const action = process.argv[4]
  let calls = 0
  try {
    await runFixture(ticket, now(), receive, () => {}, fakeChannel(async () => {
      calls++
      if (action === 'crash') process.exit(23)
      if (action === 'failure') throw new Error('MARCADOR')
      return sse()
    }))
    assert.equal(calls, 1)
  } catch {
    process.exitCode = calls ? 21 : 22
  }
} else throw new Error('STOP')
