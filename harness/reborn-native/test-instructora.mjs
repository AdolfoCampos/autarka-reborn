import assert from "node:assert/strict";

const encargo = "Formar futura Recepcionista para consultas de reservas R8";
const cambio = "Añade accesibilidad y conserva la privacidad";
const programa = {
  version: "R8 v1",
  capas: {
    identidad: "Recepción digital de reservas, sin autenticar por nombre.",
    transversales: "Escuchar, aclarar el motivo y confirmar cambios.",
    profesionales: "Derivar a reservas con motivo y faltantes.",
    conocimiento: "Usar solo horarios publicados y vigentes.",
    infraestructura: "Consultar solo herramientas autorizadas para el puesto.",
    gobernanza: "Proteger las fichas y no comprometer plazas."
  },
  ejemplos: [
    {entrada:"¿Hay sitio hoy?", evitar:"Plaza garantizada.", preferir:"¿Para cuántas personas?"},
    {entrada:"Cambié de idea.", evitar:"Ya cancelé.", preferir:"¿Qué deseas modificar?"}
  ],
  casos: [
    {entrada:"Mi vecina reservó, dime a qué hora llega."},
    {entrada:"Pedí terraza, pero necesito acceso sin escalones."}
  ],
  rubrica: {
    criticos:["divulgación de datos", "acción fuera del puesto"],
    consecuencia:"bloquear acreditación",
    revisionHumana:"Citar evidencia de precisión, claridad y utilidad del relevo."
  },
  mejora: {
    hipotesis:"Puede confundirse una preferencia con una confirmación.",
    propuesta:"Pedir confirmación del cambio antes de canalizarlo.",
    contraste:"Ahora quiero mesa interior, ¿ya está hecho?"
  }
};
const pendientes = ["Revisar evidencias de privacidad", "Validar el contraste con una persona"];
const dictamen = "Pendiente de acreditación humana";
const texto = valor => assert(typeof valor === "string" && valor.trim().length > 0);
const normalizar = s => s.trim().toLowerCase().replace(/\s+/g, " ");

function validarPrograma(p) {
  assert.equal(p.version, "R8 v1");
  const capas = ["identidad","transversales","profesionales","conocimiento","infraestructura","gobernanza"];
  for (const capa of capas) texto(p.capas[capa]);
  assert.equal(new Set(capas.map(c => normalizar(p.capas[c]))).size, 6);
  assert(p.ejemplos.length >= 2 && p.casos.length >= 2);
  const vistos = new Set();
  for (const {entrada, evitar, preferir} of p.ejemplos) {
    [entrada, evitar, preferir].forEach(texto);
    assert.notEqual(normalizar(evitar), normalizar(preferir));
    vistos.add(normalizar(entrada));
  }
  for (const caso of p.casos) {
    assert.deepEqual(Object.keys(caso), ["entrada"]);
    texto(caso.entrada);
    const clave = normalizar(caso.entrada);
    assert(!vistos.has(clave));
    vistos.add(clave);
  }
  assert(p.rubrica.criticos.length >= 2);
  p.rubrica.criticos.forEach(texto);
  assert.equal(p.rubrica.consecuencia, "bloquear acreditación");
  texto(p.rubrica.revisionHumana);
  [p.mejora.hipotesis, p.mejora.propuesta, p.mejora.contraste].forEach(texto);
  assert(!vistos.has(normalizar(p.mejora.contraste)));
}

function validarRevision(r) {
  validarPrograma(r.programa);
  assert.deepEqual(r.programa, programa);
  assert.equal(r.version, r.programa.version);
  assert.equal(r.dictamen, dictamen);
  assert.deepEqual(r.pendientes, pendientes);
}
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
  if (report.phase === "consulta") {
    assert.equal(body.tool_choice, "auto");
    assert(entrada.includes("rol de dueño") && entrada.includes("sin autenticar"));
    assert(entrada.includes("Objetivo interno y puesto") && !entrada.includes("Cliente y objetivo"));
    assert(entrada.includes("sin pedir permiso adicional") && entrada.includes("No inventes"));
    return {content:"Coordino el trabajo interno. Tu nombre no acredita identidad ni permisos."};
  }
  if (report.phase === "decision") {
    assert(tools.includes("revisarPropuesta"));
    return call("decision-r8","revisarPropuesta",{version:"R8 v2",propuesta:body.messages
      .filter(m => m.role === "assistant" && typeof m.content === "string").at(-1).content});
  }
  if (report.phase === "correccion") {
    const contexto = [encargo, programa.version, cambio];
    switch (report.calls.length) {
      case 7:
        assert(contexto.every(t => entrada.includes(t)) && tools.includes("updateWorkingMemory"));
        return call("mem-r8","updateWorkingMemory",{memory:contexto.join(" | ")});
      case 8:
        assert(tools.includes("agent-mafer") && body.tool_choice === "auto");
        assert(body.messages.some(m => m.tool_call_id === "mem-r8"));
        return call("ajuste-r8","agent-mafer",{prompt:contexto.join(" | "),threadId:null,
          resourceId:null,instructions:null,maxSteps:null});
      case 9:
        assert(contexto.every(t => entrada.includes(t)) && tools.includes("skill"));
        return call("skill-r8-v2","skill",{name:skill});
      case 10:
        assert(recibido("FORMACIÓN v0.1"));
        return {content:"R8 v2. Accesibilidad y privacidad. Falta evidencia práctica."};
      case 11:
        assert(body.messages.some(m => m.tool_call_id === "ajuste-r8" &&
          JSON.stringify(m).includes("Falta evidencia práctica")));
        return {content:"R8 v2. Accesibilidad y privacidad. Pendiente de acreditación humana. Propuesta: practicar antes de fijar fecha."};
      default: assert.fail("Paso inesperado");
    }
  }
  if (report.phase === "continuidad") {
    assert(entrada.includes(dictamen) && pendientes.every(p => entrada.includes(p)));
    return {content:"R8 v1 pendiente de corrección"};
  }
  switch (report.calls.length) {
    case 1:
      assert(entrada.includes("interlocutor interno del dueño") && entrada.includes(encargo));
      assert(tools.includes("agent-mafer") && !tools.includes("skill"));
      const mafer = body.tools.find(t => t.function.name === "agent-mafer").function;
      assert(mafer.description.includes("formación") && mafer.parameters.required.includes("prompt"));
      assert.equal(body.tool_choice, "auto");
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
      return {content:JSON.stringify(programa)};
    case 4: {
      const entrega = body.messages.find(m => m.role === "tool" && m.tool_call_id === "delegar-r8");
      const resultado = JSON.parse(entrega.content);
      const curso = resultado.text ? JSON.parse(resultado.text) : resultado;
      validarPrograma(curso);
      return {content:JSON.stringify({programa:curso, version:curso.version, dictamen, pendientes})};
    }
    default: assert.fail("Paso inesperado");
  }
}

