// Segundo proceso de la demostración. Solo invocar tras autorización específica.
import { RequestContext } from "@mastra/core/request-context";
import { crearEquipoLocal } from "./brain.mjs";
import { turnoDirector } from "./team.mjs";

const motivos = new Set(["stop", "length", "tool-calls", "content-filter", "error", "other", "unknown"]);
const nombres = new Set(["Error", "TypeError", "AbortError", "TimeoutError", "APICallError", "AI_APICallError", "AI_RetryError", "MastraError", "AI_NoOutputGeneratedError"]);
const codigos = new Set(["ABORT_ERR", "ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);
const motivo = value => motivos.has(value) ? value : "unknown";
const numero = value => Number.isFinite(value) && value >= 0 ? value : null;

function errorSeguro(error) {
  if (!error) return null;
  const code = error.code ?? error.cause?.code;
  const http = error.statusCode ?? error.status ?? error.cause?.statusCode;
  return {
    name: nombres.has(error.name) ? error.name : "unknown",
    code: codigos.has(code) ? code : "unknown",
    http: Number.isInteger(http) && http >= 100 && http <= 599 ? http : null
  };
}

export async function demostrarTrasReinicio(apiKey, archivo, signal) {
  let storage;
  let fase = "setup";
  let delegaciones = 0;
  let completadas = 0;
  let cargada = false;
  let respuesta;
  let texto = "";
  let error = null;
  let estado = "exception";
  try {
    const equipo = crearEquipoLocal(apiKey, archivo);
    storage = equipo.storage;
    const director = equipo.director;
    fase = "init";
    await storage.init();
    fase = "recall";
    const memoria = await director.getMemory();
    const { messages } = await memoria.recall({ threadId: "aurora", resourceId: "usuario-ficticio" });
    if (!messages.some(m => m.content.parts.some(p => p.text === "Aurora tiene prioridad 2."))) {
      throw new Error("STOP: falta el mensaje de la primera fase");
    }
    const requestContext = new RequestContext();
    requestContext.set("maferPrioridades", true);
    fase = "generate";
    signal ??= AbortSignal.timeout(60000);
    respuesta = await turnoDirector(director, "aurora",
      "Añade Luna con prioridad 3 y devuelve ambas tareas ordenadas con sus números.",
      signal, {
        onDelegationStart: ({ primitiveId }) => ({ proceed: ++delegaciones === 1 && primitiveId === "mafer" }),
        onDelegationComplete: ({ success, result }) => {
          completadas++;
          cargada = success && result?.subAgentToolResults?.some(t =>
            t.toolName === "skill" && !t.isError && JSON.stringify(t.result ?? "").includes("Comprueba cada par tarea-prioridad"));
        }
      }, requestContext);
    texto = typeof respuesta.text === "string" ? respuesta.text : "";
    estado = texto.trim() ? "resolved-text" : "resolved-empty";
    error = errorSeguro(respuesta.error ?? respuesta.steps?.find(s => s.error)?.error);
  } catch (e) {
    estado = "exception";
    error = errorSeguro(e);
  } finally {
    try {
      if (storage) await storage.close();
    } catch (e) {
      if (estado !== "exception") {
        fase = "close";
        estado = "exception";
        error = errorSeguro(e);
      }
    }
  }
  const steps = respuesta?.steps;
  const usage = respuesta?.usage;
  return {
    delegaciones, cargada: Boolean(cargada), texto,
    diagnostico: {
      fase, estado, finishReason: motivo(respuesta?.finishReason),
      steps: Array.isArray(steps) ? steps.length : null,
      stepReasons: Array.isArray(steps) ? steps.map(s => motivo(s.finishReason)) : null,
      usageSDK: { inputTokens: numero(usage?.inputTokens), outputTokens: numero(usage?.outputTokens), totalTokens: numero(usage?.totalTokens) },
      error, interrumpida: Boolean(signal?.aborted),
      interrupcion: signal?.aborted ? (signal.reason?.name === "TimeoutError" ? "timeout" : "abort") : null,
      delegacionesCompletadas: completadas
    }
  };
}
