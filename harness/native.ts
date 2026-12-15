import { fixture, modelId, nimModel } from './admission.js'

// Importar dinámicamente después de sustituir fetch en el proceso de prueba.
export async function createLocal(nim = false) {
  const { Agent } = await import('@mastra/core/agent')
  const { AgentController } = await import('@mastra/core/agent-controller')
  const { Mastra } = await import('@mastra/core/mastra')
  const { InMemoryStore } = await import('@mastra/core/storage')
  const { Memory } = await import('@mastra/memory')
  const model = { providerId: nim ? 'nvidia' : 'groq', modelId: nim ? nimModel : modelId, apiKey: fixture, api: 'chat' as const }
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
  return { local, mastra }
}
