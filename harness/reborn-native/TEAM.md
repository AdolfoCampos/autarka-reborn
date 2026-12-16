# R-002 | Referencia del equipo nativo

**Estado: candidata, no liberada.** `team.mjs` separa la configuración de Agent de la prueba temporal REAL-002. No modifica `agent.mjs` (NAKED 0.1). Se mantiene el modelo homologado, Mastra Core 1.89.0 y Memory 1.44.0 ya instalados en harness. No contiene gestor de agentes, transporte, validación de texto ni persistencia propia.

- `crearEquipo(apiKey)`: dos instancias oficiales Agent con identidad diferenciada y memoria RAM del Director.
- `turnoDirector(director, thread, prompt, abortSignal, delegation)`: ciclo oficial de delegación de Mastra mediante `agents` y `prepareStep`. El primer paso exige la herramienta de Mafer, el posterior deshabilita herramientas. El argumento delegation admite los hooks oficiales de observación/limitación ya usados en el ensayo; el llamador experimental debe conservar el límite de una delegación por turno.
- La instrucción de ambos agentes corresponde al caso sintético de prioridades de REAL-002; no constituye instrucciones universales de oficina.

## Evidencia y alcance

La ruta y configuración de REAL-002 comprobada en WSL se conserva. La resolución de DIRECCIÓN en #2 modifica exclusivamente descripción/instrucciones: ambos agentes trabajan con nombre y prioridad, sin formato rígido; la corrección instruccional aún requiere aceptación real versionada.

- [Offline inicial](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7782830829): fetch ficticio; transporte y delegación nativos.
- [REAL-002](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7783099151): T1 real PASS, Mafer ordenó y Director devolvió el resultado correcto; segundo turno Director correcto, Mafer no coincidió con el criterio. STOP estricto.
- [FOCAL](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7783180539): contexto anterior sintético, no nuevo ensayo de continuidad real. La modificación instruccional de Director no resolvió el ajuste; ambos resultados no cumplieron el criterio. Se conserva como antecedente; la corrección actual es la indicada por DIRECCIÓN, no aquel ensayo.

No se acredita handoff fiable para ajustes, control de costes o seguridad de producción. R-002 abierto, NAKED 0.1 inalterado. Las autorizaciones previas están consumidas. La nueva sesión requiere confirmación específica local, Free Endpoint y clave temporal nueva; no repetir si STOP. Presupuesto incremental $0 MXN.

## Demostración final supervisada

`accept-team.mjs` es solo aceptación externa a los agentes, con hooks nativos de observación; no fabrica ni modifica respuestas. `COMPLETE` significa dos turnos estructuralmente completos, no PASS semántico. EXECUTION revisa el encargo a Mafer, instrucciones y contexto sintéticos pertinentes, trabajo y salida final. No sumar el uso de padre y subagente como coste sin conciliación.

En WSL, con el checkout limpio, sincronizar la rama `execution/r002-native-team` mediante GitHub CLI existente y situarse en el SHA revisado que indique EXECUTION. No modificar configuración global de Git ni instalar dependencias. Seleccionar tres nombres ficticios de una palabra y prioridades enteras diferentes, y cambiar una a un valor distinto de las otras. Ejecutar una sola vez, con clave gratuita únicamente tras confirmar autorización y revocación anterior. Revocar aun si STOP.

```bash
(
set -o pipefail
cd ~/autarka-reborn/harness || exit 1
ulimit -c 0
node="$HOME/.local/opt/node-v24.22.3-linux-x64/bin/node"
read -r -p "Tres tareas ficticias con prioridades distintas (ej. ventas=7 compras=3 limpieza=5): " tasks </dev/tty
read -r -p "Cambia una prioridad (ej. ventas=1): " change </dev/tty
read -r -p "Clave anterior revocada, Free Endpoint sin cobro y autorizas hasta 6 inferencias nuevas (SI/NO): " consent </dev/tty
[ "$consent" = "SI" ] || exit 1
report=$(
  /usr/bin/env -i /usr/bin/systemd-ask-password --echo=no --timeout=90 -n "Pega la nueva clave NVIDIA temporal" </dev/tty |
  /usr/bin/env -i HOME=/nonexistent MASTRA_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 \
    "$node" --permission --allow-fs-read="$PWD" reborn-native/accept-team.mjs "$tasks" "$change" 3>&1 1>/dev/null 2>/dev/null
)
rc=$?
report=$(printf 'AUTARKA | R002 FINAL\nSHA: %s\nCONFIRMACION LOCAL: SI\n%s\nEXIT: %s\n' "$(git rev-parse HEAD)" "${report:-SIN REPORTE}" "$rc")
printf '%s\n' "$report"
printf '%s' "$report" | iconv -f UTF-8 -t UTF-16LE | /mnt/c/Windows/System32/clip.exe &&
  echo "RESULTADO COPIADO" || echo "COPIA NO DISPONIBLE"
echo "Revoca la clave temporal ahora. No repitas la sesion."
exit "$rc"
)
```

### Resultado final observado · 16/12/2026

[Dictamen semántico EXECUTION](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7783542093) sobre SHA `9ac31288dc99b3965f5080cb3f7fcf742ddef863`: COMPLETE estructural, dos turnos, una delegación y una devolución por turno. T1: los tres valores se conservaron en el handoff y ambas respuestas, pero la lista inicial ordenó 3 antes de 2 y Director no detectó el error. T2: el usuario cambió solo ventas a 1, handoff incluyó valores completos y ambos agentes devolvieron el orden correcto 1, 2, 3 sin modificar los otros valores. Se acredita colaboración y ajuste de contexto real; no se afirma revisión infalible ni PASS semántico integral de la sesión. La autorización está consumida, revocación por confirmar en #2. No repetir; decisión de aceptación acotada pendiente en #2. Esta actualización es exclusivamente documental.
