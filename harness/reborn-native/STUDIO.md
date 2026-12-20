# R-004 · Studio local en WSL

Desde el checkout limpio del PR #56 revisado, con Node 24.22.3 y dependencias ya instaladas. Solo datos ficticios. El sandbox selecciona herramientas del proceso local, sin autenticar usuarios. No compartir el puerto ni usar un equipo compartido.

## Comprobación offline y copia del informe

Sustituir el SHA por el del PR. La prueba usa una base temporal, seccomp y un doble de transporte. No arranca un servidor.

```bash
(
  set -o pipefail
  cd /home/adolfo/autarka-reborn/harness || exit 1
  node="$HOME/.local/opt/node-v24.22.3-linux-x64/bin/node"
  sha='SUSTITUIR_POR_SHA_REVISADO'
  rc=0
  if [[ $(git rev-parse HEAD) != "$sha" || -n $(git status --porcelain) ]] ||
     ! printf '%s  %s\n' a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01 "$node" | sha256sum --check --status; then
    report='STOP checkout o Node'
    rc=1
  else
    report=$(python3 -B reborn-native/studio-preflight.py "$node" 2>/dev/null) || rc=$?
  fi
  printf '%s\nexit=%d\n' "${report:-STOP sin informe}" "$rc" |
    tee /dev/tty | iconv -f UTF-8 -t UTF-16LE | /mnt/c/Windows/System32/clip.exe ||
    { echo 'Copia no confirmada' >&2; exit 1; }
  exit "$rc"
)
```

## Arranque de inspección local

Sin archivos .env ni secretos. El valor ficticio permite construir los agentes. No enviar mensajes ni ejecutar herramientas en Studio durante la inspección. El servidor de desarrollo no está aislado como la prueba anterior.

```bash
(
  set -eu
  cd /home/adolfo/autarka-reborn/harness
  umask 077
  bin="$HOME/.local/opt/node-v24.22.3-linux-x64/bin"
  db="$HOME/.local/state/autarka-office"
  mkdir -p "$db"
  exec env -i HOME="$HOME" PATH="$bin:/usr/bin:/bin" MASTRA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 npm_config_offline=true \
    AUTARKA_OFFICE_DB="$db/sandbox.db" AUTARKA_OFFICE_SANDBOX=1 NVIDIA_API_KEY=FICTICIA \
    "$bin/node" node_modules/mastra/dist/index.js dev --dir src/mastra
)
```

Abrir http://127.0.0.1:4111/agents únicamente si escucha en loopback y en ese puerto. Detener con Ctrl+C en esa terminal. Repetir el arranque con la misma ruta para conservar los hilos. Omitir AUTARKA_OFFICE_SANDBOX para volver al perfil conversacional sin competencias ni decisión.

## Funciones y límites de los diez criterios

| Criterio | Evidencia y límite |
|---|---|
| 1 y 10 · Navegador y control local | Captura previa de #56 con ambos agentes. CLI dev comprobada con --help. Arranque y reinicio de esta revisión en WSL pendientes. |
| 2 y 3 · Conversación e identidad | Ambos streams incluyen la identidad autorizada. Nemotron real, calidad y conocimiento efectivo pendientes. |
| 4 y 5 · Encargo y delegación | Director puede responder o delegar. Mafer puede elegir formación y las competencias internas de diagnóstico, producción, calidad o entrega. El transporte ficticio provocó agent-mafer y la carga comercial. Verificar en Studio qué pasos se muestran. La selección autónoma queda pendiente. |
| 6 · Propuesta | Historial LibSQL y control Copy message identificado en los archivos de Studio. Alternativa mínima para guardar un Markdown local, copiar el mensaje y guardarlo en un editor. Exportación documental directa sin acreditar. |
| 7 y 8 · Cambios y continuidad | Reutilizar el mismo hilo del agente. Se recuperaron mensajes al cerrar y reabrir LibSQL. Ventana de seis mensajes, sin garantía de recordar versiones antiguas ni de compartir chats independientes. En sandbox, usar un hilo de Director por encargo. Edición conversacional autónoma pendiente. |
| 9 · Decisión | Director solicita revisarPropuesta. Revisar texto y versión de la llamada antes de decidir. El SDK suspende y admite approveToolCall y declineToolCall. Ambas decisiones finales persistieron en hilos separados. Studio incluye manejo de aprobación y rechazo, pendiente verificar los controles en pantalla y la reanudación tras reinicio en espera. Solo decide sobre ese texto, sin envío, liberación ni autorización operativa. |

