"""Comprobación focal de configuración y stream nativos. Sin tráfico ni clave real."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile

if len(sys.argv) not in (2, 3) or sys.argv[2:] not in ([], ["mafer"]):
    sys.exit("Uso: studio-preflight.py NODE [mafer]")
node = Path(sys.argv[1]).resolve()
root = Path.cwd()
phase = "versiones"
try:
    expected = {"mastra":"1.43.0","@mastra/core":"1.89.0",
                "@mastra/memory":"1.44.0","@mastra/libsql":"1.34.0"}
    installed = {name:json.loads((root/"node_modules"/name/"package.json").read_text())["version"]
                 for name in expected}
    print("SDK:", json.dumps(installed))
    if installed != expected:
        raise RuntimeError("versiones")

    phase = "aislamiento"
    source = (root/"reborn-native/test-demo-brain.py").read_text()
    start = source.index("    # El filtro focal")
    end = source.index("    # Declaraciones", start)
    exec(source[:source.index("def main():")] + source[start:end].replace("\n    ", "\n").lstrip())
    with tempfile.TemporaryDirectory(prefix="autarka-studio-") as tmp:
        env = {"AUTARKA_OFFICE_SANDBOX":"1","HOME":tmp, "PATH":str(node.parent)+":/usr/bin:/bin",
               "MASTRA_TELEMETRY_DISABLED":"1","DO_NOT_TRACK":"1",
               "NVIDIA_API_KEY":"FICTICIA","AUTARKA_OFFICE_DB":str(Path(tmp)/"office.db"),
               "npm_config_offline":"true"}
        phase = "cli"
        cli = subprocess.run([str(node),str(root/"node_modules/mastra/dist/index.js"),
                              "dev","--help"], env=env,
                             capture_output=True,text=True,timeout=35)
        if cli.returncode or not cli.stdout.strip():
            print("CLI_EXIT:", cli.returncode)
            raise RuntimeError("cli")
        print("CLI DEV: PASS")
        print("CLI DIR:", "--dir" in cli.stdout)
        phase = "stream"
        source = r"""
