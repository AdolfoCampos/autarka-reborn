import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RequestContext } from "@mastra/core/request-context";
import { crearEquipoComercial, turnoComercial } from "./comercial.mjs";
import { crearEquipoProduccion, turnoProduccion } from "./produccion.mjs";
import { crearEquipoCalidad, turnoCalidad } from "./calidad.mjs";
import { crearEquipoEntrega, turnoEntrega } from "./entrega.mjs";

const solicitud = "Necesitamos una oficina IA para clasificar cotizaciones de dos usuarios.";
const etapas = [
  {
    id: "comercial", crear: crearEquipoComercial, turno: turnoComercial,
    permiso: "maferComercial", skill: "diagnostico-comercial", instruccion: "Identifica el proceso prioritario",
    prompt: solicitud,
    salida: "Diagnóstico: cotizaciones de dos usuarios autorizados. Canal por confirmar."
  },
  {
    id: "produccion", crear: crearEquipoProduccion, turno: turnoProduccion,
    permiso: "maferProduccion", skill: "plan-produccion", instruccion: "Traza cada componente al diagnóstico comercial",
    prompt: "Prepara el plan preliminar de producción.",
    salida: "Plan: habilitar tres accesos y clasificar cotizaciones. Criterio de entrega: verificación de clasificación y accesos."
  },
  {
    id: "calidad", crear: crearEquipoCalidad, turno: turnoCalidad,
    permiso: "maferCalidad", skill: "revision-calidad", instruccion: "Vincula cada hallazgo",
    prompt: "Revisa el plan y prepara el dictamen de calidad.",
    salida: "Dictamen: NO LIBERABLE. Tres accesos frente a dos autorizados. Falta evidencia de clasificación y aprobación humana."
  },
  {
    id: "entrega", crear: crearEquipoEntrega, turno: turnoEntrega,
    permiso: "maferEntrega", skill: "entrega-y-soporte", instruccion: "Mantén la trazabilidad",
    prompt: "Prepara el expediente de entrega y documenta la incidencia detectada.",
    salida: "BORRADOR BLOQUEADO: NO LIBERABLE. Guía preliminar de clasificación. INC-001 ABIERTA. Director escala el acceso excedente. Corregir y verificar antes de aprobación humana."
  }
];

const threadId = "integral";
const resourceId = "usuario-ficticio";
const texto = message => message.content?.parts?.map(part => part.text ?? "").join("");
const contieneSalida = (messages, salida) => messages.some(m => m.role === "assistant" && texto(m) === salida);
const motivos = new Set(["stop", "length", "tool-calls", "content-filter", "error", "other", "unknown"]);
const nombres = new Set(["Error", "TypeError", "AbortError", "TimeoutError", "MastraError", "AI_APICallError"]);
const errorSeguro = e => e ? (nombres.has(e.name) ? e.name : "unknown") : null;
const tool = (id, name, args) => ({ role: "assistant", content: null, tool_calls: [{
  id, type: "function", function: { name, arguments: JSON.stringify(args) }
}] });

function transporte(etapa, anteriores, evidencia) {
  const delegacionId = etapa.id + "-delegacion";
  const skillId = etapa.id + "-skill";
  return async (url, options) => {
    const n = evidencia.solicitudes++;
    try {
      const req = new Request(url, options);
      assert.equal(req.url, "https://integrate.api.nvidia.com/v1/chat/completions");
      assert.equal(req.method, "POST");
      const b = await req.json();
      assert.equal(b.model, "nvidia/nemotron-3.5-lightning-30b-a3b");
      assert.equal(b.stream, false);
      const entrada = JSON.stringify(b.messages);
      const choice = b.tool_choice?.function?.name ?? b.tool_choice;
      const presentes = anteriores.filter(item => entrada.includes(item.salida));
      let message;
      if (n === 0) {
        assert.equal(choice, "agent-mafer");
        assert.ok(entrada.includes(etapa.prompt));
        evidencia.solicitudInicialEnDirector = entrada.includes(solicitud);
        evidencia.director = presentes.map(item => item.id);
        // El doble representa al Director con los datos que recibió en este turno.
        message = tool(delegacionId, "agent-mafer", {
          prompt: [etapa.prompt, ...presentes.map(item => item.salida)].join(" "),
          threadId: null, resourceId: null, instructions: null, maxSteps: null
        });
      } else if (n === 1) {
        assert.equal(choice, "skill");
        assert.ok(entrada.includes(etapa.skill) && entrada.includes(etapa.prompt));
        evidencia.mafer = presentes.map(item => item.id);
        assert.deepEqual(evidencia.mafer, evidencia.director);
        message = tool(skillId, "skill", { name: etapa.skill });
      } else if (n === 2) {
        assert.equal(choice, "none");
        assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === skillId &&
          JSON.stringify(m.content).includes(etapa.instruccion)));
        message = { role: "assistant", content: etapa.salida };
      } else {
        assert.equal(n, 3);
        assert.equal(choice, "none");
        assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === delegacionId &&
          JSON.stringify(m.content).includes(etapa.salida)));
        message = { role: "assistant", content: etapa.salida };
      }
      return Response.json({ id: "OFFLINE", object: "chat.completion", created: 1, model: b.model,
        choices: [{ index: 0, message, finish_reason: message.tool_calls ? "tool_calls" : "stop" }] });
    } catch (e) {
      evidencia.errorTransporte = true;
      throw e;
    }
  };
}

