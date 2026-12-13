import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Agent } from '@mastra/core/agent'
import { AgentController } from '@mastra/core/agent-controller'
import { Mastra } from '@mastra/core/mastra'
import { InMemoryStore } from '@mastra/core/storage'

const agent = new Agent({
  id: 'local',
  name: 'Diagnóstico',
  instructions: 'Solo diagnóstico de registro.',
  model: () => { throw new Error('Inferencia deshabilitada') },
  tools: {},
})
const local = new AgentController({
  id: 'local',
  agent,
  modes: [{ id: 'diagnostico' }],
  includeDefaultGateways: false,
  modelFallbacks: false,
  disableBuiltinTools: ['ask_user', 'submit_plan', 'task_write', 'task_update',
    'task_complete', 'task_check', 'subagent'],
})
const mastra = new Mastra({
  agentControllers: { local },
  storage: new InMemoryStore(),
  logger: false,
})
try {
  await local.init()
  const controller = mastra.getAgentController('local')
  assert.equal(controller, local)
  assert.equal(controller.getMastra(), mastra)
  assert.equal(controller.getWorkspace(), undefined)
  assert.equal(await agent.getWorkspace(), undefined)
  assert.equal(await agent.getMemory(), undefined)
  const tools = Object.keys(await agent.listTools())
  assert.deepEqual(tools, [])
  await new Promise<void>((resolve, reject) => {
    const server = createServer((req, res) => {
      if (req.method !== 'GET' || req.url !== '/health') {
        res.writeHead(404).end()
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' })
        res.end(JSON.stringify({
          controller: controller.id,
          mode: controller.getDefaultMode().id,
          tools: tools.length,
        }))
      }
      server.close(() => resolve())
    })
    server.once('error', reject)
    server.listen({ fd: Number(process.argv[2]) })
  })
} finally {
  await local.destroy()
  await mastra.shutdown()
}
