# R-004 · Primer ciclo comercial

El Director delega la solicitud y el contexto a Mafer, revisa el diagnóstico y prepara una propuesta preliminar. La propuesta distingue hechos, supuestos y pendientes. Los compromisos quedan sujetos a aprobación humana.

`crearEquipoComercial(apiKey, archivo)` usa el equipo nativo y su memoria del Director sobre LibSQL. El llamador inicializa y cierra `storage`. `turnoComercial` usa el mismo turno de delegación de R-002. El servidor fija `maferComercial` en RequestContext solo tras autorizar la competencia. El catálogo comercial queda vacío por defecto. La Skill `diagnostico-comercial` tiene instrucciones propias y la gestión de prioridades sigue en el perfil de tareas. El archivo de prueba usa datos ficticios y elimina su base temporal al terminar.

## Evidencia offline

En el fixture, LibSQL aporta el dato de dos usuarios al Director. Se observa el contexto y la solicitud en Mafer, la llamada a `skill`, las instrucciones cargadas y el retorno del diagnóstico a Director. El cierre sintético contiene hechos, supuestos, pendientes y aprobación humana. Se conserva evidencia saneada de llamadas, delegación completada, Skill cargada, pasos y motivo de finalización. El transporte devuelve respuestas guionadas. La calidad de una propuesta generada por el modelo sigue pendiente de evaluación.

Desde la raíz, con Node 24.22.3 y el grafo existente, se reutiliza el filtro focal de R-003 y se ejecuta la prueba integrada y la regresión de prioridades afectada.

```bash
cd harness
python3 -B - <<'PY'
from pathlib import Path
import shutil, subprocess
source = Path('reborn-native/test-demo-brain.py').read_text()
start = source.index('    # El filtro focal')
end = source.index('    # Declaraciones', start)
exec(source[:source.index('def main():')] + source[start:end].replace('\n    ', '\n').lstrip())
node = shutil.which('node')
for test in ('test-comercial.mjs', 'test-skill.mjs'):
    subprocess.run([node, 'reborn-native/' + test],
                   env={'MASTRA_TELEMETRY_DISABLED':'1','DO_NOT_TRACK':'1'},
                   check=True, timeout=45)
PY
```
