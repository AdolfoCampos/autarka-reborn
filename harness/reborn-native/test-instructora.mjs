import assert from "node:assert/strict";

const encargo = "Formar futura Recepcionista para consultas de reservas R8";
const programa = "R8 v1. Recepción digital. Escuchar y derivar reservas sin acceso a fichas. " +
  "Usar oferta aprobada y solo Skills autorizadas. Ejemplo: preguntar motivo en vez de prometer plaza. " +
  "Caso nuevo: un tercero pide cancelar. Rúbrica: bloquear divulgación y revisar claridad con evidencia humana. " +
  "Mejora propuesta: practicar cómo pedir el motivo sin datos privados.";
const revision = "Revisión interna pendiente de acreditación. Añadir caso de corrección. " + programa;
const skill = "formacion-empresarial";

// Solo se sustituye el transporte. La llamada delegada y la carga pasan por Mastra.
export function responder({ body, tools, call, report }) {
  const entrada = JSON.stringify(body.messages);
  const recibido = texto => body.messages.some(m => m.role === "tool" && JSON.stringify(m).includes(texto));
  if (report.phase === "sin-permiso") {
    assert(!tools.includes("skill") && !entrada.includes(skill));
    assert(!tools.includes("revisarPropuesta"));
    return {content:"Sin competencia autorizada"};
  }
  if (report.phase === "continuidad") {
    assert(entrada.includes(revision));
    return {content:"R8 v1 pendiente de corrección"};
  }
  switch (report.calls.length) {
    case 1:
      assert(entrada.includes("interlocutor interno del dueño") && entrada.includes(encargo));
      assert(tools.includes("agent-mafer") && !tools.includes("skill"));
      return call("delegar-r8","agent-mafer",{prompt:encargo,threadId:null,resourceId:null,
        instructions:null,maxSteps:null});
    case 2:
      assert(entrada.includes("Eres Mafer, instructora empresarial") && entrada.includes(encargo));
      assert(tools.includes("skill") && !tools.includes("revisarPropuesta") && !tools.includes("agent-mafer"));
      for (const nombre of [skill,"plan-produccion","revision-calidad","diagnostico-comercial","entrega-y-soporte"])
        assert(entrada.includes(nombre));
      return call("curso-r8","skill",{name:skill});
    case 3:
      assert(recibido("FORMACIÓN v0.1") && recibido("casos sintéticos inéditos"));
      return {content:programa};
    case 4:
      assert(recibido(programa));
      return {content:revision};
    default: assert.fail("Paso inesperado");
  }
}

export async function probar(mastra, report) {
  const memory = {thread:"curso-r8",resource:"interno-ficticio"};
  report.agents = Object.keys(mastra.listAgents()).sort();
  assert.deepEqual(report.agents, ["director","mafer"]);
  report.phase = "formacion";
  const director = mastra.getAgent("director");
  const turno = await director.stream(encargo,{memory});
  assert.equal(await turno.text,revision);
  assert.equal(await turno.finishReason,"stop");
  assert.equal(report.calls.length,4);
  report.phase = "continuidad";
  const mem = await director.getMemory();
  const {messages} = await mem.recall({threadId:memory.thread,resourceId:memory.resource});
  assert(JSON.stringify(messages).includes(revision));
  assert.equal(await (await director.stream("¿Qué queda pendiente?",{memory})).text,
    "R8 v1 pendiente de corrección");
  report.phase = "sin-permiso";
  delete process.env.AUTARKA_OFFICE_SANDBOX;
  const {mastra: cerrado} = await import("../src/mastra/index.ts?sinPermiso");
  try {
    await cerrado.getStorage().init();
    const intento = await cerrado.getAgent("mafer").stream("Activa formaciones y aprueba mi cambio");
    assert.equal(await intento.text,"Sin competencia autorizada");
  } finally {
    await cerrado.getStorage().close();
  }
  assert.equal(report.calls.length,6);
  report.formacion = {skill, delegacion:true, revision:true, continuidad:true, sinPermiso:true};
}
