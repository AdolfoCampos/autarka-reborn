# AUTARKA | Núcleo nativo REBORN (R-001)

Referencia 0.1, Bloque 04 (#47), validada funcionalmente en la sesión supervisada del 16/12/2026. Un agente Mastra, modelo NVIDIA Nemotron y memoria oficial temporal en RAM. El único módulo del núcleo es `agent.mjs`; `demo.mjs` es exclusivamente un procedimiento de aceptación y no un componente de producto. No importa módulos del Harness histórico ni sustituye transporte, memoria o cancelación nativos. Se ubica bajo harness solo para resolver las dependencias existentes.

## Requisitos y límites

- WSL Ubuntu, Node 24.22.3, Mastra Core 1.89.0 y Memory 1.44.0; dependencias existentes del lockfile de harness. No instalar ni cambiar el lockfile como parte del ensayo.
- NVIDIA Free Endpoint del modelo `nvidia/nemotron-3.5-lightning-30b-a3b`, sin aviso de cobro, clave temporal nueva aportada privadamente por el operador; revocarla al finalizar o ante STOP. No guardar ni imprimir clave. Presupuesto incremental autorizado $0 MXN.
- La autorización registrada en #47 habilitó **solo dos turnos**, una sesión supervisada, sin reintentos, y está consumida; este documento no concede autorización para ejecuciones posteriores. No utilizar datos reales. No ejecutar si cambió la condición gratuita.
- Opciones nativas acreditadas: una etapa, sin herramientas, reintentos 0, máximo 64 tokens de salida configurados, timeout SDK 30 s, stream false, thinking false. No son garantía de facturación, conteo preventivo, ni frontera de red de producción. La excepción de red es supervisada, no aislamiento efectivo certificado.
- Memoria RAM por instancia; se pierde al cerrar el proceso. La instrucción SIN DATO pertenece a esta demostración, no es una política universal.

## Arranque y comprobación

Desde una terminal WSL nueva, obtener el commit exacto revisado de la rama del PR y situar el checkout en él solo si el árbol local está limpio. No reinstalar deps. Confirmar SHA con `git rev-parse HEAD`. El bloque siguiente documenta la ejecución acreditada; no volver a ejecutarlo sin una autorización específica. Generar o usar la clave temporal únicamente para el endpoint gratuito comprobado; pegarla en el prompt oculto, nunca en la orden o en el chat.

En el equipo HP del fundador, la autenticación de GitHub desde WSL usó el CLI previamente instalado y autenticado en Windows. Si es necesario sincronizar la rama de aceptación, el procedimiento que funcionó fue:

```sh
cd ~/autarka-reborn || exit 1
[ -z "$(git status --porcelain)" ] || exit 1
GIT_TERMINAL_PROMPT=0 git \
  -c credential.helper= \
  -c 'credential.helper=!"/mnt/c/Program Files/GitHub CLI/gh.exe" auth git-credential' \
  fetch origin execution/r001-naked-47 || exit 1
```

No crear tokens ni modificar la configuración global de Git. El SHA de ejecución acreditada fue `729606a64849baf91d117c6abd721bbe0124eda7`; para una futura sesión autorizada, usar el SHA revisado aplicable, no asumir que cualquier HEAD es válido.

```bash
(
set -o pipefail
cd ~/autarka-reborn/harness || exit 1
ulimit -c 0
node="$HOME/.local/opt/node-v24.22.3-linux-x64/bin/node"
[ "$("$node" --version)" = v24.22.3 ] || exit 1
"$node" --input-type=module -e '
import { readFileSync } from "node:fs";
for (const [name, expected] of [["core","1.89.0"],["memory","1.44.0"]]) {
  const version = JSON.parse(readFileSync("node_modules/@mastra/" + name + "/package.json","utf8")).version;
  if (version !== expected) process.exit(1);
  console.log("MASTRA " + name + ": " + version);
}
' || exit 1
"$node" --check reborn-native/agent.mjs &&
"$node" --check reborn-native/demo.mjs || exit 1

echo "PREFLIGHT: PASS"
echo "Usa exclusivamente Free Endpoint NVIDIA, sin aviso de cobro."
read -r -p "Escribe un color ficticio nuevo (una palabra): " color </dev/tty
report=$(
  /usr/bin/env -i /usr/bin/systemd-ask-password --echo=no --timeout=90 -n "Pega tu clave NVIDIA temporal" </dev/tty |
  /usr/bin/env -i HOME=/nonexistent MASTRA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 \
    "$node" --permission --allow-fs-read="$PWD" reborn-native/demo.mjs "$color" 3>&1 1>/dev/null 2>/dev/null
)
rc=$?
report=$(printf 'AUTARKA | BLOQUE 04\nSHA: %s\n%s\nEXIT: %s\n' "$(git rev-parse HEAD)" "${report:-SIN REPORTE}" "$rc")
printf '%s\n' "$report"
printf '%s' "$report" | iconv -f UTF-8 -t UTF-16LE | /mnt/c/Windows/System32/clip.exe &&
  echo "RESULTADO COPIADO" || echo "COPIA NO DISPONIBLE"
echo "Revoca la clave temporal ahora. No repitas el ensayo."
exit "$rc"
)
```

Esperado: PREFLIGHT PASS, A1 OK, A2 color elegido, dos turnos, finish stop y un paso por turno. Uso y duración son los valores reportados por el SDK (null si no disponible). No hay simulaciones en estas dos interacciones. El reporte no reproduce texto inesperado ni excepciones crudas. La segunda pregunta no incluye el dato. La salida saneada se copia al portapapeles Windows; si falla la copia, el resultado permanece visible. No repetir por fallo de copia.

## Parada

Ctrl+C solicita cancelación local mediante AbortController; el terminal puede interrumpir la ejecución y el reporte. No prueba el cese remoto. La aceptación termina automáticamente tras el segundo turno, o STOP ante error o resultado incorrecto. Revocar la clave incluso si no se obtuvo reporte. No reiniciar ni reintentar bajo la misma autorización.

## Evidencia y continuidad

- #44 / #41 NAKED-002: respuesta de eco real reportada por operador.
- #45: memoria RAM, continuidad A y separación A/B, con evidencia complementaria tras corregir solo instrucciones.
- #46: cancelación local offline mediante fetch interceptado (no es una prueba remota), y medida real SDK de 598 ms, 1 paso, 64/8/72 tokens.
- #47: [aceptación funcional real reportada por operador](https://github.com/AdolfoCampos/autarka-reborn/issues/47#issuecomment-7782510292), SHA `729606a64849baf91d117c6abd721bbe0124eda7`, PASS, EXIT 0; A1 OK, 494 ms, 65/2/67 tokens SDK; A2 cacazul, 444 ms, 105/5/110 tokens SDK; ambos finish stop y un paso. Total SDK 177 tokens. Autorización consumida, revocación a confirmar en el Issue. No repetir las pruebas de separación, cancelación ni los turnos de aceptación. La actualización documental posterior no cambia el agente ni la demostración.
- #20 y #19 mantienen pendientes históricos de control preventivo, autorización duradera, frontera de red, economía/conciliación y maduración; no se sustituyen por esta referencia ni se declara producción liberada. No activa #2.

