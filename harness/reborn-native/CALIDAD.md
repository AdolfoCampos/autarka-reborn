# R-004 · Bloque 03 Calidad y pruebas

`crearEquipoCalidad` abre el archivo LibSQL ya usado por producción. El llamador inicializa y cierra `storage` y usa `turnoCalidad` en el mismo hilo y recurso autorizado. Director recibe el diagnóstico y el plan del historial y los delega junto con la solicitud. El servidor habilita `revision-calidad` con `maferCalidad === true` en un RequestContext nuevo por solicitud. Mafer contrasta los insumos y devuelve un dictamen preliminar para revisión del Director.

El dictamen documenta inconsistencias, evidencias faltantes, pruebas propuestas, pruebas ejecutadas con evidencia y criterios de aceptación. La falta de evidencia implica NO LIBERABLE. La aprobación humana queda pendiente.

## Evidencia offline

El fixture guarda un diagnóstico con dos usuarios autorizados y un plan con tres, cuyo criterio de clasificación carece de evidencia. Cierra LibSQL y abre el mismo archivo con el perfil de calidad. Comprueba ambos insumos en las entradas de Director y Mafer, catálogo denegado por defecto y con permisos de otros perfiles, carga efectiva de la Skill y retorno del dictamen. La respuesta guionada identifica la discrepancia y la evidencia faltante, propone una prueba, marca que ninguna prueba de aceptación está acreditada y concluye NO LIBERABLE. El guion verifica el recorrido entre agentes y la memoria, con la capacidad de juicio del modelo pendiente de evaluación.

## Reproducción WSL y copia del informe

Sustituir el marcador por el SHA de revisión indicado en el PR y situarse en el checkout limpio con el grafo existente. El bloque verifica SHA y huella de Node, aplica el filtro focal de R-003 y copia en UTF-16LE el diagnóstico saneado y el código de salida. La comprobación en el portapapeles real de Windows queda pendiente.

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
result = subprocess.run([node, 'reborn-native/test-calidad.mjs'],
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
