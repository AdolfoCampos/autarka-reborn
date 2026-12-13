# R-001.1 · Línea base de transición

[Encargo #9](https://github.com/AdolfoCampos/autarka-reborn/issues/9) · [Etapa #1](https://github.com/AdolfoCampos/autarka-reborn/issues/1) · 13 de diciembre de 2026

## Inventario inspeccionado

El checkout inicial de CODEX estaba limpio en la rama `work`, commit `733340c703439ffd1433c21bbb4d3c960ff70ce7`. Los cuatro archivos versionados eran:

| Archivo | Contenido al inicio |
|---|---|
| [README.md](../README.md) | Identificación del proyecto |
| [SOURCES.md](SOURCES.md) | Índice oficial y referencias históricas |
| [DECISIONS.md](DECISIONS.md) | Decisiones y ratificación vigente D-001–D-008 |
| [CONTINUITY.md](CONTINUITY.md) | Responsabilidades, ciclo de entrega y relevo |

La base de revisión en GitHub, `a890e4d58fafa6803f2d60ce438989f517e654d2`, conserva los cuatro blobs y añade [AGENTS.md](../AGENTS.md), consultado directamente en REBORN. Ninguno de los dos árboles contiene código del Harness, manifiesto de dependencias, lockfile ni pruebas ejecutables.

Para reproducir el inventario desde la raíz con ambos commits disponibles:

```sh
git status --short --branch
git ls-tree -r 733340c703439ffd1433c21bbb4d3c960ff70ce7
git ls-tree -r a890e4d58fafa6803f2d60ce438989f517e654d2
git ls-files
git diff --check a890e4d58fafa6803f2d60ce438989f517e654d2 HEAD
```

## Evidencia histórica referida

Procedencia de todas las filas: resumen de EXECUTION en #9 tras consultar el Índice CENTRAL y el roadmap histórico citados en [SOURCES.md](SOURCES.md). CODEX no accedió a Drive ni a autarka-dev, importó archivos o repitió ensayos. Ninguna fila acredita funcionamiento en REBORN.

| Antecedente reportado | Candidato de reutilización | Pendiente de inspección o límite |
|---|---|---|
| Agent Harness oficial, commit `32156251455210e7bfe39ecd905d5ad0623d7ad9` | Entrada oficial y configuración mínima | Verificar árbol, requisitos y punto de arranque |
| Mastra Core 1.89.0 y lock histórico SHA-256 `f323222877ddae96c22079a6d12e715d8dc0f7d6d2857ae7d0f9738c83551cd1` | Referencias para cotejo de versión e integridad | Obtener manifiesto y lock autorizados, calcular el hash y comprobar compatibilidad. D-002 condiciona la adopción a validación |
| Arranque de Studio y REV03 offline reportados | Evidencia previa para definir la comprobación mínima | Revisar condiciones y resultados antes de justificar un nuevo ensayo |
| Recorrido real parcial, errores 429 y salida truncada | Registro de fallos | Falta evidencia de finalización íntegra |
| REV05 preparado, sin instalar según el índice | Revisar su alcance si resulta necesario | Sin ejecución acreditada |
| Montaje r0.71.1 y Brain/MCP r0.73.1 acreditados en alcance acotado | Conservar como referencias separadas | Sin integración en REBORN. Revisar límites y controles antes de considerar recuperación selectiva |

## Siguiente incremento propuesto a EXECUTION

Objetivo mínimo: determinar si la entrada oficial del Harness permite un arranque local aislado en REBORN. Requiere un nuevo Issue con criterios, fuentes y autorizaciones explícitas. Presupuesto incremental de $0 MXN.

1. Solicitar referencias verificables en REBORN o autorización específica de lectura histórica. Cotejar commit, versión, lock y requisitos de ejecución. Ante discrepancias, detener el montaje y documentarlas.
2. Solo con autorización de incorporación, instalación y ejecución local, preparar el mínimo oficial en una rama independiente. Preservar el histórico. Usar datos sintéticos, sin credenciales, inferencia externa ni despliegue.
3. Comprobar el arranque y una respuesta local identificable del Harness según su contrato oficial. Registrar comando, versiones, resultado esperado y observado, errores y apagado. La comprobación cubriría la nueva integración en REBORN. Evitar repetir REV03 por rutina.
4. Entregar evidencia por PR para cotejo de EXECUTION. Si faltan permisos o se requieren gastos, detenerse y escalar al fundador por EXECUTION. Remitir cambios arquitectónicos a DIRECCIÓN.

Se mantiene la separación Development/Office. La colaboración real Director–Mafer precede a ampliar agentes. Brain y Skills requieren recuperación selectiva, acceso y activación controlados y aprendizaje gobernado. La oficina matriz precede al piloto MiAnuario. Estos trabajos quedan fuera del incremento propuesto.
