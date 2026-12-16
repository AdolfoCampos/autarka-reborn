// Segundo proceso de la demostración. Solo invocar tras autorización específica.
import { RequestContext } from "@mastra/core/request-context";
import { crearEquipoLocal } from "./brain.mjs";
import { turnoDirector } from "./team.mjs";

export async function demostrarTrasReinicio(apiKey, archivo) {
  const { director, storage } = crearEquipoLocal(apiKey, archivo);
  try {
    await storage.init();
    const memoria = await director.getMemory();
    const { messages } = await memoria.recall({ threadId: "aurora", resourceId: "usuario-ficticio" });
    if (!messages.some(m => m.content.parts.some(p => p.text === "Aurora tiene prioridad 2."))) {
      throw new Error("STOP: falta el mensaje de la primera fase");
    }
    const requestContext = new RequestContext();
    requestContext.set("maferPrioridades", true);
    let delegaciones = 0;
    let cargada = false;
    const respuesta = await turnoDirector(director, "aurora",
      "Añade Luna con prioridad 3 y devuelve ambas tareas ordenadas con sus números.",
      AbortSignal.timeout(60000), {
        onDelegationStart: ({ primitiveId }) => ({ proceed: ++delegaciones === 1 && primitiveId === "mafer" }),
        onDelegationComplete: ({ success, result }) => {
          cargada = success && result.subAgentToolResults?.some(t =>
            t.toolName === "skill" && !t.isError && JSON.stringify(t.result ?? "").includes("Comprueba cada par tarea-prioridad"));
        }
      }, requestContext);
    return { delegaciones, cargada: Boolean(cargada), texto: respuesta.text };
  } finally {
    await storage.close();
  }
}
