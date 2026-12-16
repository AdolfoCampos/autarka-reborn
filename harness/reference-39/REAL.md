# R-001.7 · Una interacción nativa supervisada en WSL

[Autorización y condiciones del Issue #41](https://github.com/AdolfoCampos/autarka-reborn/issues/41) · [D-010](../../docs/DECISIONS.md#d-010--fidelidad-nativa-y-desarrollo-progresivo-office) · [Referencia offline #39](offline.ts)

**STOP. NATIVO-001 agotado y clave revocada según el operador.** El [diagnóstico autorizado](https://github.com/AdolfoCampos/autarka-reborn/issues/41#issuecomment-7756417082) es exclusivamente offline. Los bloques operativos quedan como referencia para una sesión futura que requiere nueva autorización específica y decisión de contención antes de emitir clave. No reutilizar la excepción ni los permisos anteriores.

## Diagnóstico offline

En Node 24.22.3 y Mastra 1.89.0 con los permisos de este procedimiento y seccomp sin red, se sustituyó únicamente fetch. El [ejemplo NVIDIA del modelo](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/apireference) orienta el fixture sintético con system_fingerprint textual y uso sin desglose. Una llamada alcanzó el transporte de prueba y devolvió «uno». Un 401 ficticio produjo AI_APICallError en generate. El STOP original de 1131 ms carece de diagnóstico suficiente para atribuir causa o confirmar HTTP.

Las fases son input, setup, generate y output. thrown identifica una excepción y returned un error de FullOutput. Se conservan solo códigos conocidos y statusCode entero de AI_APICallError. UNKNOWN y null indican falta de evidencia. El SDK asigna cero cuando falta el desglose de razonamiento. El informe conserva un recuento positivo y publica `null` tanto para cero como para ausencia, porque este campo del SDK los hace indistinguibles. La aceptación del texto es independiente de esa métrica.

## Preflight sin clave

1. En una terminal Bash privada de WSL, sin grabación, depuración ni otros procesos que puedan leer la sesión, usar el checkout ya integrado por EXECUTION. Sustituir el marcador por los 40 caracteres del merge aceptado. Ejecutar el bloque y conservar la misma terminal. Si falta el grafo acreditado o falla un control, detenerse sin instalar ni cambiar permisos.

```bash
merge41='SUSTITUIR_POR_SHA_DE_MERGE_ACEPTADO'
node41="$(type -P node)"
autarka41_preflight() (
  set -euo pipefail
  cd /home/adolfo/autarka-reborn
  [[ $(pwd -P) == /home/adolfo/autarka-reborn && $EUID != 0 && $UID == "$EUID" ]]
  [[ -t 0 && -t 1 && -t 2 && -x /usr/bin/systemd-ask-password ]]
  [[ $merge41 =~ ^[0-9a-f]{40}$ && $(git rev-parse HEAD) == "$merge41" ]]
  changes=$(git status --porcelain)
  [[ -z $changes && $node41 == /* ]]
  printf '%s  %s\n' a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01 "$node41" | sha256sum --check
  cd harness
  [[ $(/usr/bin/env -i "$node41" --version) == v24.22.3 ]]
  [[ $(/usr/bin/env -i "$node41" -p "require('./node_modules/@mastra/core/package.json').version") == 1.89.0 ]]
  echo 'Checkout, terminal y versiones OK. Pendientes controles externos.'
)
autarka41_preflight
```

2. **Contención pendiente de acreditar.** EXECUTION y el operador deben cotejar evidencia vigente de una política ya aplicada al entorno del proceso que limite la salida de producto a `integrate.api.nvidia.com:443` por HTTPS. Verificar cobertura de WSL, denegación por defecto, resolución de nombres autorizada y ausencia de otra salida, incluidos destinos de redirección. Registrar la evidencia saneada del control efectivo. Una URL fija, una IP compartida o el permiso de archivos de Node no garantizan esa restricción. En #20, `PrivateNetwork` y seccomp impedían abrir conexiones y el broker usaba un socket heredado. Ese mecanismo es incompatible con fetch directo. Node 24.22.3 carece de lista de destinos en `--permission`. Si falta evidencia, mantener STOP y elevar a EXECUTION/DIRECCIÓN la alternativa mínima de usar una sesión WSL ya restringida y verificable. Si no existe, decidir la contención por separado antes de continuar. No modificar la red ni solicitar privilegios desde este procedimiento.
3. Verificar en NVIDIA la vigencia del plan Developer gratuito, la disponibilidad del modelo, cuota suficiente para una llamada y ausencia de indicios de cobro. Presupuesto incremental $0 MXN. Conservar evidencia accesible y fechada sin secretos. El [antecedente de #20](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732864464) no acredita el saldo actual. Si una condición material es incierta, STOP y elevar sin emitir clave.

## Solo tras nueva autorización y preflight completo

Comprobar previamente que iconv y clip.exe ya están disponibles en WSL y que el portapapeles es privado. Cuando la tubería termina, se copian el informe de FD 3 y su código de salida. Con FD 3 vacío se copia el marcador fijo `STOP sin informe` y el procedimiento termina con fallo. Un STOP previo en preflight o una interrupción que termine el shell antes de la copia puede dejar el contenido anterior en el portapapeles. La copia real queda pendiente de una comprobación inocua en WSL con texto ficticio, sin clave, tráfico ni instalación. Si falla, conservar la salida saneada sin repetir la sesión. Tener lista la revocación en el portal. Emitir una única clave temporal y ejecutar el bloque una sola vez. Introducirla exclusivamente en la solicitud privada sin eco. Nunca en comandos, variables de entorno, archivos, chat, registros ni capturas. No copiar secretos junto con resultados. El proceso recibe la clave por pipe, sin caché solicitada. No se garantiza el borrado de copias en memoria.

```bash
(
  set -euo pipefail
  cd /home/adolfo/autarka-reborn/harness
  autarka41_preflight
  ulimit -c 0
  if report=$(
    /usr/bin/env -i /usr/bin/systemd-ask-password --echo=no --timeout=90 -n 'Clave temporal NVIDIA' |
      /usr/bin/env -i HOME=/nonexistent MASTRA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 \
        "$node41" --permission --allow-fs-read="$PWD" reference-39/real.ts 3>&1 >/dev/null 2>&1
  ); then rc=0; else rc=$?; fi
  pipeline_rc=$rc
  if [[ -z $report ]]; then
    report='STOP sin informe'
    if (( rc == 0 )); then rc=1; fi
  fi
  printf '%s\nexit=%d\n' "$report" "$pipeline_rc"
  printf '%s\nexit=%d\n' "$report" "$pipeline_rc" | iconv -f UTF-8 -t UTF-16LE | clip.exe || {
    echo 'Copia no confirmada. No repetir.' >&2
    if (( rc == 0 )); then rc=1; fi
  }
  exit "$rc"
)
```

Supervisar hasta la salida. Ctrl+C ante anomalía. **Revocar inmediatamente incluso si falla el segundo cotejo, se cancela o cae el proceso.** Confirmar la retirada. No repetir ni emitir otra clave. Conservar el estado de salida y el único informe JSON saneado. Conciliar actividad y coste con evidencia accesible. Lo desconocido queda sin atribuir.

## Alcance de la evidencia

- `real.ts` reutiliza la selección de #39 sin doble, sin memoria ni herramientas. Mastra 1.89.0 resuelve `nvidia.chat` para `nvidia/nemotron-3.5-lightning-30b-a3b` en `https://integrate.api.nvidia.com/v1/chat/completions`. El SDK conserva fetch, TLS y procesamiento nativos. Un agente, «Responde con una palabra.», «Escribe uno.», un paso, herramientas desactivadas y cero reintentos. El límite de 64 tokens se solicita al proveedor. El presupuesto total de 30 s cancela localmente el trabajo del agente, sin garantía de cancelación remota. Ver en `@mastra/core/dist` la guía `docs/references/reference-agents-generate.md`, `execution-fence-*.js` y el cliente compatible de `netlify-*.js`.
- El entorno vacío salvo HOME inactivo y exclusión de telemetría evita heredar claves, proxies y opciones de Node. El permiso de Node restringe la lectura al directorio harness y deniega escritura por rutas y procesos hijos. La salida estándar y los errores del SDK van a /dev/null. Solo el descriptor 3 comunica el resultado. No cambiar las redirecciones.
- Exigir salida 0, estado OK, texto real no vacío y cumplimiento de las condiciones. `ms` mide la generación local. Los contadores del SDK son diagnósticos, con `null` para ausencias. No publicar datos crudos. Ante error, falta de texto o informe, o incumplimiento, STOP y elevar a DIRECCIÓN antes de cualquier corrección o nueva sesión. Este hito no acredita economía, seguridad ni producción.
