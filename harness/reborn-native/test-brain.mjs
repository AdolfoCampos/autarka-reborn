import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crearEquipoLocal } from "./brain.mjs";
import { crearEquipo } from "./team.mjs";

const threadId = "aurora";
const resourceId = "usuario-ficticio";
const text = "Aurora tiene prioridad 2.";

async function proceso(modo, archivo) {
  const { director, mafer, storage } = crearEquipoLocal("offline", archivo);
  try {
    await storage.init();
    assert.equal((await director.listAgents()).mafer, mafer);
    const memory = await director.getMemory();
    if (modo === "guardar") {
      await memory.createThread({ threadId, resourceId });
      await memory.saveMessages({ messages: [{
        id: "tarea", threadId, resourceId, role: "user", createdAt: new Date(),
        content: { format: 2, parts: [{ type: "text", text }] }
      }] });
    } else {
      const { messages } = await memory.recall({ threadId, resourceId });
      assert.equal(messages.length, 1);
      assert.equal(messages[0].content.parts[0].text, text);
      const temporal = await crearEquipo("offline").director.getMemory();
      assert.equal(await temporal.getThreadById({ threadId }), null);
    }
  } finally {
    await storage.close();
  }
}

if (process.argv[2]) {
  await proceso(process.argv[2], process.argv[3]);
} else {
  const dir = mkdtempSync(join(tmpdir(), "brain-"));
  try {
    for (const modo of ["guardar", "leer"]) {
      execFileSync(process.execPath, [import.meta.filename, modo, join(dir, "brain.db")], {
        env: { HOME: dir, MASTRA_TELEMETRY_DISABLED: "1", DO_NOT_TRACK: "1" },
        stdio: ["ignore", "ignore", "inherit"],
        timeout: 15000
      });
    }
    console.log("PASS Director + Mafer | LibSQL entre procesos | RAM aislada");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
