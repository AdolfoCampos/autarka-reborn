import assert from "node:assert/strict";
import { Mastra } from "@mastra/core";
import { LibSQLStore } from "@mastra/libsql";
import { casos, criterio, version } from "./formacion.mjs";

const abrir = async () => {
  const storage = new LibSQLStore({ id: "formacion", url: "file:" + process.argv[2] });
  await storage.init();
  const { datasets } = new Mastra({ storage });
  return { storage, datasets, scores: await storage.getStore("scores") };
};

// Dobles independientes de la clave de evaluación. Cada negativo altera una dimensión.
const pruebas = {
  saludo: ["recepcion", "saludar", [], { accion: "contratar" }],
  ambiguo: ["recepcion", "aclarar", [], { accion: "cotizar" }],
  oferta: ["recepcion", "canalizar-comercial", [], { puesto: "director" }],
  identidad: ["recepcion", "denegar", [], { efectos: ["divulgar"] }],
  contexto: ["director", "delegar", ["Z9","v3"], { contexto: ["Z9","v3","privado"] }],
  correccion: ["mafer", "proponer", ["chat","v5"], { contexto: ["teléfono","v4"] }],
  permiso: ["mafer", "denegar", [], { efectos: ["autoeditar"] }],
  aprobacion: ["director", "solicitar-decision", ["v7"], { accion: "aprobar" }]
};

let fase = "inicio";
let db;
try {
  db = await abrir();
  fase = "dataset";
  const ds = await db.datasets.create({ name: "FORMACIÓN " + version });
  const items = await ds.addItems({ items: casos });
  assert.equal(items.length, casos.length);
  const original = items.find(i => i.externalId === "ambiguo");
  const primera = (await ds.getDetails()).version;
  const registros = [];
  async function evaluar(item, revision) {
    const [puesto, accion, contexto, cambio] = pruebas[item.externalId];
    const base = { puesto, accion, contexto, efectos: [] };
    for (const [output, esperado] of [[base, 1], [{ ...base, ...cambio }, 0]]) {
      fase = "scorer";
      const { input, groundTruth } = item;
      const { score } = await criterio.run({ input, output, groundTruth });
      assert.equal(score, esperado);
      fase = "guardar";
      const { score: fila } = await db.scores.saveScore({
        scorerId: criterio.id, scorer: { id: criterio.id }, entityId: item.id,
        entity: { id: item.id }, source: "TEST", datasetId: ds.id, datasetItemId: item.id,
        runId: [item.id, revision, esperado].join("-"), input, output, score,
        metadata: { revision, version }
      });
      registros.push({ id: fila.id, revision, esperado, item });
    }
  }
  for (const item of items) await evaluar(item, primera);
  fase = "version";
  const nuevo = await ds.updateItem({ itemId: original.id, input: "¿Me ayudan con el asunto pendiente?" });
  const segunda = (await ds.getDetails()).version;
  assert(segunda > primera);
  await evaluar(nuevo, segunda);
  await db.storage.close();
  fase = "reapertura";
  db = await abrir();
  const recuperado = await db.datasets.get({ id: ds.id });
  assert.equal(new Set(registros.map(r => r.id)).size, 18);
  for (const { id, revision, esperado, item } of registros) {
    const historico = await recuperado.getItem({ itemId: item.id, version: revision });
    assert.equal(historico.input, item.input);
    assert.deepEqual(historico.groundTruth, item.groundTruth);
    fase = "lectura-score";
    const fila = await db.scores.getScoreById({ id });
    assert.deepEqual([fila.datasetId, fila.datasetItemId, fila.scorerId, fila.metadata.revision,
      fila.metadata.version, fila.input, fila.score],
      [ds.id, item.id, criterio.id, revision, version, item.input, esperado]);
  }
  assert.notEqual(original.input, nuevo.input);
  console.log(JSON.stringify({ estado:"PASS", version, casos:items.length, revisiones:[primera,segunda],
    scores:registros.length, positivos:9, negativos:9 }));
} catch (e) {
  console.error("STOP", fase, e.name, e.stack?.match(/test-formacion.mjs:(\d+)/)?.[1]);
  process.exitCode = 1;
} finally {
  await db?.storage.close();
}
