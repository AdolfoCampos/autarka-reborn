import type { DatabaseSync } from 'node:sqlite'

export const profile = Object.freeze({ gap: 65000, call: 30000, global: 180000 })
type Options = {
  single?: { started: bigint, verify: () => void, fixtureSse?: boolean }
  nim?: boolean
  calibration?: boolean
  native?: { gap: number, call: number, global: number }
  permit?: { db: DatabaseSync, id: string }
}

// Exclusivo del proceso de prueba. Nunca delegar en fetch ni aceptar una clave real.
export const target = 'https://api.groq.com/openai/v1/chat/completions'
export const modelId = 'openai/gpt-oss-120b'
export const nimModel = 'nvidia/nemotron-3.5-lightning-30b-a3b'
export const nimTarget = 'https://integrate.api.nvidia.com/v1/chat/completions'
export const reasoningBudget = 128
export const fixture = 'invalid-offline-fixture'

type Transport = (signal: AbortSignal) => Response | Promise<Response>
type Message = { role: string, content: string }

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason)
}

function exactKeys(value: object, names: string[]) {
  return Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name))
}

async function send(transport: Transport, signal: AbortSignal) {
  let onAbort: (() => void) | undefined
  try {
    return await new Promise<Response>((resolve, reject) => {
      onAbort = () => reject(signal.reason)
      signal.addEventListener('abort', onAbort, { once: true })
      signal.throwIfAborted()
      // El ejecutor captura el throw síncrono. Mantener el rechazo por
      // cancelación disponible hasta que el transporte termine.
      Promise.resolve(transport(signal)).then(resolve, reject)
    })
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}

// Solo cifras y estados locales. Nunca copiar aquí objetos del proveedor.
type Rejection = 'RESPONSE' | 'FRAMING' | 'SIZE' | 'UTF8' | 'JSON' | 'DUPLICATE_KEY'
  | 'SCHEMA' | 'MODEL' | 'DELTA' | 'FINISH' | 'TEXT' | 'DONE'
  | 'USAGE_MISSING' | 'USAGE_AMBIGUOUS' | 'USAGE_INVALID' | 'USAGE_SCHEMA' | 'LIMIT' | 'UNCLASSIFIED'

type Metric = {
  rejection?: Rejection,
  bytes: number, estimate: number, reserved: number, http: number | null,
  status: 'STOP' | 'OK', input: number | null, output: number | null,
  total: number | null, reasoning: number | null, difference: number | null,
}

// JSON.parse ya validó la sintaxis, pero conserva solo la última clave repetida.
// Recorrer las cadenas completas evita interpretar el contenido de un delta como claves.
function checkNimKeys(json: string) {
  const objects: Set<string>[] = []
  for (const [token, key, colon] of json.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}]/g)) {
    if (token === '{') objects.push(new Set())
    else if (token === '}') objects.pop()
    else if (colon) {
      const keys = objects.at(-1)!
      const name = JSON.parse(key)
      check(!keys.has(name), 'clave NIM duplicada')
      keys.add(name)
    }
  }
}

