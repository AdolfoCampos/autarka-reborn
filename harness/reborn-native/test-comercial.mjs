import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RequestContext } from "@mastra/core/request-context";

const solicitud = "Necesito una oficina IA para ordenar solicitudes de cotización.";
const contexto = "El equipo comercial tiene dos usuarios.";
const diagnostico = "Proceso: cotizaciones. Dos usuarios. Falta confirmar volumen y canal.";
const propuesta = "Hechos: dos usuarios y solicitudes de cotización. Supuestos: triage inicial. Pendientes: volumen y canal. Aprobación humana antes de comprometer alcance.";
const fases = ["delegacion", "catalogo", "skill-cargada", "retorno-mafer"];
let llamadas = 0;
let etapa = "setup";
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
    assert.ok(entrada.includes(solicitud) && entrada.includes(contexto));
    message = tool("c1", "agent-mafer", {
      prompt: solicitud + " " + contexto, threadId: null, resourceId: null, instructions: null, maxSteps: null
    });
  } else if (n === 1) {
    assert.equal(choice, "skill");
    assert.ok(entrada.includes(solicitud) && entrada.includes(contexto));
    assert.ok(entrada.includes("diagnostico-comercial"));
    assert.ok(!entrada.includes("gestion-prioridades") && !entrada.includes("Identifica el proceso prioritario"));
    message = tool("c2", "skill", { name: "diagnostico-comercial" });
  } else if (n === 2) {
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c2" &&
      JSON.stringify(m.content).includes("Identifica el proceso prioritario")));
    message = { role: "assistant", content: diagnostico };
  } else {
    assert.equal(n, 3);
    assert.equal(choice, "none");
    assert.ok(b.messages.some(m => m.role === "tool" && m.tool_call_id === "c1" &&
      JSON.stringify(m.content).includes(diagnostico)));
    assert.ok(entrada.includes("aprobación humana"));
    message = { role: "assistant", content: propuesta };
  }
  return Response.json({ id: "OFFLINE", object: "chat.completion", created: 1, model: b.model,
    choices: [{ index: 0, message, finish_reason: message.tool_calls ? "tool_calls" : "stop" }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
};

const dir = await mkdtemp(join(tmpdir(), "r004-"));
let storage;
try {
  const { crearEquipoComercial, turnoComercial } = await import("./comercial.mjs");
  const { director, mafer, storage: db } = crearEquipoComercial("offline", join(dir, "office.db"));
  storage = db;
  await storage.init();
  assert.deepEqual(await mafer.listSkills(), []);
  const memoria = await director.getMemory();
  await memoria.createThread({ threadId: "comercial", resourceId: "usuario-ficticio" });
  await memoria.saveMessages({ messages: [{
    id: "contexto", threadId: "comercial", resourceId: "usuario-ficticio", role: "user", createdAt: new Date(),
    content: { format: 2, parts: [{ type: "text", text: contexto }] }
  }] });
  const requestContext = new RequestContext();
  requestContext.set("maferComercial", true);
  let delegaciones = 0;
  let completadas = 0;
  let skillCargada = false;
  const result = await turnoComercial(director, "comercial", solicitud, AbortSignal.timeout(30000), {
    onDelegationStart: ({ primitiveId }) => ({ proceed: ++delegaciones === 1 && primitiveId === "mafer" }),
    onDelegationComplete: ({ primitiveId, success, result }) => {
      if (primitiveId === "mafer" && success) completadas++;
      skillCargada = Boolean(result?.subAgentToolResults?.some(t => t.toolName === "skill" &&
        !t.isError && JSON.stringify(t.result).includes("Identifica el proceso prioritario")));
    }
  }, requestContext);
  etapa = "resultado";
  assert.equal(result.text, propuesta);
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
