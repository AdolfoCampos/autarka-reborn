import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RequestContext } from "@mastra/core/request-context";

const solicitud = "Prepara el expediente y documenta el seguimiento de INC-001: acceso previsto para un tercer usuario.";
const diagnostico = "Diagnóstico comercial: dos usuarios autorizados para clasificar cotizaciones.";
const plan = "Plan de producción: tres accesos previstos y clasificación ficticia por verificar.";
const dictamen = "Dictamen de calidad: NO LIBERABLE por acceso excedente y evidencia de clasificación ausente. Aprobación humana pendiente.";
const instruccion = "Mantén la trazabilidad al diagnóstico, plan y dictamen.";
const expediente = [
  "BORRADOR BLOQUEADO. Sin entrega realizada.",
  "Guía de uso preliminar: clasificar cotizaciones ficticias con dos usuarios autorizados.",
  "Pendientes: ajustar el plan a dos accesos, verificar la clasificación y obtener aprobación humana.",
  "Canal propuesto: registro interno de soporte. Registrar identificador, impacto y estado.",
  "INC-001 ABIERTA: tercer acceso previsto fuera del alcance. Mafer documenta el hallazgo.",
  "Director escala al responsable humano de accesos. Seguimiento: confirmar la corrección y adjuntar evidencia antes de cerrar."
].join(" ");
const insumos = [diagnostico, plan, dictamen];
const fases = ["delegacion", "catalogo", "skill-cargada", "retorno-mafer"];
let llamadas = 0;
let etapa = "persistencia";
const tool = (id, name, args) => ({ role: "assistant", content: null, tool_calls: [{
  id, type: "function", function: { name, arguments: JSON.stringify(args) }
}] });

globalThis.fetch = async (url, options) => {
  const n = llamadas++;
  etapa = fases[n] ?? "llamada-extra";
  const req = new Request(url, options);
  assert.equal(req.url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(req.method, "POST");
  const b = await req.json();
  assert.equal(b.model, "nvidia/nemotron-3.5-lightning-30b-a3b");
  assert.equal(b.stream, false);
  const entrada = JSON.stringify(b.messages);
  const choice = b.tool_choice?.function?.name ?? b.tool_choice;
  let message;
  if (n === 0) {
    assert.equal(choice, "agent-mafer");
    assert.ok(entrada.includes(solicitud) && insumos.every(texto => entrada.includes(texto)));
    message = tool("c1", "agent-mafer", {
      prompt: [solicitud, ...insumos].join(" "), threadId: null, resourceId: null, instructions: null, maxSteps: null
    });
  } else if (n === 1) {
    assert.equal(choice, "skill");
    assert.ok(entrada.includes(solicitud) && insumos.every(texto => entrada.includes(texto)));
    assert.ok(entrada.includes("entrega-y-soporte"));
    assert.ok(!entrada.includes(instruccion));
    message = tool("c2", "skill", { name: "entrega-y-soporte" });
  } else if (n === 2) {
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c2" &&
      JSON.stringify(m.content).includes(instruccion)));
    message = { role: "assistant", content: expediente };
  } else {
    assert.equal(n, 3);
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c1" &&
      JSON.stringify(m.content).includes(expediente)));
    assert.ok(entrada.includes("aprobación humana"));
    message = { role: "assistant", content: expediente };
  }
  return Response.json({ id: "OFFLINE", object: "chat.completion", created: 1, model: b.model,
    choices: [{ index: 0, message, finish_reason: message.tool_calls ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
};

const dir = await mkdtemp(join(tmpdir(), "r004-"));
let storage;
try {
  const { crearEquipoCalidad } = await import("./calidad.mjs");
  const { crearEquipoEntrega, turnoEntrega } = await import("./entrega.mjs");
  const archivo = join(dir, "office.db");
  const calidad = crearEquipoCalidad("offline", archivo);
  storage = calidad.storage;
  await storage.init();
  const memoria = await calidad.director.getMemory();
  await memoria.createThread({ threadId: "oficina", resourceId: "usuario-ficticio" });
  await memoria.saveMessages({ messages: insumos.map((texto, indice) => ({
    id: "insumo-" + indice, threadId: "oficina", resourceId: "usuario-ficticio", role: "assistant",
    createdAt: new Date(1000 + indice * 1000), content: { format: 2, parts: [{ type: "text", text: texto }] }
  })) });
  await storage.close();
  const { director, mafer, storage: db } = crearEquipoEntrega("offline", archivo);
  storage = db;
  await storage.init();
  etapa = "autorizacion";
  assert.deepEqual(await mafer.listSkills(), []);
  const otroContexto = new RequestContext();
  otroContexto.set("maferComercial", true);
  otroContexto.set("maferPrioridades", true);
  otroContexto.set("maferProduccion", true);
  otroContexto.set("maferCalidad", true);
  assert.deepEqual(await mafer.listSkills({ requestContext: otroContexto }), []);
  assert.equal(llamadas, 0);
  const requestContext = new RequestContext();
  requestContext.set("maferEntrega", true);
  assert.deepEqual((await mafer.listSkills({ requestContext })).map(s => s.name), ["entrega-y-soporte"]);
  let delegaciones = 0;
  let completadas = 0;
  let skillCargada = false;
  const result = await turnoEntrega(director, "oficina", solicitud, AbortSignal.timeout(30000), {
    onDelegationStart: ({ primitiveId }) => ({ proceed: ++delegaciones === 1 && primitiveId === "mafer" }),
    onDelegationComplete: ({ primitiveId, success, result }) => {
      if (primitiveId === "mafer" && success) completadas++;
      skillCargada = Boolean(result?.subAgentToolResults?.some(t => t.toolName === "skill" &&
        !t.isError && JSON.stringify(t.result).includes(instruccion)));
    }
  }, requestContext);
  etapa = "resultado";
  assert.equal(result.text, expediente);
  assert.equal(result.finishReason, "stop");
  assert.equal(result.steps.length, 2);
  assert.deepEqual([llamadas, delegaciones, completadas, skillCargada], [4, 1, 1, true]);
  console.log(JSON.stringify({ estado: "PASS", llamadas, delegaciones, completadas, skillCargada,
    finishReason: result.finishReason, pasosDirector: result.steps.length,
    expedienteBloqueado: true, incidenciaAbierta: true }));
} catch {
  console.log(JSON.stringify({ estado: "STOP", etapa, llamadas }));
  process.exitCode = 1;
} finally {
  try {
    await storage?.close();
    await rm(dir, { recursive: true, force: true });
  } catch {
    console.log(JSON.stringify({ estado: "STOP", etapa: "limpieza" }));
    process.exitCode = 1;
  }
}