Los controles identificados en los archivos de Studio no demuestran interacción visual. El nivel 2 sigue pudiendo truncar propuestas. Antes de conversación real se requiere autorización agrupada de una sesión supervisada NVIDIA gratuita, clave temporal privada y revocación al terminar, límites de uso explícitos, sin cobros y con parada ante cualquier incertidumbre de coste.

## Estabilización CAMPO-001

Reproducir con el bloque offline anterior. El SDK resuelve 2048 tokens de salida, timeout.totalMs de 90000 y cero reintentos en ambos agentes. Core 1.89.0 compone el presupuesto de ejecución con una señal de cancelación (execution-fence, timeoutTotalMs). El timeout no es un campo enviado a NVIDIA. No se midió expiración real ni se garantiza un plazo independiente por paso o por delegado. Las 19 solicitudes sintéticas de stream, incluida delegación y reanudación, llevaron 2048 tokens. Studio puede sobrescribir opciones. Director conserva tres pasos y Mafer dos. Actualizar memoria y delegar consumen pasos, por lo que conviene separar revisión y decisión.

Solo Director mantiene Working Memory por hilo en sandbox. El doble solicita updateWorkingMemory y pasa el objetivo explícito a Mafer. Tras cerrar y reabrir LibSQL se verifica el objetivo mediante getWorkingMemory y su ausencia en otro hilo del mismo recurso. Se comprueba también el turno posterior al error. La ventana de seis mensajes puede contribuir al contexto. No se acreditan reinicio del proceso Studio, actualización autónoma ni aislamiento de usuarios. Mafer conserva su historial y las cuatro competencias previas como apoyo interno. Director coordina y revisa sin duplicar esas Skills. Las pautas de entrevista, corrección y versión son instrucciones de comportamiento. El doble presenta V1 antes de pedir decisión en otro turno y prueba ambos desenlaces. La herramienta no verifica por sí sola la igualdad con el texto mostrado. Comparar versión y contenido antes de decidir.

### F02 sin causa confirmada

En harness, buscar con `grep -rlF process_single_item_agent node_modules --include='*.js' --include='*.mjs' --include='*.cjs'`. Sin coincidencias en esta instalación ni herramienta homónima entre las ofrecidas al transporte. Sin trazas originales locales disponibles. Al inyectar ese nombre en una llamada ficticia, el SDK emite tool-error, dos pasos, finishReason stop, sin evento error terminal. El siguiente turno del mismo hilo responde. Esto no reproduce el origen del mensaje de CAMPO-001. No se agregó herramienta, alias ni reintento. Si reaparece en una sesión autorizada, conservar solo fase, disponibilidad del nombre, tipo de evento, pasos y motivo final, sin mensajes, argumentos, cabeceras ni secretos.

### Conocimiento gobernado, solo candidato

Core declara Workspace.index(path, content, {metadata}) y Workspace.search con BM25 local (workspace/workspace.d.ts). Previa autorización, separar corpus por acceso, aceptar solo extractos aprobados y saneados con fuente, versión y vigencia, y recuperar únicamente del corpus permitido para el puesto. Verificar persistencia y retirada antes de adoptarlo. Sin habilitar Workspace, ingerir CAMPO-001, consultar LAB ni conceder herramientas de escritura.

## #58 · Formación interna de Mafer

[FORMACIÓN v0.1](FORMACION.md) se aplica con una Skill nueva, `formacion-empresarial`. En sandbox, Director coordina internamente con el dueño y Mafer propone formación de empleados digitales. El encargo de práctica es diseñar un programa para una futura Recepcionista. El programa debe incluir seis capas, ejemplos contrastados, casos inéditos separados de la práctica, rúbrica y mejora supervisada. No se registró un tercer agente. Las claves de evaluación de #57 quedan fuera del contexto.

Desde `harness`, con las versiones fijadas, ejecutar únicamente la comprobación focal

```bash
python3 -B reborn-native/studio-preflight.py "$(command -v node)" mafer
```

