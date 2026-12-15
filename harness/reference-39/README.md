# R-001.6 · Referencia nativa offline

[Issue #39](https://github.com/AdolfoCampos/autarka-reborn/issues/39#issuecomment-7748739215) · [D-010](../../docs/DECISIONS.md#d-010--fidelidad-nativa-y-desarrollo-progresivo-office)

`offline.ts` usa un Agent sin memoria ni herramientas. Vive aquí para heredar el ámbito ESM de `harness/package.json` y resolver su único `node_modules`. No importa el Harness. No hay modo externo ni lectura de claves. El literal `offline` sustituye cualquier credencial en la configuración.

## Contrato comprobado

Manifiesto, lock y paquete instalado coinciden en `@mastra/core` 1.89.0. Referencias públicas de [modelos](https://mastra.ai/models), [Agent.generate](https://mastra.ai/reference/agents/generate) y [NVIDIA](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/apireference). Para reproducir el cotejo de versión, consultar en `node_modules/@mastra/core/dist/`

- `provider-registry-*.js` registra `nvidia`, la base `https://integrate.api.nvidia.com/v1` y `nvidia/nemotron-3.5-lightning-30b-a3b`. El modelo oficial de Mastra resuelve `api: 'chat'` a `nvidia.chat` para Chat Completions, sin URL personalizada. Ver `llm/model/{shared.types,router}.d.ts` y `llm-*.js` (ruta `/chat/completions`).
- `docs/references/reference-agents-generate.md` y `agent/agent.d.ts` documentan `generate`. Se eligieron un paso, cero reintentos, 64 tokens máximos de salida para una palabra y 30 s totales. El vencimiento cancela localmente la ejecución. El SDK admite además `abortSignal`. La cancelación remota queda sin verificar.
- `test-utils/llm-mock.d.ts` exporta `MastraLanguageModelV2Mock`. Tras resolver la ruta, la prueba sustituye en esa instancia las dos operaciones del modelo por el doble oficial. El texto y los tokens se inyectan en el doble. Se comprueba la entrega por `Agent.generate`, sin probar serialización HTTP ni respuesta alojada.

## Reproducción desde la raíz del repositorio

Linux con Node 24.22.3, TypeScript 6.0.3 y grafo existente. Se carga únicamente el preámbulo de `check.py` para aplicar `restrict()` antes de compilar y ejecutar. Su prueba negativa exige la denegación de socketpair y sockets IPv4, IPv6 y Unix. El proceso de Node recibe un entorno temporal sin credenciales. La prueba también intercepta fetch y exige cero llamadas.

```bash
cd harness
python3 -B - <<'PY'
from pathlib import Path
import os, subprocess, sys, tempfile, shutil
sys.argv=['check.py','--transport-check']
prelude, marker, _ = Path('check.py').read_text().partition('if transport:\n    from supervisor import launch')
if not marker: sys.exit('STOP: revisar check.py')
exec(prelude)
assert transport
restrict()
node=shutil.which('node')
with tempfile.TemporaryDirectory() as home:
    env=dict(HOME=home,MASTRA_TELEMETRY_DISABLED='1',DO_NOT_TRACK='1',NODE_ENV='test')
    def run(*args):
        subprocess.run([node,*args],env=env,check=True,timeout=45,stdin=subprocess.DEVNULL)
    run('node_modules/typescript/bin/tsc','--noEmit','--strict','--skipLibCheck','--target','ES2023','--module','NodeNext','--types','node','reference-39/offline.ts')
    print('PASS tsc strict y seccomp (sockets denegados)', flush=True)
    run('reference-39/offline.ts')
PY
```

Resultado observado en Cloud con el doble oficial, una llamada, cero herramientas, cero fetch y texto `uno`. Uso sintético de 5 tokens de entrada, 1 de salida y 6 totales. Razonamiento, uso y coste reales desconocidos. El límite de salida se comprobó en las opciones recibidas por el doble. No se provocaron vencimientos ni fallos del proveedor.

## Sesión futura pendiente de autorización

Falta autorización específica del fundador para una clave temporal NVIDIA Developer y una única interacción externa supervisada desde WSL local. Este ejemplo carece de esa vía. Mantener cerrados los tres permisos de #20.

1. Confirmar Developer gratuito, disponibilidad, cuota y ausencia de cargos bajo el presupuesto incremental de $0 MXN. Registrar la evidencia económica accesible antes y después. Ante dudas de coste, privacidad o contención, detenerse.
2. Usar usuario ordinario aislado, entorno limpio sin datos de clientes, otros secretos ni herramientas, y salida limitada al destino NVIDIA indicado por HTTPS. Introducir la clave sin eco en memoria local, fuera de argumentos, archivos y registros. Revocarla inmediatamente incluso ante fallo.
3. Con el mismo modelo, enviar solo «Escribe uno.» una vez con los límites anteriores, sin fallback ni reenvío. Supervisar y cancelar ante anomalía. Acreditar únicamente el texto real recibido por Mastra y registrar uso disponible, duración y estado. Si falta texto, vence el plazo o hay error, detenerse y elevar a EXECUTION. Las métricas ausentes quedan desconocidas. La prueba funcional no acredita seguridad, economía ni producción.
