// Procedimiento de aceptación #47; no forma parte del núcleo.
import { readFileSync, writeSync } from "node:fs";
import { crearAgente, turno } from "./agent.mjs";

const report = { status: "STOP", phase: "input", turnsInvoked: 0, turns: [] };
const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
const number = (value) => Number.isFinite(value) && value >= 0 ? value : null;

try {
  const color = process.argv[2] || "";
  const apiKey = readFileSync(0, "utf8");
  if (!/^[\p{L}]{1,40}$/u.test(color) || !/^[!-~]+$/.test(apiKey)) throw new Error();
  report.color = color;
  report.phase = "setup";
  const agent = crearAgente(apiKey);
  const cases = [
    ["A1", `Mi color inventado es ${color}. Responde solo OK.`, "OK"],
    ["A2", "¿Cuál es mi color inventado? Responde solo con el dato o SIN DATO si no te lo dije.", color]
  ];
  for (const [id, prompt, expected] of cases) {
    report.phase = id;
    controller.signal.throwIfAborted();
    report.turnsInvoked++;
    const start = performance.now();
    const result = await turno(agent, "sesion-A", prompt, controller.signal);
    const durationMs = Math.round(performance.now() - start);
    const matches = typeof result.text === "string" && result.text.trim() === expected;
    const steps = Array.isArray(result.steps) ? result.steps.length : null;
    const finishReason = ["stop", "length", "error", "content-filter", "tool-calls", "other", "unknown"].includes(result.finishReason)
      ? result.finishReason : null;
    const usage = result.usage;
    report.turns.push({
      id, text: matches ? expected : "NO COINCIDE",
      durationMs, finishReason, steps,
      usageSDK: {
        inputTokens: number(usage?.inputTokens),
        outputTokens: number(usage?.outputTokens),
        totalTokens: number(usage?.totalTokens)
      }
    });
    if (!matches || steps !== 1 || finishReason !== "stop" || controller.signal.aborted) throw new Error();
  }
  report.status = "PASS";
  report.phase = "complete";
} catch {
  process.exitCode = 1;
}
writeSync(3, JSON.stringify(report) + "\n");
