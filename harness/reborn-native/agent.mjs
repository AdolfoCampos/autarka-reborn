import { Agent } from "@mastra/core/agent";
import { InMemoryStore } from "@mastra/core/storage";
import { Memory } from "@mastra/memory";

export function crearAgente(apiKey) {
  return new Agent({
    id: "naked",
    name: "Autarka",
    instructions: "Usa exclusivamente la información disponible en la conversación actual. Si te preguntan por un dato que no fue proporcionado, responde SIN DATO. No inventes información.",
    model: { id: "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b", apiKey },
    memory: new Memory({
      storage: new InMemoryStore(),
      options: {
        lastMessages: 6,
        generateTitle: false,
        semanticRecall: false,
        workingMemory: { enabled: false },
        observationalMemory: false
      }
    })
  });
}

export function turno(agent, thread, prompt, abortSignal) {
  return agent.generate(prompt, {
    memory: { resource: "usuario-ficticio", thread },
    abortSignal,
    maxSteps: 1,
    toolChoice: "none",
    modelSettings: { maxRetries: 0, maxOutputTokens: 64, timeout: { totalMs: 30000 } },
    providerOptions: { nvidia: { stream: false, chat_template_kwargs: { enable_thinking: false } } }
  });
}
