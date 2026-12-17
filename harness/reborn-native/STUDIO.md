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
| 4 y 5 · Encargo y delegación | Director puede responder o delegar. Mafer puede elegir diagnóstico, producción, calidad o entrega. El transporte ficticio provocó agent-mafer y la carga comercial. Verificar en Studio qué pasos se muestran. La selección autónoma queda pendiente. |
| 6 · Propuesta | Historial LibSQL y control Copy message identificado en los archivos de Studio. Alternativa mínima para guardar un Markdown local, copiar el mensaje y guardarlo en un editor. Exportación documental directa sin acreditar. |
| 7 y 8 · Cambios y continuidad | Reutilizar el mismo hilo del agente. Se recuperaron mensajes al cerrar y reabrir LibSQL. Ventana de seis mensajes, sin garantía de recordar versiones antiguas ni de compartir chats independientes. Edición conversacional pendiente. |
| 9 · Decisión | Director solicita revisarPropuesta. Revisar texto y versión de la llamada antes de decidir. El SDK suspende y admite approveToolCall y declineToolCall. Ambas decisiones finales persistieron en hilos separados. Studio incluye manejo de aprobación y rechazo, pendiente verificar los controles en pantalla y la reanudación tras reinicio en espera. Solo decide sobre ese texto, sin envío, liberación ni autorización operativa. |

Los controles identificados en los archivos de Studio no demuestran interacción visual. Los límites configurados de 512 tokens pueden truncar propuestas. Antes de conversación real se requiere autorización agrupada de una sesión supervisada NVIDIA gratuita, clave temporal privada y revocación al terminar, límites de uso explícitos, sin cobros y con parada ante cualquier incertidumbre de coste.