// Formato fijo antes de leer la respuesta. Sin negociación ni fallback.
async function readStream(response: Response, signal: AbortSignal, metric: Metric, nim = false, attempt?: Options['single']) {
  const single = !!attempt
  const jsonOnly = single && !attempt.fixtureSse
  function reject(code: Rejection): never {
    if (single) metric.rejection ??= code
    throw new Error('STOP')
  }
  function expect(ok: unknown, code: Rejection): asserts ok {
    if (!ok) reject(code)
  }
  function parse<T>(code: Rejection, operation: () => T): T {
    try { return operation() } catch { return reject(code) }
  }

  expect(!response.redirected && response.status === 200 && response.body &&
    response.headers.get('content-type') === (jsonOnly ? 'application/json' : 'text/event-stream'), 'RESPONSE')
  const reader = response.body.getReader()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', cancel)
  let raw = ''
  let size = 0
  const decoder = new TextDecoder('utf-8', { fatal: true })
  try {
    for (;;) {
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done) break
      size += value.byteLength
      expect(size <= 32768, 'SIZE')
      raw += parse('UTF8', () => decoder.decode(value, { stream: true }))
    }
    raw += parse('UTF8', () => decoder.decode())
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
  }

  function validateUsage(usage: any, finish: unknown) {
    expect(usage != null, 'USAGE_MISSING')
    if (single) {
      expect(exactKeys(usage, ['prompt_tokens', 'completion_tokens', 'total_tokens', 'completion_tokens_details']) &&
        usage.completion_tokens_details && exactKeys(usage.completion_tokens_details, ['reasoning_tokens']) &&
        usage.completion_tokens_details.reasoning_tokens !== null, 'USAGE_SCHEMA')
    }
    const { prompt_tokens: input, completion_tokens: output, total_tokens: total } = usage
    const reasoning = usage.completion_tokens_details?.reasoning_tokens ?? null
    expect([input, output, total].every(Number.isSafeInteger) &&
      input > 0 && output > 0 && total === input + output &&
      (reasoning === null || (Number.isSafeInteger(reasoning) && reasoning >= 0 && reasoning <= output)), 'USAGE_INVALID')
    // Una medición coherente sigue siendo evidencia aunque exceda el presupuesto.
    Object.assign(metric, { input, output, total, reasoning, difference: input - metric.estimate })
    expect(finish === 'stop', 'FINISH')
    if (nim) expect(reasoning !== null && reasoning <= reasoningBudget, 'LIMIT')
    expect(input <= 1024 && output <= 512, 'LIMIT')
  }

  function localEvents(text: string, finish: string) {
    expect(text.trim() && !/<\/?think(?:ing)?\b/i.test(text), 'TEXT')
    // No reenviar metadatos, identificadores ni eventos originales del proveedor.
    const delta = { role: 'assistant', content: text }
    const raw = 'data: ' + JSON.stringify({ model: nimModel, choices: [{ index: 0, delta, finish_reason: finish }] }) +
      '\n\ndata: [DONE]\n\n'
    return { raw, text }
  }

  if (jsonOnly) {
    const data = parse('JSON', () => JSON.parse(raw))
    parse('DUPLICATE_KEY', () => checkNimKeys(raw))
    expect(data && typeof data === 'object' && !Array.isArray(data), 'SCHEMA')
    expect(data.model === nimModel, 'MODEL')
    expect(Object.keys(data).every(k => ['model', 'choices', 'usage'].includes(k) ||
      (k === 'id' && typeof data.id === 'string' && data.id.trim() && data.id.isWellFormed()) ||
      (k === 'object' && data.object === 'chat.completion') ||
      (k === 'created' && Number.isSafeInteger(data.created) && data.created >= 0) ||
      (k === 'prompt_token_ids' && data[k] === null)), 'SCHEMA')
    expect(Array.isArray(data.choices) && data.choices.length === 1, 'SCHEMA')
    const choice = data.choices[0]
    expect(choice && choice.index === 0 && Object.keys(choice).every(k =>
      ['index', 'message', 'finish_reason'].includes(k) ||
      ((k === 'logprobs' || k === 'token_ids') && choice[k] === null)), 'SCHEMA')
    const message = choice.message
    expect(message && exactKeys(message, ['role', 'content']) && message.role === 'assistant', 'SCHEMA')
    validateUsage(data.usage, choice.finish_reason)
    expect(typeof message.content === 'string' && message.content.isWellFormed() &&
      !/<\/?reasoning\b/i.test(message.content), 'TEXT')
    return localEvents(message.content, choice.finish_reason)
  }

  const frames = raw.trim().split(/\r?\n\r?\n/)
  const complete = frames.at(-1) === 'data: [DONE]'
  if (complete) frames.pop()
  let text = ''
  let usage
  let finish: string | undefined
  let sawRole = false
  for (const [index, frame] of frames.entries()) {
    if (nim && usage) {
      // Una segunda declaración hace ambiguo el uso del intento.
      Object.assign(metric, { input: null, output: null, total: null, reasoning: null, difference: null })
    }
    expect(!usage, 'USAGE_AMBIGUOUS')
    expect(frame.startsWith('data: '), 'FRAMING')
    const json = frame.slice(6)
    const data = parse('JSON', () => JSON.parse(json))
    if (nim) parse('DUPLICATE_KEY', () => checkNimKeys(json))
    expect(data && typeof data === 'object' && !Array.isArray(data), 'SCHEMA')
    expect(data.model === (nim ? nimModel : modelId), 'MODEL')
    expect(!data.error && Array.isArray(data.choices), 'SCHEMA')
    if (nim) {
      expect(Object.keys(data).every(k => ['id', 'object', 'created', 'model', 'choices', 'usage'].includes(k) ||
        (single && k === 'prompt_token_ids' && data[k] === null)), 'SCHEMA')
    }
    if (nim && finish !== undefined) {
      // Fixture compatible con un evento final de uso separado.
      expect(data.choices.length === 0, 'FINISH')
    } else {
      expect(data.choices.length === 1, 'SCHEMA')
      const choice = data.choices[0]
      expect(choice && typeof choice === 'object' && !Array.isArray(choice), 'SCHEMA')
      const delta = choice.delta
      expect(choice.index === 0 && delta && typeof delta === 'object' && !Array.isArray(delta) &&
        Object.keys(delta).every(k => k === 'content' || k === 'role') &&
        (delta.role === undefined || delta.role === 'assistant') &&
        (delta.content == null || typeof delta.content === 'string'), 'DELTA')
      if (nim) {
        expect(Object.keys(choice).every(k => ['index', 'delta', 'finish_reason'].includes(k) ||
          (single && (k === 'logprobs' || k === 'token_ids') && choice[k] === null)), 'SCHEMA')
        expect((delta.role === undefined || (!sawRole && !text && delta.role === 'assistant')) &&
          (delta.content == null || delta.content.isWellFormed()), 'DELTA')
        if (delta.role !== undefined) sawRole = true
      }
      text += delta.content ?? ''
      if (choice.finish_reason == null) {
        expect(nim ? data.usage == null : !data.x_groq, 'USAGE_AMBIGUOUS')
        continue
      }
      finish = choice.finish_reason
      if (nim && data.usage == null) continue
    }
    usage = nim ? data.usage : data.x_groq?.usage
    if (single && usage != null) expect(index === frames.length - 1, 'USAGE_AMBIGUOUS')
    validateUsage(usage, finish)
  }
  if (single) expect(finish === 'stop', 'FINISH')
  expect(usage, 'USAGE_MISSING')
  expect(complete, 'DONE')
  expect(text, 'TEXT')
  if (single) return localEvents(text, finish!)
  return { raw, text }
}

