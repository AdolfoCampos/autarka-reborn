// Tres procesos bajo seccomp, misma base temporal. Solo la fase inicial
// crea permisos ficticios y falla si el esquema ya existe.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { fixture, modelId, OfflineTrial, target } from './admission.js'

const db = new DatabaseSync(join(process.env.HOME!, 'trial.sqlite'))
const phase = process.argv[2]
const state = (id: string) => db.prepare('SELECT state, reserved FROM trials WHERE id=?').get(id)
const request = {
  method: 'POST',
  headers: { authorization: 'Bearer ' + fixture, 'content-type': 'application/json' },
  body: JSON.stringify({ model: modelId, stream: true, max_tokens: 512,
    messages: [{ role: 'system', content: 'test' }, { role: 'user', content: 'uno' }] }),
}

let deliveries = 0
async function attempt(id: string) {
  const test = new OfflineTrial(async () => {
    deliveries++
    if (phase === 'crash') process.exit(23)
    await new Promise<void>(resolve => setImmediate(resolve))
    throw new Error('desconexión')
  }, () => 400, 3072, { permit: { db, id } })
  test.authorizeTurn('uno')
  await assert.rejects(test.fetch(target, request), /STOP/)
}

if (phase === 'seed') {
  db.exec(`CREATE TABLE trials(id TEXT PRIMARY KEY, state TEXT NOT NULL, reserved INTEGER NOT NULL) STRICT;
    INSERT INTO trials VALUES ('native','ready',0), ('error','ready',0), ('crash','ready',0)`)
  // Ambos inicios se solapan antes de que se procese el rechazo del primero.
  await Promise.all([attempt('error'), attempt('error')])
  assert.equal(deliveries, 1)
  assert.equal(state('error')?.state, 'closed')
  assert.equal(state('error')?.reserved, 1536)
  console.log(process.version, 'SQLite', db.prepare('SELECT sqlite_version() AS v').get()?.v)
} else if (phase === 'crash') {
  await attempt('crash')
  assert.fail('Se esperaba salida abrupta tras la reserva')
} else {
  assert.equal(phase, 'restart')
  for (const id of ['error', 'crash', 'native', 'ausente']) await attempt(id)
  assert.equal(deliveries, 0)
  assert.equal(state('crash')?.state, 'spent')
  assert.equal(state('crash')?.reserved, 1536)
  assert.equal(state('native')?.state, 'closed')
  assert.equal(state('native')?.reserved, 3072)
  assert.equal(state('error')?.reserved, 1536)
  console.log('Reinicio: cero reenvíos tras cierre, fallo o salida abrupta. Reservas conservadas.')
}
db.close()
