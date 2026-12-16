import assert from "node:assert/strict";
import { RequestContext } from "@mastra/core/request-context";

const nombre = "gestion-prioridades";
const instruccion = "Comprueba cada par tarea-prioridad contra el último ajuste.";
let llamadas = 0;
globalThis.fetch = async (url, options) => {
  assert.equal(String(url), "https://integrate.api.nvidia.com/v1/chat/completions");
  const { messages, tool_choice } = JSON.parse(options.body);
  let message;
  let finish_reason;
  if (++llamadas === 1) {
    assert.equal(tool_choice.function.name, "skill");
    assert.ok(JSON.stringify(messages).includes(nombre));
    assert.ok(!JSON.stringify(messages).includes(instruccion));
    message = { role: "assistant", content: null, tool_calls: [{
      id: "c1", type: "function", function: { name: "skill", arguments: JSON.stringify({ name: nombre }) }
    }] };
    finish_reason = "tool_calls";
  } else {
    assert.equal(llamadas, 2);
    assert.ok(messages.some(m => m.role === "tool" && m.tool_call_id === "c1" && JSON.stringify(m.content).includes(instruccion)));
    message = { role: "assistant", content: "Aurora 2" };
    finish_reason = "stop";
  }
  return Response.json({ choices: [{ index: 0, message, finish_reason }] });
};
const { crearEquipo } = await import("./team.mjs");
const { mafer } = crearEquipo("offline");
assert.deepEqual(await mafer.listSkills(), []);
const requestContext = new RequestContext();
requestContext.set("maferPrioridades", true);
const result = await mafer.generate("Ordena Aurora 2.", { requestContext });
assert.equal(result.text, "Aurora 2");
assert.equal(llamadas, 2);
console.log("PASS Mafer | catálogo restringido | instrucciones cargadas por skill");
