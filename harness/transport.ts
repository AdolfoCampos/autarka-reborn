// Solo broker. El supervisor entrega el TCP conectado y un pipe independiente de un uso.
import { closeSync, fstatSync, readFileSync, readdirSync, readlinkSync, readSync } from 'node:fs'
import { request as http } from 'node:http'
import { isIPv4, Socket } from 'node:net'
import { connect, type TLSSocket } from 'node:tls'
import { once } from 'node:events'
import { checkPeer, connected, request, runSingle, type Ticket } from './single.js'

function valid(ok: unknown): asserts ok {
  if (!ok) throw new Error('STOP')
}

function inventory(tcp: number, custody: number) {
  const status = readFileSync('/proc/self/status', 'utf8')
  valid(process.getuid!() !== 0 && /^NoNewPrivs:\s+1$/m.test(status) && /^Seccomp:\s+2$/m.test(status))
  valid(!Object.keys(process.env).some(k => /proxy|^ssl_|^node_(?!env$)/i.test(k)))
  const pipes = [0, 1, 2, custody].map(fd => {
    const info = fstatSync(fd)
    valid(info.isFIFO())
    return info.ino
  })
  valid(custody > 2 && new Set(pipes).size === 4 && fstatSync(tcp).isSocket())
  // libuv abre pares de pipes internos, eventfd, epoll y /dev/null.
  const internal = new Map<string, number>()
  for (const name of readdirSync('/proc/self/fd')) {
    const fd = Number(name)
    if ([0, 1, 2, tcp, custody].includes(fd)) continue
    let path
    try { path = readlinkSync('/proc/self/fd/' + name) }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue // listdir
      throw e
    }
    if (path.startsWith('pipe:')) {
      valid(!pipes.includes(fstatSync(fd).ino))
      internal.set(path, (internal.get(path) ?? 0) + 1)
    } else valid(['/dev/null', 'anon_inode:[eventpoll]', 'anon_inode:[eventfd]'].includes(path))
  }
  valid([...internal.values()].every(n => n === 2))
}

function secret(fd: number) {
  const data = Buffer.alloc(257)
  try {
    const n = readSync(fd, data)
    valid(n >= 16 && n <= 256 && readSync(fd, data, n, 1, null) === 0)
    const value = data.toString('latin1', 0, n)
    valid(/^[A-Za-z0-9._~-]+$/.test(value))
    return value
  } finally {
    data.fill(0)
    closeSync(fd)
  }
}

// node:http usa su parser estricto sobre el TLSSocket existente. Sin Agent ni pool.
function post(socket: TLSSocket, token: string, signal: AbortSignal): Promise<Response> {
  return new Promise((resolve, reject) => {
    const stop = () => { socket.destroy(); reject(new Error('STOP')) }
    const req = http({
      createConnection: () => socket, host: request.hostname, port: 443, path: request.path,
      method: 'POST', signal, maxHeaderSize: 8192, insecureHTTPParser: false,
      headers: { Host: request.hostname, Authorization: 'Bearer ' + token, Connection: 'close',
        Accept: 'application/json', 'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(request.body) },
    })
    req.maxHeadersCount = 0 // sin truncamiento silencioso dentro del límite de bytes
    req.once('error', stop).once('upgrade', stop).once('information', stop)
    // Node 24 destruye el socket dentro del parser ante una respuesta doble,
    // aunque la primera figure como complete. Comprobarlo en el mismo evento,
    // antes del cierre ordinario de Connection: close.
    req.once('socket', stream => {
      let complete = false
      stream.on('data', () => {
        if (stream.destroyed || complete) stop()
      })
      req.once('response', res => res.once('end', () => { complete = true }))
    })
    req.once('response', async res => {
      try {
        const status = res.statusCode!
        valid(res.httpVersion === '1.1' && status >= 200 && status <= 599)
        if (status !== 200) {
          resolve(new Response(null, { status }))
          socket.destroy()
          return
        }
        const h = res.headersDistinct
        const length = h['content-length']
        const chunked = h['transfer-encoding']
        valid(Object.values(h).every(values => values?.length === 1) &&
          h['content-type']?.[0] === 'application/json' &&
          !h['content-encoding'] && !h.trailer && !h.upgrade &&
          (length ? !chunked && length.length === 1 && /^[1-9]\d*$/.test(length[0]) && +length[0] <= 32768
            : chunked?.length === 1 && chunked[0] === 'chunked'))
        let size = 0
        const chunks: Buffer[] = []
        for await (const part of res) {
          size += part.length
          valid(size <= 32768)
          chunks.push(part)
        }
        valid(res.complete && !res.rawTrailers.length && (!length || size === +length[0]))
        signal.throwIfAborted()
        resolve(new Response(Buffer.concat(chunks), { headers: { 'content-type': 'application/json' } }))
      } catch { stop() }
    })
    req.end(request.body)
  })
}

export async function run(receive: (signal: AbortSignal) => Promise<string>, deliver: (line: string) => void) {
  const [, , , mode, , reference, origin, fd, pipe, address, port, cert] = process.argv
  const local = mode === 'loop'
  // Solo el supervisor resuelve y valida la IPv4 pública. Sin CA ni argumentos extra en real.
  valid(local ? address === '127.0.0.1' && cert :
    mode === 'real' && process.argv.length === 11 && port === '443' && isIPv4(address) && !address.startsWith('127.'))
  const ticket: Ticket = local ? JSON.parse(reference) : connected(mode, reference)
  inventory(+fd, +pipe)
  let token = secret(+pipe) // EOF confirma que el supervisor ya cerró su copia TCP
  const raw = new Socket({ fd: +fd, readable: true, writable: true })
  try {
    valid(raw.remoteAddress === address && raw.remotePort === +port)
    await runSingle(ticket, BigInt(origin), receive, deliver, {
      credential: () => { const value = token; token = ''; return value },
      async exchange(key, signal) {
        const socket = connect({ socket: raw, servername: request.hostname, rejectUnauthorized: true,
          ALPNProtocols: ['http/1.1'], ...(local ? { ca: readFileSync(cert) } : {}) })
        const close = () => { socket.destroy() }
        signal.addEventListener('abort', close, { once: true })
        try {
          await once(socket, 'secureConnect', { signal })
          checkPeer(socket.authorized, socket.getPeerCertificate())
          signal.throwIfAborted()
          return await post(socket, key, signal)
        } finally {
          signal.removeEventListener('abort', close)
          close()
        }
      },
    })
  } finally {
    token = ''
    raw.destroy()
  }
}
