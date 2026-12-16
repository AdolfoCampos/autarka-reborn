# R-003 · Memoria local del Director

`crearEquipo(apiKey, storage)` admite almacenamiento Mastra opcional. Por defecto crea un InMemoryStore por equipo. Para persistir, usar `crearEquipoLocal(apiKey, archivo)` de brain.mjs con una ruta de archivo estable en un directorio privado fuera del repositorio. El llamador inicializa con `await storage.init()` y libera con `await storage.close()` en finally. Para reanudar, usar el mismo archivo, recurso autorizado e hilo. La referencia usa el recurso ficticio de turnoDirector. Antes de usar varios clientes se requiere vincular el recurso a la identidad autorizada y aislar sus datos.

La prueba crea dos equipos en procesos independientes, comprueba el vínculo Director–Mafer, guarda y recupera un mensaje mediante la memoria del Director y comprueba que el equipo en RAM carece del hilo. El directorio temporal se elimina al terminar. La generación tras reiniciar queda pendiente de autorización específica. El alcance actual es historial conversacional. El conocimiento empresarial y la recuperación vectorial quedan pendientes.

## Comprobación WSL desde la raíz con el grafo existente

```bash
(
  set -o pipefail
  cd harness || exit 1
  node="$HOME/.local/opt/node-v24.22.3-linux-x64/bin/node"
  rc=0
  printf '%s  %s\n' a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01 "$node" | sha256sum --check --status || rc=1
  if (( rc == 0 )); then
    env -i MASTRA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 "$node" reborn-native/test-skill.mjs >/dev/null 2>&1 || rc=$?
  fi
  estado=STOP
  if (( rc == 0 )); then estado=PASS; fi
  printf 'R-003 Skill %s exit=%d\n' "$estado" "$rc" | tee /dev/tty | iconv -f UTF-8 -t UTF-16LE | /mnt/c/Windows/System32/clip.exe || exit 1
  exit "$rc"
)
```

## Skills nativas en Core 1.89.0

Para D-006, la ruta mínima es definir una competencia revisada con `createSkill` de `@mastra/core/skills` y resolver `Agent.skills` por solicitud. El servidor aporta permisos verificados en RequestContext. Devolver solo las Skills permitidas y una lista vacía por defecto. La evaluación offline con `listSkills` obtuvo una competencia ficticia con permiso y cero al cambiar de contexto. Reservar publicación y cambios de instrucciones a revisión explícita.

SkillsProcessor publica el catálogo. En el contexto autorizado Mafer dedica el primer paso a la herramienta nativa skill y el segundo a responder. La prueba intercepta únicamente fetch, exige que el segundo mensaje de herramienta contenga las instrucciones cargadas y comprueba el texto sintético. El servidor fija maferPrioridades a true según la autorización del usuario. Mastra propaga ese contexto a los subagentes. Con el contexto ordinario Mafer conserva un paso.

## Demostración conjunta preparada

Tras autorización específica, en un directorio temporal privado y un archivo nuevo, el primer proceso usa el modo guardar de test-brain.mjs con la ruta del archivo. Cierra tras persistir «Aurora tiene prioridad 2.». En un segundo proceso, el operador autorizado invoca demostrarTrasReinicio de demo-brain.mjs con esa ruta y la custodia aprobada. El prompt añade solo Luna. Aceptar únicamente una delegación, cargada=true y la respuesta del Director con Aurora 2 seguida de Luna 3. Hasta cuatro llamadas de modelo en total en el segundo proceso. Registrar solo veredicto y salida saneados con la copia anterior. Detenerse ante fallo. La ejecución conjunta queda pendiente.

## Búsqueda nativa

LibSQLVector 1.34.0 admite createIndex, upsert y query con dimensión fija, topK y filtro. En memoria, el índice coseno de dimensión 2 devolvió Aurora para [1,0] frente a Luna [0,1]. Son vectores construidos para comprobar la API. Para recuperar por significado, Memory admite vector y embedder junto con semanticRecall. Documentos y consultas requieren el mismo modelo de embeddings y dimensión. La memoria actual recupera historial por hilo.

Workspace.search admite BM25 local y, al configurar bm25, vectorStore y embedder, combina ambos en modo hybrid. Para D-006, delimitar de origen el corpus por recurso autorizado: el filtro vectorial no restringe coincidencias exclusivas de BM25. La utilidad semántica requiere evaluar consultas y resultados relevantes sobre corpus ficticio. NVIDIA NIM ofrece modelos dedicados como NV-EmbedQA para documentos y consultas: evaluar despliegue local ya disponible o endpoint de embeddings homologado, compatibilidad de dimensión, privacidad, cuota y autorización antes de elegir. No se ha acreditado un embedder local instalado ni ejecutado embeddings externos.

Referencias instaladas: @mastra/core/dist/docs/references/docs-skills.md, reference-processors-skills-processor.md y docs-sandbox-search.md; @mastra/libsql/dist/vector/index.d.ts.

## Diagnóstico focal DEMOSTRACION 001 (EXECUTION)

La sesión real terminó sin texto ni delegación observable; motivo desconocido. No repetirla. El resumen de demostrarTrasReinicio conserva los campos anteriores y añade diagnostico: fase, estado de resolución/excepción, finishReason, pasos, uso SDK, error saneado e interrupción, además del número de delegaciones completadas. Valores ausentes no se inventan. En el reporte operativo excluir texto, errores crudos, prompts, contexto y secretos. No autoriza inferencias reales.

Desde harness y con el grafo existente: `python3 -IBu reborn-native/test-demo-brain.py`. El runner aplica el filtro offline focal de R-003 y usa una BD temporal distinta por caso. El fixture sustituye exclusivamente fetch; comprueba historial en la entrada real del Director, delegación nativa, carga de Skill y retorno de Mafer, más señales de vacío por length, HTTP ficticio 429 y abort. No altera el equipo ni el núcleo NAKED. Sintaxis comprobada por EXECUTION; prueba integrada pendiente en SDK instalado. No fusionar PR ni repetir tráfico real.


## Dictamen y evidencia consolidada (16/12/2026)

DIRECCIÓN #3 comentario 7789269610 acepta y congela el recorrido integrado offline probado en 840000864731162c952e7a020728a313e87bf636 (evidencia 7789233026): cuatro solicitudes simuladas, historial presente en entrada, delegación 1/1, Skill cargada, retorno y respuesta sintética. Abort PASS. Global diagnóstico STOP: EMPTY/length termina en excepción genérica, clasificar EXCEPTION/UNKNOWN; HTTP 429 produjo segunda llamada interrumpida por fixture, origen indeterminado. No atribuir causa al STOP real anterior. No repetir pruebas acreditadas ni perseguir negativos como bloqueo general. La demostración real conjunta no está validada; búsqueda semántica real y conocimiento empresarial pendientes. Se recomienda aceptación acotada offline sin nuevas inferencias; revisión y revocación anterior pendientes antes de fusionar. Este cambio es exclusivamente documental.
