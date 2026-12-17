"""Comprobación focal de configuración y stream nativos. Sin tráfico ni clave real."""
from pathlib import Path
import json
import os
import subprocess
import sys
import tempfile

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
    sys.argv = ["check.py", "--transport-check"]
    prelude, marker, _ = (root/"check.py").read_text().partition(
        "if transport:\n    from supervisor import launch")
    if not marker:
        raise RuntimeError("filtro")
    exec(prelude)
    restrict()
    print("RED: BLOQUEADA")

    with tempfile.TemporaryDirectory(prefix="autarka-studio-") as tmp:
        env = {"HOME":tmp, "PATH":str(node.parent)+":/usr/bin:/bin",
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
const report = {status:"STOP",phase:"config",agents:[],calls:[],error:null};
let mastra;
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
    const base = {id:"ficticio",object:"chat.completion.chunk",created:1,model:body.model};
    const parts = [
      {...base,choices:[{index:0,delta:{role:"assistant",content:"FICTICIO"},finish_reason:null}]},
      {...base,choices:[{index:0,delta:{},finish_reason:"stop"}],
       usage:{prompt_tokens:5,completion_tokens:1,total_tokens:6}}
    ];
    return new Response(parts.map(p=>"data: "+JSON.stringify(p)+"\n\n").join("")+
      "data: [DONE]\n\n", {headers:{"Content-Type":"text/event-stream"}});
  };
  ({mastra} = await import("./src/mastra/index.ts"));
  report.phase = "storage";
  const storage = mastra.getStorage();
  await storage.init();
  for (const id of ["director","mafer"]) {
    report.phase = id;
    const agent = mastra.getAgent(id);
    if (!agent || !(await agent.getMemory())) throw new Error("agent-memory");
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
  report.phase = "complete";
  report.status = "PASS";
} catch(e) {
  report.error = ["Error","TypeError","AbortError","TimeoutError","SyntaxError"].includes(e?.name)?e.name:"unknown";
} finally {
  if (mastra) {
    try { await mastra.getStorage().close(); }
    catch { report.status = "STOP"; report.phase = "close"; }
  }
}
console.log("STUDIO_RESULT "+JSON.stringify(report));
process.exitCode = report.status === "PASS" ? 0 : 1;
"""
        run = subprocess.run([str(node),"--input-type=module","-e",source],
                             env=env,capture_output=True,text=True,timeout=75)
        lines = [x for x in run.stdout.splitlines() if x.startswith("STUDIO_RESULT ")]
        print(lines[-1] if lines else "STUDIO_RESULT: NO DISPONIBLE")
        print("INFERENCIAS REALES: 0")
        sys.exit(run.returncode or int(not lines))
except Exception as e:
    print("STOP:", phase, type(e).__name__)
    sys.exit(1)
