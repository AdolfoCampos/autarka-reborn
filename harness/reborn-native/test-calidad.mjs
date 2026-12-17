import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RequestContext } from "@mastra/core/request-context";

const solicitud = "Revisa el plan y sus criterios de entrega.";
const diagnostico = "Diagnóstico comercial: dos usuarios autorizados para clasificar cotizaciones.";
const plan = "Plan de producción: habilitar tres usuarios. Criterio de entrega: clasificación verificada y acceso limitado a los usuarios autorizados. Evidencia de clasificación pendiente.";
const instruccion = "Vincula cada hallazgo con el diagnóstico y el plan.";
const dictamen = [
  "Inconsistencia: el plan habilita tres usuarios y el diagnóstico autoriza dos.",
  "Evidencia faltante: registro verificable de clasificación.",
  "Prueba propuesta: clasificar cotizaciones ficticias y comprobar acceso para dos usuarios.",
  "Pruebas ejecutadas: ninguna acreditada en los insumos.",
  "Criterios de aceptación: clasificación verificada y acceso limitado a dos usuarios.",
  "Revisión documental: NO LIBERABLE. Aprobación humana pendiente."
].join(" ");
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
    assert.ok(entrada.includes(solicitud) && entrada.includes(diagnostico) && entrada.includes(plan));
    message = tool("c1", "agent-mafer", {
      prompt: [solicitud, diagnostico, plan].join(" "), threadId: null, resourceId: null, instructions: null, maxSteps: null
    });
  } else if (n === 1) {
    assert.equal(choice, "skill");
    assert.ok(entrada.includes(solicitud) && entrada.includes(diagnostico) && entrada.includes(plan));
    assert.ok(entrada.includes("revision-calidad"));
    assert.ok(!entrada.includes(instruccion));
    message = tool("c2", "skill", { name: "revision-calidad" });
  } else if (n === 2) {
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c2" &&
      JSON.stringify(m.content).includes(instruccion)));
    message = { role: "assistant", content: dictamen };
  } else {
    assert.equal(n, 3);
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c1" &&
      JSON.stringify(m.content).includes(dictamen)));
    assert.ok(entrada.includes("aprobación humana"));
    message = { role: "assistant", content: dictamen };
  }
  return Response.json({ id: "OFFLINE", object: "chat.completion", created: 1, model: b.model,
    choices: [{ index: 0, message, finish_reason: message.tool_calls ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
};

const dir = await mkdtemp(join(tmpdir(), "r004-"));
let storage;
try {
  const { crearEquipoProduccion } = await import("./produccion.mjs");
  const { crearEquipoCalidad, turnoCalidad } = await import("./calidad.mjs");
  const archivo = join(dir, "office.db");
  const produccion = crearEquipoProduccion("offline", archivo);
  storage = produccion.storage;
  await storage.init();
  const memoria = await produccion.director.getMemory();
  await memoria.createThread({ threadId: "oficina", resourceId: "usuario-ficticio" });
  await memoria.saveMessages({ messages: [diagnostico, plan].map((texto, indice) => ({
    id: "insumo-" + indice, threadId: "oficina", resourceId: "usuario-ficticio", role: "assistant",
    createdAt: new Date(1000 + indice * 1000), content: { format: 2, parts: [{ type: "text", text: texto }] }
  })) });
  await storage.close();
  const { director, mafer, storage: db } = crearEquipoCalidad("offline", archivo);
  storage = db;
  await storage.init();
  etapa = "autorizacion";
  assert.deepEqual(await mafer.listSkills(), []);
  const otroContexto = new RequestContext();
  otroContexto.set("maferComercial", true);
  otroContexto.set("maferPrioridades", true);
  otroContexto.set("maferProduccion", true);
  assert.deepEqual(await mafer.listSkills({ requestContext: otroContexto }), []);
  const requestContext = new RequestContext();
  requestContext.set("maferCalidad", true);
  assert.deepEqual((await mafer.listSkills({ requestContext })).map(s => s.name), ["revision-calidad"]);
  let delegaciones = 0;
  let completadas = 0;
  let skillCargada = false;
  const result = await turnoCalidad(director, "oficina", solicitud, AbortSignal.timeout(30000), {
    onDelegationStart: ({ primitiveId }) => ({ proceed: ++delegaciones === 1 && primitiveId === "mafer" }),
    onDelegationComplete: ({ primitiveId, success, result }) => {
      if (primitiveId === "mafer" && success) completadas++;
      skillCargada = Boolean(result?.subAgentToolResults?.some(t => t.toolName === "skill" &&
        !t.isError && JSON.stringify(t.result).includes(instruccion)));
    }
  }, requestContext);
  etapa = "resultado";
  assert.equal(result.text, dictamen);
  assert.equal(result.finishReason, "stop");
  assert.equal(result.steps.length, 2);
  assert.deepEqual([llamadas, delegaciones, completadas, skillCargada], [4, 1, 1, true]);
  console.log(JSON.stringify({ estado: "PASS", llamadas, delegaciones, completadas, skillCargada,
    finishReason: result.finishReason, pasosDirector: result.steps.length }));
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
