# R-002 | Referencia parcial del equipo nativo

**Estado: candidata, no liberada.** `team.mjs` separa la configuración de Agent de la prueba temporal REAL-002. No modifica `agent.mjs` (NAKED 0.1). Se mantiene el modelo homologado, Mastra Core 1.89.0 y Memory 1.44.0 ya instalados en harness. No contiene gestor de agentes, transporte, validación de texto ni persistencia propia.

- `crearEquipo(apiKey)`: dos instancias oficiales Agent con identidad diferenciada y memoria RAM del Director.
- `turnoDirector(director, thread, prompt, abortSignal, delegation)`: ciclo oficial de delegación de Mastra mediante `agents` y `prepareStep`. El primer paso exige la herramienta de Mafer, el posterior deshabilita herramientas. El argumento delegation admite los hooks oficiales de observación/limitación ya usados en el ensayo; el llamador experimental debe conservar el límite de una delegación por turno.
- La instrucción de ambos agentes corresponde al caso sintético de prioridades de REAL-002; no constituye instrucciones universales de oficina.

## Evidencia y alcance

El código de esta extracción no se ha ejecutado como archivo versionado. Conserva la ruta y configuración de REAL-002 comprobada en WSL; sintaxis revisada, no afirmar integración final de R-002 por ello.

- [Offline inicial](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7782830829): fetch ficticio; transporte y delegación nativos.
- [REAL-002](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7783099151): T1 real PASS, Mafer ordenó y Director devolvió el resultado correcto; segundo turno Director correcto, Mafer no coincidió con el criterio. STOP estricto.
- [FOCAL](https://github.com/AdolfoCampos/autarka-reborn/issues/2#issuecomment-7783180539): contexto anterior sintético, no nuevo ensayo de continuidad real. La modificación instruccional de Director no resolvió el ajuste; ambos resultados no cumplieron el criterio. Se conserva como antecedente, no se incorpora dicha modificación al candidato.

No se acredita handoff fiable para ajustes, control de costes o seguridad de producción. R-002 abierto, NAKED 0.1 inalterado. No repetir llamadas ni obtener claves con esta documentación: autorizaciones usadas; nuevas interacciones requieren alcance autorizado. Presupuesto incremental $0 MXN.
