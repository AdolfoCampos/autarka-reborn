import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RequestContext } from "@mastra/core/request-context";

const solicitud = "Prepara el plan preliminar de la oficina IA.";
const diagnostico = "Diagnóstico comercial: solicitudes de cotización, dos usuarios y canal pendiente.";
const plan = [
  "Roles mínimos: dos usuarios comerciales.",
  "Competencias: clasificar solicitudes de cotización.",
  "Fuentes: solicitudes ficticias, canal por confirmar.",
  "Configuración: permisos para los dos usuarios, pendientes de aprobación.",
  "Pruebas: clasificación de cotizaciones ficticias.",
  "Entrega: clasificación comprobada y permisos aprobados.",
  "Dependencias: confirmar canal. Decisión humana: aprobar acceso y alcance."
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
    assert.ok(entrada.includes(solicitud) && entrada.includes(diagnostico));
    message = tool("c1", "agent-mafer", {
      prompt: solicitud + " " + diagnostico, threadId: null, resourceId: null, instructions: null, maxSteps: null
    });
  } else if (n === 1) {
    assert.equal(choice, "skill");
    assert.ok(entrada.includes(solicitud) && entrada.includes(diagnostico));
    assert.ok(entrada.includes("plan-produccion"));
    assert.ok(!entrada.includes("gestion-prioridades") && !entrada.includes("diagnostico-comercial") && !entrada.includes("Traza cada componente al diagnóstico comercial"));
    message = tool("c2", "skill", { name: "plan-produccion" });
  } else if (n === 2) {
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c2" &&
      JSON.stringify(m.content).includes("Traza cada componente al diagnóstico comercial")));
    message = { role: "assistant", content: plan };
  } else {
    assert.equal(n, 3);
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c1" &&
      JSON.stringify(m.content).includes(plan)));
    assert.ok(entrada.includes("aprobación humana"));
    message = { role: "assistant", content: plan };
  }
  return Response.json({ id: "OFFLINE", object: "chat.completion", created: 1, model: b.model,
    choices: [{ index: 0, message, finish_reason: message.tool_calls ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
};

const dir = await mkdtemp(join(tmpdir(), "r004-"));
let storage;
try {
  const { crearEquipoComercial } = await import("./comercial.mjs");
  const { crearEquipoProduccion, turnoProduccion } = await import("./produccion.mjs");
  const archivo = join(dir, "office.db");
  const comercial = crearEquipoComercial("offline", archivo);
  storage = comercial.storage;
  await storage.init();
  const memoria = await comercial.director.getMemory();
  await memoria.createThread({ threadId: "oficina", resourceId: "usuario-ficticio" });
  await memoria.saveMessages({ messages: [{
    id: "diagnostico", threadId: "oficina", resourceId: "usuario-ficticio", role: "assistant", createdAt: new Date(),
    content: { format: 2, parts: [{ type: "text", text: diagnostico }] }
  }] });
  await storage.close();
  const { director, mafer, storage: db } = crearEquipoProduccion("offline", archivo);
  storage = db;
  await storage.init();
  etapa = "autorizacion";
  assert.deepEqual(await mafer.listSkills(), []);
  const otroContexto = new RequestContext();
  otroContexto.set("maferComercial", true);
  otroContexto.set("maferPrioridades", true);
  assert.deepEqual(await mafer.listSkills({ requestContext: otroContexto }), []);
  const requestContext = new RequestContext();
  requestContext.set("maferProduccion", true);
  assert.deepEqual((await mafer.listSkills({ requestContext })).map(s => s.name), ["plan-produccion"]);
  let delegaciones = 0;
  let completadas = 0;
  let skillCargada = false;
  const result = await turnoProduccion(director, "oficina", solicitud, AbortSignal.timeout(30000), {
    onDelegationStart: ({ primitiveId }) => ({ proceed: ++delegaciones === 1 && primitiveId === "mafer" }),
    onDelegationComplete: ({ primitiveId, success, result }) => {
      if (primitiveId === "mafer" && success) completadas++;
      skillCargada = Boolean(result?.subAgentToolResults?.some(t => t.toolName === "skill" &&
        !t.isError && JSON.stringify(t.result).includes("Traza cada componente al diagnóstico comercial")));
    }
  }, requestContext);
  etapa = "resultado";
  assert.equal(result.text, plan);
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
