# R-004 · Ensayo integral offline

Una solicitud ficticia sobre clasificación de cotizaciones inicia el turno comercial. Los otros tres prompts solo solicitan pasar a la etapa siguiente. Cada turno usa un equipo nuevo y un RequestContext autorizado para su Skill. El mismo hilo y recurso se conservan en LibSQL, con cierre y reapertura entre etapas. Mastra guarda las respuestas del Director durante generate. El ensayo comprueba cada escritura mediante recall y verifica la recuperación y las entradas del siguiente Director y Mafer. El doble de transporte solo incluye en la delegación los resultados previos que aparecieron en la petición real del SDK.

| Etapa | Resultados de turnos anteriores recuperados y presentes en ambos agentes |
|---|---|
| Comercial | Solicitud inicial |
| Producción | Diagnóstico comercial |
| Calidad | Diagnóstico y plan |
| Entrega | Diagnóstico, plan y dictamen |

PASS con cuatro turnos, 16 solicitudes simuladas, cuatro delegaciones completadas y cuatro Skills cargadas. Cada Director terminó en dos pasos con motivo stop. La solicitud inicial siguió visible al Director hasta entrega y lastMessages 6 fue suficiente para este recorrido. El expediente guionado conserva NO LIBERABLE e INC-001 abierta. El fixture decide la secuencia y guiona las respuestas del modelo. La autonomía, el juicio y la liberación efectiva quedan pendientes de evaluación.

Durante el desarrollo, reutilizar los IDs ficticios de llamadas de herramienta entre turnos hizo fallar la aserción del retorno de Mafer en producción. Con IDs distintos por etapa se completó el recorrido. El cambio se limita al transporte de prueba.

## Reproducción WSL y copia del informe

Sustituir el marcador por el SHA revisado del PR. El bloque comprueba el checkout limpio y el pin de Node, reutiliza el filtro de red de R-003 y copia el informe saneado y el código de salida en UTF-16LE. Se verificaron la sintaxis y el cuerpo de prueba en Cloud. Queda pendiente la comprobación del portapapeles real en Windows.

```bash
(
  set -o pipefail
  cd /home/adolfo/autarka-reborn/harness || exit 1
  node_r004="$HOME/.local/opt/node-v24.22.3-linux-x64/bin/node"
  sha_r004='SUSTITUIR_POR_SHA_REVISADO'
  rc=0
  if [[ ! $sha_r004 =~ ^[0-9a-f]{40}$ ]] ||
     [[ $(git rev-parse HEAD) != "$sha_r004" || -n $(git status --porcelain) ]]; then
    report='STOP: checkout distinto del SHA revisado o con cambios'
    rc=1
  elif printf '%s  %s\n' a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01 "$node_r004" | sha256sum --check --status; then
    report=$(
python3 -B - "$node_r004" <<'PY'
from pathlib import Path
import subprocess
import sys

node = sys.argv[1]
source = Path('reborn-native/test-demo-brain.py').read_text()
start = source.index('    # El filtro focal')
end = source.index('    # Declaraciones', start)
exec(source[:source.index('def main():')] + source[start:end].replace('\n    ', '\n').lstrip())
result = subprocess.run([node, 'reborn-native/test-integral.mjs'],
                        env={'MASTRA_TELEMETRY_DISABLED': '1', 'DO_NOT_TRACK': '1'},
                        capture_output=True, text=True, timeout=45)
lines = result.stdout.splitlines()
if len(lines) == 1 and lines[0].startswith('{"estado":'):
    print(lines[0])
else:
    print('STOP: informe no disponible')
sys.exit(result.returncode or int(len(lines) != 1 or not lines[0].startswith('{"estado":"PASS",')))
PY
    ) 2>/dev/null || rc=$?
  else
    report='STOP: pin de Node'
    rc=1
  fi
  printf '%s\nexit=%d\n' "${report:-STOP: informe no disponible}" "$rc" |
    tee /dev/tty | iconv -f UTF-8 -t UTF-16LE | /mnt/c/Windows/System32/clip.exe ||
    { echo 'Copia no confirmada' >&2; exit 1; }
  exit "$rc"
)
```
