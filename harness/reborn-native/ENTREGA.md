# R-004 · Bloque 04 Entrega y soporte

`crearEquipoEntrega` abre el archivo LibSQL que contiene los insumos de los bloques anteriores. El llamador inicializa y cierra `storage` y usa `turnoEntrega` con el hilo y recurso autorizados. Director recibe diagnóstico, plan y dictamen de la memoria nativa y los delega a Mafer. El servidor concede `maferEntrega === true` en un RequestContext nuevo por solicitud. Los permisos de las competencias anteriores mantienen este catálogo vacío.

El expediente preliminar incluye guía de uso, pendientes, responsables y canal propuesto de incidencias. El procedimiento documenta registro, impacto, seguimiento y escalamiento humano. Ante NO LIBERABLE, evidencias insuficientes o aprobación ausente, el expediente queda como BORRADOR BLOQUEADO y enumera acciones correctivas. La competencia se limita a preparar documentación.

## Evidencia offline

El fixture siembra diagnóstico, plan y dictamen sintéticos mediante la memoria del perfil de calidad. Cierra LibSQL y vuelve a abrir el mismo archivo con el perfil de entrega. Comprueba los tres insumos y la solicitud en las entradas del Director y Mafer. Verifica denegación por defecto y con permisos de otros perfiles, carga de la Skill mediante la herramienta nativa y regreso del expediente al Director.

El expediente guionado conserva el bloqueo por el dictamen, el exceso de un acceso y la verificación de clasificación pendiente. INC-001 queda abierta, con registro interno propuesto, Mafer a cargo de documentar el hallazgo, Director a cargo de escalarlo y cierre condicionado a verificación humana. El resultado acredita el recorrido offline del SDK. El juicio del modelo, la aplicación de controles de liberación y la entrega efectiva quedan fuera de la prueba.

## Reproducción WSL y copia del informe

Sustituir el marcador por el SHA revisado indicado en el PR. El bloque comprueba el checkout limpio y la huella de Node, aplica el filtro focal de R-003 y copia diagnóstico saneado y código de salida en UTF-16LE. La comprobación del portapapeles real de Windows queda pendiente.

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
result = subprocess.run([node, 'reborn-native/test-entrega.mjs'],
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