import assert from "node:assert/strict";
const report = {status:"STOP",phase:"config",agents:[],calls:[],error:null};
const objetivo = "Reducir esperas ORQ-84";
let mastra;
const foco = process.argv[1] === "mafer" ? await import("./reborn-native/test-instructora.mjs") : null;
try {
  globalThis.fetch = async (url, options) => {
    const req = new Request(url,options);
    const body = await req.json();
    const flags = {
      destination:req.url === "https://integrate.api.nvidia.com/v1/chat/completions",
      stream:body.stream === true,
      thinkingDisabled:body.chat_template_kwargs?.enable_thinking === false
    };
    report.calls.push(flags);
    if (!flags.destination || !flags.stream || !flags.thinkingDisabled)
      throw new Error("transport");
    const tools = body.tools?.map(t => t.function.name) ?? [];
    report.tokens ??= [];
    report.tokens.push(body.max_tokens ?? body.max_completion_tokens ?? null);
    assert.equal(report.tokens.at(-1), 2048);
    assert(!tools.includes("process_single_item_agent"));
    const input = JSON.stringify(body.messages);
    const call = (id,name,args) => ({tool_calls:[{index:0,id,type:"function",
      function:{name,arguments:JSON.stringify(args)}}]});
    let delta = {content:"FICTICIO"};
    if (report.phase === "director" || report.phase === "mafer") {
      assert(input.includes("Oficina Virtual IA"));
      if (report.phase === "mafer") {
        assert(!input.includes("gestion-prioridades"));
        for (const skill of ["diagnostico-comercial","plan-produccion","revision-calidad","entrega-y-soporte"])
          assert(input.includes(skill));
      }
    }
    if (report.phase === "working" && !report.writeRequested) {
      assert(tools.includes("updateWorkingMemory"));
      report.writeRequested = true;
      delta = call("encargo","updateWorkingMemory",{memory:"# Objetivo: "+objetivo});
    }
    if (report.phase === "missing" && !report.injected) {
      report.injected = true;
      delta = call("ausente","process_single_item_agent",{});
    }
    if (report.phase === "continue") report.context = input.includes(objetivo);
    if (report.phase === "disabled") {
      assert(!tools.includes("skill") && !tools.includes("revisarPropuesta"));
      assert(!input.includes("diagnostico-comercial"));
      report.disabled = (report.disabled ?? 0) + 1;
    }
    if (report.phase === "delegation") {
      if (report.calls.length === 3 && tools.includes("agent-mafer"))
        delta = call("delegar","agent-mafer",{prompt:"Diagnóstico ficticio: "+objetivo,threadId:null,
          resourceId:null,instructions:null,maxSteps:null});
      if (report.calls.length === 4 && tools.includes("skill") && input.includes(objetivo))
        delta = call("cargar","skill",{name:"diagnostico-comercial"});
      if (report.calls.length === 5) report.loaded = body.messages.some(m =>
        m.role === "tool" && JSON.stringify(m).includes("Identifica el proceso prioritario"));
    }
    if (report.phase === "present") delta = {content:"Borrador V1"};
    if (["approve","decline"].includes(report.phase) && tools.includes("revisarPropuesta") &&
        body.messages.some(m => m.role === "assistant" && JSON.stringify(m).includes("Borrador V1")))
      delta = call(report.phase,"revisarPropuesta",{version:"V1",propuesta:"Borrador V1"});
    if (foco) delta = foco.responder({body, tools, call, report});
    const base = {id:"ficticio",object:"chat.completion.chunk",created:1,model:body.model};
    const parts = [
      {...base,choices:[{index:0,delta:{role:"assistant",...delta},finish_reason:null}]},
      {...base,choices:[{index:0,delta:{},finish_reason:delta.tool_calls?"tool_calls":"stop"}],
       usage:{prompt_tokens:5,completion_tokens:1,total_tokens:6}}
    ];
    return new Response(parts.map(p=>"data: "+JSON.stringify(p)+"\n\n").join("")+
      "data: [DONE]\n\n", {headers:{"Content-Type":"text/event-stream"}});
  };
  ({mastra} = await import("./src/mastra/index.ts"));
  report.phase = "storage";
  const storage = mastra.getStorage();
  await storage.init();
  if (foco) await foco.probar(mastra, report);
  else await comprobarStudio();

  async function comprobarStudio() {
  for (const id of ["director","mafer"]) {
    report.phase = id;
    const agent = mastra.getAgent(id);
    if (!agent || !(await agent.getMemory())) throw new Error("agent-memory");
    const {modelSettings, maxSteps} = await agent.getDefaultOptions();
    assert.deepEqual([modelSettings.maxOutputTokens, modelSettings.timeout.totalMs,
      modelSettings.maxRetries, maxSteps], [2048,90000,0,id === "director" ? 3 : 2]);
    const stream = await agent.stream("Di FICTICIO.", {
      memory:{resource:"studio-ficticio",thread:"studio-"+id}
    });
    let answer = "";
    for await (const piece of stream.textStream) answer += piece;
    const finish = await stream.finishReason;
    report.agents.push({id,matched:answer.trim() === "FICTICIO",
      finishReason:["stop","length","tool-calls","error","content-filter","other","unknown"].includes(finish)?finish:"unknown"});
    if (answer.trim() !== "FICTICIO" || finish !== "stop") throw new Error("stream");
  }
  if (report.calls.length !== 2) throw new Error("calls");
  const memory = {resource:"studio-ficticio",thread:"studio-director"};
  const director = mastra.getAgent("director");
  async function consume(stream) {
    const events = [];
    for await (const part of stream.fullStream) events.push(part.type);
    assert(!events.includes("error"));
    return events;
  }
  report.phase = "delegation";
  const events = await consume(await director.stream("Diagnóstico ficticio: "+objetivo, {memory}));
  assert(events.includes("tool-result") && report.loaded);
  report.delegated = true;
  report.phase = "working";
  await consume(await director.stream("Conserva el objetivo del encargo", {memory}));
  assert(report.writeRequested);
  for (const decision of ["approve","decline"]) {
    memory.thread = "studio-" + decision;
    report.phase = "present";
    const draft = await director.stream("Presenta el borrador", {memory});
    assert(!(await consume(draft)).includes("tool-call-approval"));
    assert.equal(await draft.text, "Borrador V1");
    report.phase = decision;
    const pending = await director.stream("Revisar borrador ficticio", {memory});
    assert((await consume(pending)).includes("tool-call-approval"));
    const opts = {runId:pending.runId, toolCallId:decision, memory};
    report.phase = decision + "-resume";
    const resumed = decision === "approve" ? await director.approveToolCall(opts)
                                          : await director.declineToolCall(opts);
    await consume(resumed);
  }
  report.phase = "reopen";
  await storage.close();
  ({mastra} = await import("./src/mastra/index.ts?reopen"));
  await mastra.getStorage().init();
  for (const id of ["director","mafer","approve","decline"]) {
    const mem = await mastra.getAgent(id === "mafer" ? id : "director").getMemory();
    const {messages} = await mem.recall({threadId:"studio-"+id, resourceId:memory.resource});
    const saved = JSON.stringify(messages);
    assert(saved.includes("FICTICIO"));
    if (id === "approve" || id === "decline") {
      assert(saved.includes("Borrador V1"));
      assert.equal(saved.includes("APROBADA EN SANDBOX"), id === "approve");
      if (id === "decline") assert(/declined|rejected|denied/i.test(saved));
    }
    report[id] = "recovered";
  }
  report.phase = "isolation";
  const reopened = mastra.getAgent("director");
  const mem = await reopened.getMemory();
  const read = threadId => mem.getWorkingMemory({threadId,resourceId:memory.resource});
  assert((await read("studio-director"))?.includes(objetivo));
  assert(!(await read("studio-approve"))?.includes(objetivo));
  report.isolated = true;
  memory.thread = "studio-director";
  report.phase = "missing";
  const failed = await reopened.stream("Ensayo offline de herramienta ausente", {memory});
  const eventsAfter = [];
  for await (const part of failed.fullStream) eventsAfter.push(part.type);
  report.synthetic = {steps:(await failed.steps)?.length ?? null,
    error:eventsAfter.includes("error"),toolError:eventsAfter.includes("tool-error"),
    finish:await failed.finishReason};
  report.phase = "continue";
  const next = await reopened.stream("Retoma el objetivo", {memory});
  await consume(next);
  assert(report.injected && report.synthetic.toolError && report.context && await next.finishReason === "stop");
  assert.equal(await next.text,"FICTICIO");
  await mastra.getStorage().close();
  report.phase = "disabled";
  delete process.env.AUTARKA_OFFICE_SANDBOX;
  ({mastra} = await import("./src/mastra/index.ts?disabled"));
  await mastra.getStorage().init();
  await consume(await mastra.getAgent("mafer").stream("Consulta ficticia"));
  await consume(await mastra.getAgent("director").stream("Consulta ficticia"));
  assert.equal(report.disabled, 2);
  }
  report.tokens = [...new Set(report.tokens)];
  report.phase = "complete";
  report.status = "PASS";
} catch(e) {
  report.line = e.stack?.match(/eval1\]:(\d+)/)?.[1];
  report.error = ["Error","TypeError","AbortError","TimeoutError","SyntaxError"].includes(e?.name)?e.name:"unknown";
} finally {
  if (mastra) {
    try { await mastra.getStorage().close(); }
    catch { report.status = "STOP"; report.phase = "close"; }
  }
}
report.calls = report.calls.length;
console.log("STUDIO_RESULT "+JSON.stringify(report));
process.exitCode = report.status === "PASS" ? 0 : 1;
"""
        run = subprocess.run([str(node),"--input-type=module","-e",source,*sys.argv[2:]],
                             env=env,capture_output=True,text=True,timeout=75)
        lines = [x for x in run.stdout.splitlines() if x.startswith("STUDIO_RESULT ")]
        print(lines[-1] if lines else f"STUDIO_RESULT: STOP exit={run.returncode} tokio={'tokio' in run.stderr.lower()}")
        print("INFERENCIAS REALES: 0")
        sys.exit(run.returncode or int(not lines))
except Exception as e:
    print("STOP:", phase, type(e).__name__)
    sys.exit(1)
