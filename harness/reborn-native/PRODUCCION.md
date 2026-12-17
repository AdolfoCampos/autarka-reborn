# R-004 · Bloque 02 Producción

El perfil de producción conserva el equipo Director–Mafer, el turno nativo y la memoria LibSQL de los bloques previos. Abrir con `crearEquipoProduccion` el archivo comercial ya existente y usar `turnoProduccion` con el mismo hilo y recurso autorizado de la referencia. El llamador inicializa y cierra `storage`. La memoria nativa aporta el diagnóstico del historial al Director para que lo delegue junto con la nueva solicitud.

El servidor habilita `plan-produccion` con `maferProduccion === true` en un nuevo `RequestContext` por solicitud. Los permisos comercial y de prioridades carecen de efecto sobre este perfil. El plan identifica roles, competencias, fuentes, configuración, pruebas, criterios de entrega, dependencias y decisiones humanas. Su alcance es preliminar.

## Resultado offline

El fixture guardó un diagnóstico ficticio mediante el perfil comercial, cerró LibSQL y abrió el mismo archivo con el perfil de producción. Verificó diagnóstico y solicitud en las entradas del Director y Mafer, catálogo permitido y denegado, instrucciones de la Skill en el resultado de herramienta y retorno del plan al Director. Observó cuatro solicitudes simuladas, una delegación completada, Skill cargada y dos pasos del Director con motivo stop. El plan guionado remite a cotizaciones, dos usuarios y canal por confirmar. La calidad del plan de un modelo y el aprovisionamiento quedan fuera del fixture.

## Reproducción WSL con el grafo instalado

El bloque verifica el Node fijado, reutiliza el filtro de R-003 y copia la señal saneada y el código de salida en UTF-16LE. La integración del portapapeles Windows queda pendiente de comprobar en WSL.

```bash
(
  set -o pipefail
  cd /home/adolfo/autarka-reborn/harness || exit 1
  node_r004="$HOME/.local/opt/node-v24.22.3-linux-x64/bin/node"
  rc=0
  if printf '%s  %s\n' a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01 "$node_r004" | sha256sum --check --status; then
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
result = subprocess.run([node, 'reborn-native/test-produccion.mjs'],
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
