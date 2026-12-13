import assert from 'node:assert/strict'
import { connect } from 'node:net'
import { Agent } from '@mastra/core/agent'
import { AgentController, type Session } from '@mastra/core/agent-controller'
import { Mastra } from '@mastra/core/mastra'
import { InMemoryStore } from '@mastra/core/storage'
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock'
import { Memory } from '@mastra/memory'

// Una conexión local debe fallar por política, no por ausencia de servidor.
await assert.rejects(new Promise<void>((resolve, reject) => {
  const socket = connect(1, '127.0.0.1')
  socket.once('error', reject)
  socket.once('connect', () => { socket.destroy(); resolve() })
}), { code: 'EPERM' })

const replies = ['recibo-alfa-47', 'segundo-alfa', 'recibo-beta']
const model = new MastraLanguageModelV2Mock({
  provider: 'local',
  modelId: 'programado',
  doGenerate: async () => { throw new Error('Solo streaming local') },
  doStream: replies.map(text => ({
    stream: new ReadableStream({
      start(stream) {
        stream.enqueue({ type: 'text-start', id: '1' })
        stream.enqueue({ type: 'text-delta', id: '1', delta: text })
        stream.enqueue({ type: 'text-end', id: '1' })
        stream.enqueue({ type: 'finish', finishReason: 'stop',
          usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } })
        stream.close()
      },
    }),
  })),
})
const storage = new InMemoryStore()
const memory = new Memory({ storage, options: {
  lastMessages: 6, generateTitle: false, semanticRecall: false,
  workingMemory: { enabled: false }, observationalMemory: false,
} })
const agent = new Agent({
  id: 'prueba', name: 'Prueba', instructions: 'Ensayo local',
  model, memory, tools: {}, defaultOptions: { modelSettings: { maxRetries: 0 } },
})
const local = new AgentController({
  id: 'local', agent, memory, maxSteps: 1,
  modes: [{ id: 'prueba' }],
  includeDefaultGateways: false, modelFallbacks: false,
  disableBuiltinTools: ['ask_user', 'submit_plan', 'task_write', 'task_update',
    'task_complete', 'task_check', 'subagent'],
})
const mastra = new Mastra({ agentControllers: { local }, storage, logger: false })

async function turn(session: Session, content: string, index: number) {
  const errors: unknown[] = []
  let output = ''
  const off = session.subscribe(event => {
    if (event.type === 'message_update' && event.event.type === 'text-delta')
      output += event.event.delta
    if (event.type === 'error') errors.push(event)
  })
  try {
    await session.sendMessage({ content, untilIdle: true })
  } finally {
    off()
  }
  assert.equal(model.doStreamCalls.length, index + 1)
  assert.deepEqual(errors, [])
  assert.equal(output, replies[index])
  const { prompt, tools } = model.doStreamCalls[index]
  assert.equal(tools?.length ?? 0, 0)
  // Inspeccionar la entrada real del doble, sin inyectar historial en sendMessage.
  return prompt.filter(m => m.role !== 'system').map(m => [
    m.role, m.content.map(part => part.type === 'text' ? part.text : part.type).join(''),
  ])
}

try {
  await local.init()
  const open = async (id: string) => {
    const session = await local.createSession({
      id, resourceId: 'sintetico', resumeLatestThread: false,
    })
    assert.equal(session.identity.getId(), id)
    assert.equal(session.identity.getResourceId(), 'sintetico')
    assert.equal(await local.getSession(id), session)
    assert.equal(local.getCurrentAgent(session), agent)
    return session
  }
  const a = await open('A')
  const threadA = a.thread.getId()
  assert.ok(threadA)
  const first = ['user', 'marca-alfa-83']
  assert.deepEqual(await turn(a, first[1], 0), [first])
  assert.equal(a.thread.getId(), threadA)
  assert.deepEqual(await turn(a, 'continuar', 1), [
    first, ['assistant', replies[0]], ['user', 'continuar'],
  ])
  assert.equal(a.thread.getId(), threadA)

  const b = await open('B')
  const threadB = b.thread.getId()
  assert.ok(threadB)
  assert.notEqual(threadB, threadA)
  assert.deepEqual(await turn(b, 'marca-beta', 2), [['user', 'marca-beta']])
  assert.doesNotMatch(JSON.stringify(model.doStreamCalls[2].prompt), /alfa|continuar/)
  assert.equal(b.thread.getId(), threadB)
  assert.equal(a.thread.getId(), threadA)
  console.log('A: dos turnos con historial. B: hilo distinto sin contexto de A.')
  for (const sessionId of ['A', 'B']) {
    assert.equal(await local.deleteSession({ sessionId }), true)
    assert.equal(await local.getSession(sessionId), undefined)
    assert.equal(await local.deleteSession({ sessionId }), false)
  }
} finally {
  await local.destroy()
  await mastra.shutdown()
}
assert.equal(model.doStreamCalls.length, 3)
assert.equal(model.doGenerateCalls.length, 0)
console.log('Doble local: 3 streams, 0 generaciones auxiliares. Red EPERM. Sesiones cerradas.')