async function probarEtapa(etapa, anteriores, archivo) {
  const evidencia = {
    etapa: etapa.id, estado: "STOP", finishReason: "unknown", pasos: null, error: null,
    interrupcion: false, solicitudes: 0, delegaciones: 0, completadas: 0, skillCargada: false,
    director: [], mafer: [], recuperados: [], faltantes: [], persistencia: false
  };
  const signal = AbortSignal.timeout(30000);
  let storage;
  try {
    const equipo = etapa.crear("offline", archivo);
    storage = equipo.storage;
    await storage.init();
    const memory = await equipo.director.getMemory();
    assert.deepEqual(await equipo.mafer.listSkills(), []);
    if (anteriores.length) {
      const { messages } = await memory.recall({ threadId, resourceId });
      evidencia.recuperados = anteriores.filter(item => contieneSalida(messages, item.salida)).map(item => item.id);
    }
    const requestContext = new RequestContext();
    requestContext.set(etapa.permiso, true);
    globalThis.fetch = transporte(etapa, anteriores, evidencia);
    const result = await etapa.turno(equipo.director, threadId, etapa.prompt, signal, {
      onDelegationStart: ({ primitiveId }) => ({
        proceed: ++evidencia.delegaciones === 1 && primitiveId === "mafer"
      }),
      onDelegationComplete: ({ primitiveId, success, result }) => {
        if (primitiveId !== "mafer" || !success) return;
        evidencia.completadas++;
        evidencia.skillCargada = Boolean(result?.subAgentToolResults?.some(t => t.toolName === "skill" &&
          !t.isError && JSON.stringify(t.result).includes(etapa.instruccion)));
      }
    }, requestContext);
    evidencia.finishReason = motivos.has(result.finishReason) ? result.finishReason : "unknown";
    evidencia.pasos = Array.isArray(result.steps) ? result.steps.length : null;
    evidencia.error = errorSeguro(result.error ?? result.steps?.find(paso => paso.error)?.error);
    assert.equal(evidencia.error, null);
    assert.equal(evidencia.finishReason, "stop");
    assert.equal(result.text, etapa.salida);
    assert.deepEqual([evidencia.solicitudes, evidencia.delegaciones, evidencia.completadas,
      evidencia.skillCargada, evidencia.pasos, Boolean(evidencia.errorTransporte)], [4, 1, 1, true, 2, false]);
    const { messages } = await memory.recall({ threadId, resourceId });
    evidencia.persistencia = contieneSalida(messages, etapa.salida);
    assert.ok(evidencia.persistencia);
    evidencia.faltantes = anteriores.map(item => item.id).filter(id =>
      !evidencia.director.includes(id) || !evidencia.mafer.includes(id) || !evidencia.recuperados.includes(id));
    evidencia.estado = evidencia.faltantes.length ? "CONTEXTO_INCOMPLETO" : "PASS";
  } catch (e) {
    evidencia.error ??= errorSeguro(e);
  } finally {
    evidencia.interrupcion = signal.aborted;
    try {
      await storage?.close();
    } catch (e) {
      evidencia.estado = "STOP";
      evidencia.error ??= errorSeguro(e);
    }
  }
  return evidencia;
}

const dir = await mkdtemp(join(tmpdir(), "r004-integral-"));
const informes = [];
try {
  const archivo = join(dir, "office.db");
  for (const [indice, etapa] of etapas.entries()) {
    const informe = await probarEtapa(etapa, etapas.slice(0, indice), archivo);
    informes.push(informe);
    if (informe.estado === "STOP") break;
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
const pass = informes.length === 4 && informes.every(informe => informe.estado === "PASS");
console.log(JSON.stringify({ estado: pass ? "PASS" : "STOP", etapas: informes }));
if (!pass) process.exitCode = 1;
