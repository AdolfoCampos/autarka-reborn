// Núcleo single compartido. La ruta real exige revisión independiente.
import { createHash, randomBytes } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { checkServerIdentity, type PeerCertificate } from 'node:tls'
import { fixture, nimModel, nimTarget, OfflineTrial, profile, reasoningBudget } from './admission.js'

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('STOP')
}

// B2: solo el par fijado externamente en #20, comentario 7744197105.
export function checkApproval(id: unknown, digest: string) {
  requireValid(id === '113db2b513e441658a562a0a698ab056' &&
    digest === 'd41423f52599f6b80cea904d1133c5b9ebfb809796755727b225965ef3e72608')
}

export function connected(mode?: string, reference?: string): Ticket {
  requireValid(mode === 'real' && typeof reference === 'string')
  const digest = createHash('sha256').update(reference, 'utf8').digest('hex')
  let ticket: Ticket
  try { ticket = JSON.parse(reference) } catch { throw new Error('STOP') }
  checkApproval(ticket?.id, digest)
  return ticket
}

// Referencia externa. Nunca adoptar la identidad de la BD encontrada al iniciar.
export type Ticket = { id: string, directory: string, device: string, inode: string, sha256: string }

function state(ticket: Ticket) {
  const { id, directory } = ticket
  const path = join(directory, 'nim-single.sqlite')
  function verify() {
    const uid = BigInt(process.getuid!())
    requireValid(uid !== 0n && /^[a-f0-9]{32}$/.test(id) && dirname(path) === directory &&
      realpathSync(path) === path)
    const dir = lstatSync(directory, { bigint: true })
    const file = lstatSync(path, { bigint: true })
    requireValid(dir.isDirectory() && dir.uid === uid && (dir.mode & 0o7777n) === 0o700n &&
      readdirSync(directory).length === 1 && file.isFile() && file.uid === uid && file.nlink === 1n && (file.mode & 0o7777n) === 0o600n &&
      String(file.dev) === ticket.device && String(file.ino) === ticket.inode &&
      file.size <= 1048576n && createHash('sha256').update(readFileSync(path)).digest('hex') === ticket.sha256)
  }
  verify()
  const url = pathToFileURL(path)
  url.search = '?mode=rw'
  const db = new DatabaseSync(url.href, { timeout: 1000 })
  try {
    verify()
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL')
    requireValid(db.location() === path &&
      db.prepare("SELECT count(*) AS n FROM trials WHERE id=? AND state='ready' AND reserved=0").get(id)?.n === 1)
    return { db, id, verify }
  } catch {
    db.close()
    throw new Error('STOP')
  }
}

const host = 'integrate.api.nvidia.com'
const messages = [{ role: 'system', content: 'Ensayo local' }, { role: 'user', content: 'uno' }]
const body = JSON.stringify({ model: nimModel, messages, stream: false, max_tokens: 512,
  reasoning_budget: reasoningBudget, chat_template_kwargs: { enable_thinking: false } })

// TEST-NET-1, exclusivamente para el transporte inyectado. No es una IP del proveedor.
export const request = Object.freeze({
  method: 'POST', hostname: host, servername: host, address: '192.0.2.1', port: 443,
  path: '/v1/chat/completions', rejectUnauthorized: true, redirect: 'error', body,
})

export function checkRoute(candidate: unknown, address: string, port: number) {
  requireValid(JSON.stringify(candidate) === JSON.stringify(request) &&
    address === request.address && port === request.port &&
    !Object.keys(process.env).some(k => /^(?:.*_proxy|node_extra_ca_certs|node_tls_reject_unauthorized|ssl_cert_file|ssl_cert_dir|node_options|node_use_env_proxy)$/i.test(k)))
}

export function checkPeer(authorized: boolean, certificate: PeerCertificate) {
  requireValid(authorized && !checkServerIdentity(host, certificate))
}

export type Channel = {
  address: string, port: number, authorized: boolean, certificate: PeerCertificate,
  exchange: (wire: Buffer, signal: AbortSignal) => Promise<Response>,
}

function serialize(token: string) {
  return Buffer.from([
    'POST ' + request.path + ' HTTP/1.1', 'Host: ' + host, 'Authorization: Bearer ' + token,
    'Content-Type: application/json', 'Accept: application/json', 'Connection: close',
    'Content-Length: ' + Buffer.byteLength(body), '', body,
  ].join('\r\n'))
}

type Transport = {
  credential: () => string,
  exchange: (token: string, signal: AbortSignal) => Promise<Response>,
}

