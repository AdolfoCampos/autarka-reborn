# R-003 · Memoria local del Director

`crearEquipo(apiKey, storage)` admite almacenamiento Mastra opcional. Por defecto crea un InMemoryStore por equipo. Para persistir, usar `crearEquipoLocal(apiKey, archivo)` de brain.mjs con una ruta de archivo estable en un directorio privado fuera del repositorio. El llamador inicializa con `await storage.init()` y libera con `await storage.close()` en finally. Para reanudar, usar el mismo archivo, recurso autorizado e hilo. La referencia usa el recurso ficticio de turnoDirector. Antes de usar varios clientes se requiere vincular el recurso a la identidad autorizada y aislar sus datos.

La prueba crea dos equipos en procesos independientes, comprueba el vínculo Director–Mafer, guarda y recupera un mensaje mediante la memoria del Director y comprueba que el equipo en RAM carece del hilo. El directorio temporal se elimina al terminar. La generación tras reiniciar queda pendiente de autorización específica. El alcance actual es historial conversacional. El conocimiento empresarial y la recuperación vectorial quedan pendientes.

## Comprobación WSL desde la raíz con el grafo existente

```bash
(
  set -o pipefail
  cd harness || exit 1
  rc=0
  env -i MASTRA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 "$(type -P node)" reborn-native/test-brain.mjs >/dev/null 2>&1 || rc=$?
  estado=STOP
  if (( rc == 0 )); then estado=PASS; fi
  printf 'R-003 LibSQL %s exit=%d\n' "$estado" "$rc" | tee /dev/tty | clip.exe || exit 1
  exit "$rc"
)
```

## Skills nativas en Core 1.89.0

Para D-006, la ruta mínima es definir una competencia revisada con `createSkill` de `@mastra/core/skills` y resolver `Agent.skills` por solicitud. El servidor aporta permisos verificados en RequestContext. Devolver solo las Skills permitidas y una lista vacía por defecto. La evaluación offline con `listSkills` obtuvo una competencia ficticia con permiso y cero al cambiar de contexto. Reservar publicación y cambios de instrucciones a revisión explícita.

Mastra incorpora SkillsProcessor para el catálogo y las herramientas skill, skill_read y skill_search para carga selectiva. Workspace permite compartir archivos entre agentes. Para una primera competencia individual basta la definición en código. El Director dedica sus dos pasos a delegar y responder y Mafer tiene toolChoice none. Activar herramientas de Skills requeriría revisar ese contrato y validar su uso por separado. La prueba cubre visibilidad del catálogo.

Fuentes instaladas en `@mastra/core/dist/docs/references/` · `docs-skills.md`, `docs-sandbox-skills.md` y `reference-processors-skills-processor.md`.
