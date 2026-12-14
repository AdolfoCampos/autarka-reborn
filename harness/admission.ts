// Exclusivo del proceso de prueba. Nunca delegar en fetch ni aceptar una clave real.
export const target = 'https://api.groq.com/openai/v1/chat/completions'
export const modelId = 'openai/gpt-oss-120b'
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

// Subconjunto SSE deliberadamente estricto. Validar antes de entregar al SDK.
async function readStream(response: Response, signal: AbortSignal) {
  check(!response.redirected && response.status === 200 && response.body &&
    response.headers.get('content-type') === 'text/event-stream', 'respuesta')
  const reader = response.body.getReader()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', cancel)
  let raw = ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  try {
    for (;;) {
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done) break
      raw += decoder.decode(value, { stream: true })
      check(raw.length <= 32768, 'tamaño')
    }
    raw += decoder.decode()
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
  }

  const frames = raw.trim().split(/\r?\n\r?\n/)
  check(frames.pop() === 'data: [DONE]', 'desconexión')
  let text = ''
  let usage
  for (const frame of frames) {
    check(!usage && frame.startsWith('data: '), 'evento')
    const data = JSON.parse(frame.slice(6))
    check(data.model === modelId && !data.error && Array.isArray(data.choices) &&
      data.choices.length === 1, 'modelo de respuesta')
    const choice = data.choices[0]
    check(choice.index === 0 && typeof choice.delta.content === 'string' &&
      exactKeys(choice.delta, ['content']), 'delta')
    text += choice.delta.content
    if (choice.finish_reason == null) {
      check(!data.x_groq, 'uso anticipado')
      continue
    }
    check(choice.finish_reason === 'stop', 'truncamiento')
    usage = data.x_groq?.usage
    check(usage, 'sin uso')
  }
  check(text && usage, 'incompleto')
  const { prompt_tokens: input, completion_tokens: output, total_tokens: total } = usage
  const reasoning = usage.completion_tokens_details?.reasoning_tokens ?? 0
  check([input, output, total, reasoning].every(Number.isSafeInteger) &&
    input > 0 && input <= 1024 && output > 0 && output <= 512 &&
    reasoning >= 0 && reasoning <= output && total === input + output, 'uso')
  return { raw, text, input, output, total }
}

// Un objeto por escenario sintético. Reloj virtual en ms desde la autorización.
// La espera entre turnos se contabiliza incluso cuando no hay solicitud activa.
export class OfflineTrial {
  #now = 0
  #deadline = 180000
  #abort = new AbortController()
  #busy = false
  #permit = ''
  #history: Message[] = []
  #reserved = 0
  #starts: number[] = []
  #metrics: { input: number, output: number, total: number }[] = []
  get starts() { return [...this.#starts] }
  get reserved() { return this.#reserved }
  get metrics() { return structuredClone(this.#metrics) }
  get stopped() { return this.#abort.signal.aborted }

  constructor(private transport: Transport,
              private simulatedCount: (messages: Message[]) => number,
              private ceiling = 3072) {}

  cancel = () => this.#abort.abort(new Error('STOP'))

  advance(ms: number) {
    check(Number.isSafeInteger(ms) && ms >= 0, 'reloj')
    this.#now += ms
    if (this.#now >= this.#deadline) this.cancel()
  }

  authorizeTurn(content: string) {
    if (!content || this.#permit || this.#busy || this.#starts.length >= 2) this.cancel()
    this.#abort.signal.throwIfAborted()
    this.#permit = content
  }

  fetch: typeof fetch = async (url, init) => {
    const signal = this.#abort.signal
    try {
      signal.throwIfAborted()
      check(this.#permit && !this.#busy && this.#starts.length < 2, 'intento')
      const content = this.#permit
      this.#permit = ''
      this.#busy = true
      check(this.#now - (this.#starts.at(-1) ?? -65000) >= 65000, 'ritmo')
      check(url === target && init?.method === 'POST' &&
        (init.redirect ?? 'error') === 'error' && typeof init.body === 'string', 'destino')
      const headers = new Headers(init.headers)
      check(headers.get('authorization') === 'Bearer ' + fixture &&
        headers.get('content-type') === 'application/json', 'cabeceras')
      const body = JSON.parse(init.body)
      check(exactKeys(body, ['model', 'messages', 'stream', 'max_tokens']) &&
        body.model === modelId && body.stream === true && body.max_tokens === 512, 'cuerpo')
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
      this.#reserved += 1536
      this.#starts.push(this.#now)
      this.#deadline = Math.min(180000, this.#now + 30000)
      try {
        const response = await send(this.transport, signal)
        signal.throwIfAborted()
        const { raw, text, input, output, total } = await readStream(response, signal)
        signal.throwIfAborted()
        this.#metrics.push({ input, output, total })
        this.#history = [...messages, { role: 'assistant', content: text }]
        this.#deadline = 180000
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