export function runFixture(ticket: Ticket, started: bigint, receive: (signal: AbortSignal) => Promise<string>,
                           deliver: (line: string) => void, channel: Channel, format: 'fixture-sse' | 'json' = 'fixture-sse') {
  function verify() {
    checkRoute(request, channel.address, channel.port)
    checkPeer(channel.authorized, channel.certificate)
  }
  return run(ticket, started, receive, deliver, {
    credential: () => randomBytes(32).toString('hex'),
    async exchange(token, signal) {
      verify()
      const wire = serialize(token)
      const clear = () => { wire.fill(0) }
      signal.addEventListener('abort', clear, { once: true })
      try {
        return await channel.exchange(wire, signal)
      } finally {
        signal.removeEventListener('abort', clear)
        clear()
      }
    },
  }, verify, format === 'fixture-sse')
}

export async function runSingle(ticket: Ticket, started: bigint, receive: (signal: AbortSignal) => Promise<string>,
                                deliver: (line: string) => void, transport: Transport) {
  // El transporte con socket solo admite JSON. El SSE histórico se inyecta en runFixture.
  return run(ticket, started, receive, deliver, transport, () => {}, false)
}

async function run(ticket: Ticket, started: bigint, receive: (signal: AbortSignal) => Promise<string>,
                   deliver: (line: string) => void, transport: Transport, verify: () => void, fixtureSse: boolean) {
  let permit: ReturnType<typeof state>
  try {
    permit = state(ticket)
  } catch {
    throw new Error('STOP')
  }
  let trial: OfflineTrial | undefined
  let result = 'STOP'
  let output = ''
  let token = ''
  let callStart: number | null = null
  const abort = new AbortController()
  const remaining = () => profile.global - Number(process.hrtime.bigint() - started) / 1e6
  const timer = setTimeout(() => abort.abort(), Math.max(0, Math.ceil(remaining())))
  const cancel = () => trial?.cancel()
  abort.signal.addEventListener('abort', cancel)
  try {
    verify()
    trial = new OfflineTrial(async signal => {
      callStart = performance.now()
      requireValid(permit.db.prepare("UPDATE trials SET started_ms=? WHERE id=? AND state='spent' AND reserved=1536")
        .run(Date.now(), permit.id).changes === 1)
      signal.throwIfAborted()
      requireValid(remaining() > 0)
      token = transport.credential()
      return transport.exchange(token, signal)
    }, actual => {
      const json = JSON.stringify(actual)
      const size = Buffer.byteLength(json)
      requireValid(json === JSON.stringify(messages) && size <= 512)
      return size + 512
    }, 1536, { nim: true, native: profile, permit, single: { started, verify: permit.verify, fixtureSse } })
    const line = await receive(abort.signal)
    requireValid(remaining() > 0 && Buffer.byteLength(line) <= 768 &&
      JSON.stringify(JSON.parse(line)) === line)
    trial.authorizeTurn('uno')
    const response = await trial.fetch(nimTarget, {
      method: 'POST', redirect: 'error', body: line, signal: abort.signal,
      headers: { authorization: 'Bearer ' + fixture, 'content-type': 'application/json' },
    })
    output = JSON.stringify(await response.text())
    requireValid(!trial.stopped && remaining() > 0 && Buffer.byteLength(output) <= 32768)
    requireValid(token && !output.includes(token))
    result = 'OK'
  } catch {
    // Nunca propagar excepciones de transporte o datos de entrada.
  } finally {
    token = ''
    clearTimeout(timer)
    abort.signal.removeEventListener('abort', cancel)
    try {
      trial?.cancel()
      const metric = trial?.metrics[0]
      if (metric && result === 'STOP') {
        metric.status = 'STOP'
        metric.rejection ??= 'UNCLASSIFIED'
      }
      const elapsed = Math.round(profile.global - remaining())
      const latency = callStart === null ? null : Math.round(performance.now() - callStart)
      const report = { result, elapsed, latency, metric: metric ?? null }
      if (trial?.reserved) {
        requireValid(permit.db.prepare("UPDATE trials SET report=? WHERE id=? AND state='closed' AND reserved=1536")
          .run(JSON.stringify(report), permit.id).changes === 1)
      } else {
        permit.db.prepare("UPDATE trials SET state='closed',report=? WHERE id=? AND state='ready' AND reserved=0")
          .run(JSON.stringify(report), permit.id)
      }
    } finally {
      permit.db.close()
    }
  }
  // La entrega al SDK solo ocurre tras cerrar el permiso y guardar la medición.
  requireValid(result === 'OK' && remaining() > 0)
  deliver(output)
}