Resultado histórico de #58 con red bloqueada y base temporal, `status=PASS`, agentes director y mafer, seis solicitudes y cuatro indicadores de formación verdaderos. Cuatro solicitudes recorren la delegación, la selección de Skill, la entrega a Director y su revisión. Una quinta recupera el trabajo en el mismo hilo tras comprobarlo con recall. La sexta confirma que el perfil sin sandbox no ofrece la Skill ni decisión a Mafer. Se comprueba la separación de herramientas en el transporte, sin simular autenticación del dueño.

El doble de transporte determina las llamadas y los textos. Esta evidencia acredita el recorrido técnico. La calidad del programa, el criterio autónomo, la aceptación del puesto y la eficacia pedagógica requieren revisión humana. Sin cambios automáticos ni acreditación por puntuación.

### Corrección de cobertura de #65

El comando focal anterior con argumento `mafer` debe devolver además `estructura` con seis capas, seis negativos y dictamen «Pendiente de acreditación humana». La prueba lee el programa del resultado de la herramienta delegada y comprueba las seis capas, pares de respuestas contrastadas, entradas de evaluación separadas, rúbrica con bloqueo por fallos críticos, revisión humana y propuesta de mejora con contraste. Comprueba que Director devuelve el programa íntegro y conserva versión, dictamen y pendientes en el hilo.

Se rechazan seis alteraciones locales sin llamadas adicionales. Se omite gobernanza, se repite una entrada de práctica, se añade una clave al caso, se declara acreditación, se cambia la versión o se vacían los pendientes. La novedad se comprueba por diferencia textual normalizada dentro del ejercicio. El control de claves restringe los campos de cada caso a su entrada. No detecta paráfrasis ni secretos incrustados en prosa. El formato estructurado solo se usa en el doble de prueba.

## #59 · Estabilización offline de CAMPO-003

[Intento 01](https://github.com/AdolfoCampos/autarka-reborn/issues/59#issuecomment-7891982823) · [Encargo](https://github.com/AdolfoCampos/autarka-reborn/issues/59#issuecomment-7892005515)

En el código de e1ab012, el diagnóstico de una solicitud sintética a la salida del SDK mostró selección automática y tres herramientas disponibles para Director. agent-mafer describía formación y requería prompt. También estaban disponibles updateWorkingMemory y revisarPropuesta. En el mismo contexto aparecían «Cliente y objetivo» y «confirma el objetivo». Son indicaciones ambiguas para el canal interno. No hay traza de herramientas del intento real que permita atribuir el fallo a esas indicaciones, al modelo o a los pasos.

El perfil distingue el rol de dueño de la identidad autenticada, permite avanzar en trabajo interno y explicita cuándo delegar y cómo revisar. Las decisiones humanas conservan su barrera. La plantilla se aplica al contexto nuevo y no migra memorias previas.

### Reproducción focal

Desde `harness` con Node 24.22.3 y dependencias instaladas, ejecutar

```bash
python3 -B reborn-native/studio-preflight.py "$(command -v node)" mafer
```

Resultado observado con red bloqueada, Core 1.89.0, Memory 1.44.0 y LibSQL 1.34.0. PASS, 13 solicitudes ficticias, cero inferencias reales. Este comando amplía el anterior de #58 y conserva los seis negativos estructurales.

- Consulta simple en hilo aparte, un paso y selección auto. La declaración de nombre no concede autoridad.
- Formación, carga de Skill, revisión y continuidad. En la corrección del mismo hilo se recuperan objetivo y versión, se comprueba la escritura de memoria y se transmite el ajuste a Mafer. Director recibe la deficiencia y devuelve v2 pendiente de acreditación.
- Tres pasos de Director para memoria, delegación y revisión. Mafer mantiene dos. Sin margen demostrado para otra iteración en ese turno. Se conservan 2048 tokens, 90000 ms y cero reintentos.
- La decisión explícita se suspende en tool-call-approval sin ejecutar la herramienta. Mafer sin sandbox sigue sin Skill ni decisión.

El doble decide textos y llamadas. Solo se acredita configuración y recorrido, sin asignar puntos a los 23 criterios reales. Identidad social, pertinencia, iniciativa, revisión crítica y ausencia de invenciones siguen pendientes de observación espontánea autorizada. Si persiste el bloqueo, aplicar el protocolo de desviación antes de añadir cambios.
