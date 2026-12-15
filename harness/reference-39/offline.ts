import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { Agent } from '@mastra/core/agent'
import { ModelRouterLanguageModel } from '@mastra/core/llm'
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock'

const network = mock.method(globalThis, 'fetch', async () => { throw new Error('offline') })
const model = new ModelRouterLanguageModel({
  providerId: 'nvidia', modelId: 'nvidia/nemotron-3.5-lightning-30b-a3b',
  api: 'chat', apiKey: 'offline',
})
assert.equal(model.provider, 'nvidia')
assert.equal(model.modelId, 'nvidia/nemotron-3.5-lightning-30b-a3b')
const api = await model.resolveApiProviderId()
assert.equal(api, 'nvidia.chat')

// El SDK resuelve la ruta. Solo el doble oficial recibe la llamada del agente.
const local = new MastraLanguageModelV2Mock({
  doGenerate: {
    content: [{ type: 'text', text: 'uno' }], finishReason: 'stop', warnings: [],
    usage: { inputTokens: 5, outputTokens: 1, totalTokens: 6 },
  },
})
mock.method(model, 'doGenerate', local.doGenerate.bind(local))
mock.method(model, 'doStream', local.doStream.bind(local))
const agent = new Agent({
  id: 'r001-6', name: 'Referencia', instructions: 'Responde con una palabra.', model,
})
const result = await agent.generate('Escribe uno.', {
  maxSteps: 1, toolChoice: 'none',
  modelSettings: { maxRetries: 0, maxOutputTokens: 64, timeout: { totalMs: 30_000 } },
})

const calls = [...local.doGenerateCalls, ...local.doStreamCalls]
assert.equal(calls.length, 1)
assert.equal(calls[0].tools?.length ?? 0, 0)
assert.equal(calls[0].maxOutputTokens, 64)
assert.equal(result.toolCalls.length, 0)
assert.equal(result.text, 'uno')
assert.equal(network.mock.callCount(), 0)
console.log({ api, model: model.modelId, calls: calls.length, tools: result.toolCalls.length,
  fetch: network.mock.callCount(), text: result.text, syntheticUsage: result.usage })