// Reloj virtual para las regresiones de #17 o monotónico nativo con plazos en ms.
// La espera entre turnos se contabiliza incluso cuando no hay solicitud activa.
export class OfflineTrial {
  #virtual = 0
  #origin = performance.now()
  #timer?: NodeJS.Timeout
  #deadline: number
  #limits: NonNullable<Options['native']>
  get #now() { return this.options.native ? performance.now() - this.#origin : this.#virtual }
  #abort = new AbortController()
  #busy = false
  #permit = ''
  #history: Message[] = []
  #reserved = 0
  #starts: number[] = []
  #metrics: Metric[] = []
  get starts() { return [...this.#starts] }
  get reserved() { return this.#reserved }
  get metrics() { return structuredClone(this.#metrics) }
  get stopped() { return this.#abort.signal.aborted }

  constructor(private transport: Transport,
              private simulatedCount: (messages: Message[]) => number,
              private ceiling = 3072, private options: Options = {}) {
    if (options.single) {
      const elapsed = Number(process.hrtime.bigint() - options.single.started) / 1e6
      check(options.nim && !options.calibration && options.permit && options.native === profile &&
        ceiling === 1536 && elapsed >= 0 && elapsed < profile.global, 'perfil único')
      this.#origin -= elapsed
    }
    this.#limits = options.native ?? profile
    this.#deadline = this.#limits.global
    this.#arm()
  }

  #arm = () => {
    clearTimeout(this.#timer)
    const remaining = this.#deadline - this.#now
    if (remaining <= 0) this.cancel()
    else if (this.options.native && !this.stopped)
      this.#timer = setTimeout(this.#arm, Math.ceil(remaining))
  }

  cancel = () => {
    if (this.stopped) return
    clearTimeout(this.#timer)
    this.#abort.abort(new Error('STOP'))
    const permit = this.options.permit
    if (permit && this.#reserved) {
      permit.db.prepare("UPDATE trials SET state='closed' WHERE id=? AND state='spent'").run(permit.id)
    }
  }

  #reserve() {
    const permit = this.options.permit
    if (permit) {
      this.options.single?.verify()
      // Un solo UPDATE en autocommit. Solo el objeto que ganó el primer
      // intento tiene la reserva local necesaria para el segundo.
      check(!permit.db.isTransaction, 'se requiere autocommit')
      const result = permit.db.prepare(`
        UPDATE trials SET state='spent', reserved=reserved+1536
        WHERE id=? AND state=? AND reserved=? AND reserved<3072
      `).run(permit.id, this.#reserved ? 'spent' : 'ready', this.#reserved)
      check(result.changes === 1, 'permiso consumido o ausente')
    }
    this.#reserved += 1536
  }

  advance(ms: number) {
    check(!this.options.native && Number.isSafeInteger(ms) && ms >= 0, 'reloj')
    this.#virtual += ms
    if (this.#now >= this.#deadline) this.cancel()
  }

  authorizeTurn(content: string) {
    if (!content || this.#permit || this.#busy || this.#starts.length >= (this.options.single ? 1 : 2)) this.cancel()
    this.#abort.signal.throwIfAborted()
    this.#permit = content
  }

  fetch: typeof fetch = async (url, init) => {
    const signal = this.#abort.signal
    try {
      signal.throwIfAborted()
      check(this.#permit && !this.#busy && this.#starts.length < (this.options.single ? 1 : 2), 'intento')
      const content = this.#permit
      this.#permit = ''
      this.#busy = true
      check(!this.#starts.length || this.#now - this.#starts.at(-1)! >= this.#limits.gap, 'ritmo')
      check(url === (this.options.nim ? nimTarget : target) && init?.method === 'POST' &&
        (init.redirect ?? 'error') === 'error' && typeof init.body === 'string', 'destino')
      const headers = new Headers(init.headers)
      check(headers.get('authorization') === 'Bearer ' + fixture &&
        headers.get('content-type') === 'application/json', 'cabeceras')
      const body = JSON.parse(init.body)
      check(exactKeys(body, ['model', 'messages', 'stream', 'max_tokens']) &&
        body.model === (this.options.nim ? nimModel : modelId) && body.stream === true && body.max_tokens === 512, 'cuerpo')
      const messages: Message[] = body.messages
      const expected = this.#history.length ? [...this.#history.map(m => m.role), 'user'] : ['system', 'user']
      check(Array.isArray(messages) && messages.length === expected.length &&
        messages.at(-1)?.content === content &&
        messages.every((m, i) => exactKeys(m, ['role', 'content']) &&
          m.role === expected[i] && typeof m.content === 'string' && m.content.length &&
          (!this.#history[i] || m.content === this.#history[i].content)), 'historial')
      const tokens = this.simulatedCount(messages)
      check(Number.isSafeInteger(tokens) && tokens > 0 && tokens <= 1024, 'entrada')
      // Reservar siempre el máximo, sin reintegrar remanentes.
      check(this.#reserved + 1536 <= Math.min(3072, this.ceiling), 'acumulado')
      init.signal?.throwIfAborted()
      init.signal?.addEventListener('abort', this.cancel, { once: true })
      try {
        this.#arm()
        signal.throwIfAborted()
        this.#reserve()
        const start = this.#now
        this.#deadline = Math.min(this.#limits.global, start + this.#limits.call)
        this.#arm()
        signal.throwIfAborted()
        this.#starts.push(start)
        const metric: Metric = {
          bytes: Buffer.byteLength(JSON.stringify(messages)), estimate: tokens,
          reserved: this.#reserved, http: null, status: 'STOP',
          input: null, output: null, total: null, reasoning: null, difference: null,
        }
        this.#metrics.push(metric)
        const response = await send(this.transport, signal)
        signal.throwIfAborted()
        metric.http = response.status
        const { raw, text } = await readStream(response, signal, metric, this.options.nim, this.options.single)
        this.#arm()
        signal.throwIfAborted()
        if (this.options.calibration || this.options.nim) {
          if (this.options.single) check(metric.total !== null && metric.total <= 1536, 'total único')
          else check(metric.difference === 0, 'discrepancia de calibración')
          check(this.#metrics.reduce((sum, m) => sum + (m.total ?? Infinity), 0) <= 3072, 'uso acumulado')
        }
        this.#history = [...messages, { role: 'assistant', content: text }]
        this.#deadline = this.#limits.global
        this.#arm()
        signal.throwIfAborted()
        metric.status = 'OK'
        this.#busy = false
        return new Response(raw, { headers: { 'content-type': 'text/event-stream' } })
      } finally {
        init.signal?.removeEventListener('abort', this.cancel)
      }
    } catch {
      this.cancel()
      throw signal.reason
    }
  }
}
