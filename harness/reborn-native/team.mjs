import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { InMemoryStore } from "@mastra/core/storage";

import { createSkill } from "@mastra/core/skills";

const prioridades = createSkill({
  name: "gestion-prioridades",
  description: "Ordena tareas y aplica cambios de prioridad.",
  instructions: "Comprueba cada par tarea-prioridad contra el último ajuste. Conserva los valores restantes y ordena la lista de menor a mayor."
});
const permitePrioridades = ({ requestContext }) => requestContext?.get("maferPrioridades") === true;

const settings = { maxRetries: 0, timeout: { totalMs: 30000 } };
const providerOptions = {
  nvidia: { stream: false, chat_template_kwargs: { enable_thinking: false } }
};

export function crearEquipo(apiKey, storage = new InMemoryStore(), perfil = {}) {
  const skills = perfil.skills ?? [perfil.skill ?? prioridades];
  const permiteSkill = perfil.permiteSkill ?? permitePrioridades;
  const model = { id: "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b", apiKey };
  const crearMemoria = (workingMemory = { enabled: false }) => new Memory({
    storage,
    options: {
      lastMessages: 6, generateTitle: false, semanticRecall: false,
      workingMemory, observationalMemory: false
    }
  });
  const mafer = new Agent({
    id: "mafer", name: "Mafer", description: perfil.descripcionMafer ?? "Ordena y actualiza tareas conservando sus prioridades.",
    instructions: perfil.instruccionesMafer ?? "Ordena las tareas por prioridad numérica ascendente. Devuelve cada nombre junto con su prioridad. Aplica las modificaciones más recientes a los datos anteriores, conserva las demás prioridades. Si faltan datos, indica cuáles.",
    model,
    skills: context => permiteSkill(context) ? skills : [],
    ...(perfil.memoriaMafer ? { memory: crearMemoria() } : {}),
    defaultOptions: perfil.opcionesMafer ?? (context => ({
      ...(permiteSkill(context) ? {
        maxSteps: 2,
        prepareStep: ({ stepNumber }) => ({
          toolChoice: stepNumber === 0 ? { type: "tool", toolName: "skill" } : "none"
        })
      } : { maxSteps: 1, toolChoice: "none" }),
      modelSettings: { ...settings, maxOutputTokens: 64 }, providerOptions
    }))
  });

  const director = new Agent({
    id: "director", name: "Director",
    instructions: perfil.instruccionesDirector ?? "Delega a Mafer la lista actual de tareas con sus prioridades y el ajuste solicitado. Usa el contexto de la conversación. La instrucción más reciente del usuario prevalece para los campos que modifica. Tras recibir el resultado, revísalo con la solicitud y devuelve la lista completa con sus prioridades. Si faltan datos, indícalo.",
    model, agents: { mafer },
    ...(perfil.toolsDirector ? { tools: perfil.toolsDirector } : {}),
    ...(perfil.opcionesDirector ? { defaultOptions: perfil.opcionesDirector } : {}),
    memory: crearMemoria(perfil.memoriaEncargo)
  });
  return { director, mafer };
}

export function turnoDirector(director, thread, prompt, abortSignal, delegation, requestContext) {
  return director.generate(prompt, {
    memory: { resource: "usuario-ficticio", thread },
    abortSignal, requestContext,
    maxSteps: 2,
    prepareStep: ({ stepNumber }) => ({
      toolChoice: stepNumber === 0 ? { type: "tool", toolName: "agent-mafer" } : "none"
    }),
    modelSettings: { ...settings, maxOutputTokens: 256 }, providerOptions,
    delegation
  });
}