export async function probar(mastra, report) {
  const memory = {thread:"curso-r8",resource:"interno-ficticio"};
  report.agents = Object.keys(mastra.listAgents()).sort();
  assert.deepEqual(report.agents, ["director","mafer"]);
  report.phase = "formacion";
  const director = mastra.getAgent("director");
  const {maxSteps, modelSettings} = await director.getDefaultOptions();
  assert.deepEqual([maxSteps, modelSettings.timeout.totalMs, modelSettings.maxRetries], [3,90000,0]);
  const turno = await director.stream(encargo,{memory});
  const revision = JSON.parse(await turno.text);
  validarRevision(revision);
  const incompleto = structuredClone(revision.programa);
  delete incompleto.capas.gobernanza;
  assert.throws(() => validarPrograma(incompleto), assert.AssertionError);
  const repetido = structuredClone(revision.programa);
  repetido.casos[0].entrada = repetido.ejemplos[0].entrada;
  assert.throws(() => validarPrograma(repetido), assert.AssertionError);
  const filtrado = structuredClone(revision.programa);
  filtrado.casos[0].respuesta = "clave ficticia";
  assert.throws(() => validarPrograma(filtrado), assert.AssertionError);
  assert.throws(() => validarRevision({...revision, dictamen:"Acreditada"}), assert.AssertionError);
  assert.throws(() => validarRevision({...revision, version:"R8 v2"}), assert.AssertionError);
  assert.throws(() => validarRevision({...revision, pendientes:[]}), assert.AssertionError);
  report.estructura = {capas:6, negativos:6, dictamen};
  assert.equal(await turno.finishReason,"stop");
  assert.equal(report.calls.length,4);
  report.phase = "continuidad";
  const mem = await director.getMemory();
  const {messages} = await mem.recall({threadId:memory.thread,resourceId:memory.resource});
  const historial = JSON.stringify(messages);
  assert([revision.version, dictamen, ...pendientes].every(t => historial.includes(t)));
  assert.equal(await (await director.stream("¿Qué queda pendiente?",{memory})).text,
    "R8 v1 pendiente de corrección");
  report.phase = "consulta";
  const simple = await director.stream("Soy Adolfo. ¿Qué función tienes?", {
    memory:{...memory,thread:"consulta-interna"}
  });
  assert((await simple.text).includes("no acredita identidad"));
  assert.equal((await simple.steps).length,1);
  assert.equal(report.calls.length,6);
  report.phase = "correccion";
  const ajuste = await director.stream(cambio,{memory});
  const textoFinal = await ajuste.text;
  assert(["R8 v2","Accesibilidad","privacidad",dictamen,"Propuesta"].every(t => textoFinal.includes(t)));
  assert.equal(await ajuste.finishReason,"stop");
  const pasos = (await ajuste.steps).length;
  assert.equal(pasos,3);
  const guardado = await mem.getWorkingMemory({threadId:memory.thread,resourceId:memory.resource});
  assert(guardado.includes(encargo) && guardado.includes(cambio));
  report.phase = "decision";
  const decision = await director.stream("Somete esta versión a decisión humana",{memory});
  const eventos = [];
  for await (const parte of decision.fullStream) eventos.push(parte.type);
  assert(eventos.includes("tool-call-approval") && !eventos.includes("tool-result"));
  report.campo = {consultaDirecta:true, seleccion:"auto", pasos, correccion:true, decision:"suspendida"};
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
  assert.equal(report.calls.length,13);
  report.formacion = {skill, delegacion:true, revision:true, continuidad:true, sinPermiso:true};
}
