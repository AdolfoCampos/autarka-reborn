// Fixture exclusivo de diagnóstico. Se ejecuta con red bloqueada y BD sintética.
const [archivo, escenario] = process.argv.slice(2);
const controller = new AbortController();
const trace = [];
let fixtureError = null;
const check = (ok, label) => {
  if (!ok) {
    fixtureError ??= label;
    throw new Error("fixture");
  }
};
const text = "Aurora 2, Luna 3";
const synth = (b, message, finish_reason) => Response.json({
  id: "OFFLINE", object: "chat.completion", created: 1, model: b.model,
  choices: [{ index: 0, message, finish_reason }],
  usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
});
const tool = (id, name, args) => ({
  role: "assistant", content: null, tool_calls: [{
    id, type: "function", function: { name, arguments: JSON.stringify(args) }
  }]
});

globalThis.fetch = async (url, options) => {
  const req = new Request(url, options);
  const b = await req.json();
  const choice = b.tool_choice?.function?.name ?? b.tool_choice;
  const tools = (b.tools ?? []).map(t => t.function?.name);
  const entry = {
    expectedDestination: req.url === "https://integrate.api.nvidia.com/v1/chat/completions" && req.method === "POST",
    streamFalse: b.stream === false,
    thinkingDisabled: b.chat_template_kwargs?.enable_thinking === false,
    choice: ["agent-mafer", "skill", "none"].includes(choice) ? choice : "unknown",
    tokens: Number.isInteger(b.max_tokens) ? b.max_tokens : null
  };
  const n = trace.push(entry);
  check(entry.expectedDestination && entry.streamFalse && entry.thinkingDisabled, "provider");
  if (n === 1) {
    entry.memoryInModelInput = JSON.stringify(b.messages).includes("Aurora tiene prioridad 2.");
    entry.newTaskInModelInput = JSON.stringify(b.messages).includes("Luna con prioridad 3");
    check(entry.memoryInModelInput && entry.newTaskInModelInput, "memory-input");
    check(choice === "agent-mafer" && tools.includes("agent-mafer") && b.max_tokens === 256, "director-tool");
    if (escenario === "empty") return synth(b, {role:"assistant", content:""}, "length");
    if (escenario === "http") return Response.json({error:{message:"ficticio",type:"rate_limit_error",code:"rate_limit_exceeded"}}, {status:429});
    if (escenario === "abort") {
      controller.abort();
      throw new DOMException("offline", "AbortError");
    }
    check(escenario === "integrated", "scenario");
    return synth(b, tool("c1", "agent-mafer", {
      prompt:"Ordena Aurora prioridad 2 y Luna prioridad 3.",
      threadId:null, resourceId:null, instructions:null, maxSteps:null
    }), "tool_calls");
  }
  check(escenario === "integrated", "unexpected-call");
  if (n === 2) {
    entry.catalog = JSON.stringify(b.messages).includes("gestion-prioridades");
    check(choice === "skill" && tools.includes("skill") && entry.catalog && b.max_tokens === 64, "mafer-tool");
    return synth(b, tool("c2", "skill", {name:"gestion-prioridades"}), "tool_calls");
  }
  if (n === 3) {
    entry.skillReturn = b.messages.some(m => m.role === "tool" && JSON.stringify(m.content).includes("Comprueba cada par tarea-prioridad"));
    check(choice === "none" && entry.skillReturn && b.max_tokens === 64, "skill-return");
    return synth(b, {role:"assistant", content:text}, "stop");
  }
  if (n === 4) {
    entry.maferReturn = b.messages.some(m => m.role === "tool" && JSON.stringify(m.content).includes(text));
    check(choice === "none" && entry.maferReturn && b.max_tokens === 256, "mafer-return");
    return synth(b, {role:"assistant", content:text}, "stop");
  }
  check(false, "extra-call");
};

try {
  const { demostrarTrasReinicio } = await import("./demo-brain.mjs");
  const result = await demostrarTrasReinicio("offline", archivo, escenario === "abort" ? controller.signal : undefined);
  const d = result.diagnostico;
  const common = !fixtureError && d.fase === "generate";
  const pass = common && (
    escenario === "integrated"
      ? trace.length === 4 && result.delegaciones === 1 && d.delegacionesCompletadas === 1 &&
        result.cargada && result.texto === text && d.estado === "resolved-text" &&
        d.finishReason === "stop" && d.steps === 2
      : trace.length === 1 && result.delegaciones === 0 && !result.texto.trim() &&
        (escenario === "empty" ? d.estado === "resolved-empty" && d.finishReason === "length"
          : escenario === "abort" ? d.interrumpida
          : escenario === "http" && (d.estado === "exception" || d.finishReason === "error" || d.error !== null))
  );
  console.log("R003_FIXTURE " + JSON.stringify({
    escenario, status:pass?"PASS":"STOP", fixtureError, trace, delegaciones:result.delegaciones,
    skillCargada:result.cargada, textoPresente:Boolean(result.texto.trim()), diagnostico:d
  }));
  if (!pass) process.exitCode = 1;
} catch {
  console.log("R003_FIXTURE " + JSON.stringify({escenario,status:"STOP",fixtureError,trace,fase:"runner"}));
  process.exitCode = 1;
}
