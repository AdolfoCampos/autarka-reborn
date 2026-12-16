// Demostración del Issue #2. No forma parte de team.mjs.
import { readFileSync, writeSync } from "node:fs";
import { crearEquipo, turnoDirector } from "./team.mjs";

const report = { status:"STOP", phase:"input", turnsInvoked:0, turns:[] };
const ctrl = new AbortController();
process.once("SIGINT", () => ctrl.abort());
const num = n => Number.isFinite(n) && n >= 0 ? n : null;
const usage = u => ({
  inputTokens:num(u?.inputTokens), outputTokens:num(u?.outputTokens), totalTokens:num(u?.totalTokens)
});

try {
  const initial = (process.argv[2] || "").trim().split(/\s+/u);
  const change = (process.argv[3] || "").trim();
  const pair = /^(\p{L}{1,16})=([0-9]{1,2})$/u;
  const tasks = initial.map(s => s.match(pair));
  const edit = change.match(pair);
  if (tasks.length !== 3 || tasks.some(t => !t) || !edit) throw Error();
  const labels = tasks.map(t => t[1].toLowerCase());
  if (new Set(labels).size !== 3 || !labels.includes(edit[1].toLowerCase())) throw Error();
  const values = tasks.map(t => Number(t[2]));
  const target = labels.indexOf(edit[1].toLowerCase());
  const changed = values.map((v,i) => i === target ? Number(edit[2]) : v);
  if (values[target] === changed[target] || new Set(values).size !== 3 ||
      new Set(changed).size !== 3) throw Error();

  const apiKey = readFileSync(0,"utf8");
  if (!/^[!-~]+$/.test(apiKey)) throw Error();
  const safe = value => typeof value === "string"
    ? value.split(apiKey).join("[REDACTADO]")
        .replace(/nvapi-[A-Za-z0-9_-]+/gi,"[REDACTADO]")
        .replace(/[\u0000-\u001f\u007f]/g," ").slice(0,1500)
    : null;
  const textOf = content => typeof content === "string" ? content :
    Array.isArray(content) ? content.filter(p => p?.type === "text")
      .map(p => p.text || "").join(" ") : "";
  const relevant = value => {
    const s = safe(value);
    return s && (labels.some(x => s.toLowerCase().includes(x)) ||
      /prioridad|tareas/i.test(s)) ? s : null;
  };

  report.phase = "setup";
  report.tasks = initial;
  report.change = change;
  const { director } = crearEquipo(apiKey);
  const prompts = [
    "Ordena estas tres tareas ficticias por prioridad numérica ascendente: " + initial.join(", ") + ".",
    "Cambia únicamente la prioridad de " + edit[1] + " a " + edit[2] +
      ". Conserva las otras prioridades y vuelve a ordenar las tareas."
  ];

  for (const [i,prompt] of prompts.entries()) {
    report.phase = "T" + (i+1);
    ctrl.signal.throwIfAborted();
    const turn = { id:report.phase, starts:0, completes:0, delegation:null, mafer:null, director:null };
    report.turns.push(turn);
    report.turnsInvoked++;
    const start = performance.now();

    const result = await turnoDirector(director,"r002-final",prompt,ctrl.signal,{
      onDelegationStart:({primitiveId,prompt,params,messages}) => {
        turn.starts++;
        if (turn.starts !== 1 || primitiveId !== "mafer") return {proceed:false};
        turn.delegation = {
          agent:primitiveId, prompt:safe(prompt),
          instructions:relevant(params?.instructions),
          context:(messages || []).filter(m => m.role === "user" || m.role === "assistant")
            .map(m => ({role:m.role,text:relevant(textOf(m.content))}))
            .filter(m => m.text).slice(-4)
        };
        return {proceed:true};
      },
      onDelegationComplete:({primitiveId,result,success,duration}) => {
        if (primitiveId !== "mafer") return;
        turn.completes++;
        turn.mafer = {success:success===true,text:safe(result?.text),
          durationMs:num(duration),usageSDK:usage(result?.usage)};
      }
    });
    turn.director = {
      text:safe(result.text), durationMs:Math.round(performance.now()-start),
      finishReason:result.finishReason==="stop"?"stop":"OTRO",
      steps:Array.isArray(result.steps)?result.steps.length:null,
      usageSDK:usage(result.usage)
    };
    if (turn.starts !== 1 || turn.completes !== 1 || !turn.mafer?.success ||
        !turn.mafer.text || !turn.director.text || result.finishReason !== "stop" ||
        ctrl.signal.aborted) throw Error();
  }
  report.status = "COMPLETE";
  report.phase = "semantic-review";
} catch {
  process.exitCode = 1;
}
writeSync(3,JSON.stringify(report)+"\n");
