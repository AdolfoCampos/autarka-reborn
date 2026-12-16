import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { InMemoryStore } from "@mastra/core/storage";

const settings = { maxRetries: 0, timeout: { totalMs: 30000 } };
const providerOptions = {
  nvidia: { stream: false, chat_template_kwargs: { enable_thinking: false } }
};

export function crearEquipo(apiKey) {
  const model = { id: "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b", apiKey };
  const mafer = new Agent({
    id: "mafer", name: "Mafer", description: "Ordena tareas por prioridad numérica.",
    instructions: "Eres Mafer. Ordena las tareas de menor a mayor prioridad numérica. Devuelve solo los nombres separados por comas, sin números. Si faltan datos responde SIN DATO.",
    model,
    defaultOptions: {
      maxSteps: 1, toolChoice: "none",
      modelSettings: { ...settings, maxOutputTokens: 64 }, providerOptions
    }
  });

  const director = new Agent({
    id: "director", name: "Director",
    instructions: "Eres Director. Delega cada encargo a Mafer y espera su resultado. Comprueba el orden con las prioridades del usuario. Devuelve solamente los nombres y sus prioridades en formato nombre=numero separados por comas. Conserva las prioridades que el usuario no cambie. Si faltan datos responde SIN DATO.",
    model, agents: { mafer },
    memory: new Memory({
      storage: new InMemoryStore(),
      options: {
        lastMessages: 6, generateTitle: false, semanticRecall: false,
        workingMemory: { enabled: false }, observationalMemory: false
      }
    })
  });
  return { director, mafer };
}

export function turnoDirector(director, thread, prompt, abortSignal, delegation) {
  return director.generate(prompt, {
    memory: { resource: "usuario-ficticio", thread },
    abortSignal,
    maxSteps: 2,
    prepareStep: ({ stepNumber }) => ({
      toolChoice: stepNumber === 0 ? { type: "tool", toolName: "agent-mafer" } : "none"
    }),
    modelSettings: { ...settings, maxOutputTokens: 256 }, providerOptions,
    delegation
  });
}
