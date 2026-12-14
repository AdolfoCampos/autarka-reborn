# Referencia operativa de límites de proveedores

Custodia: EXECUTION; revisión arquitectónica: DIRECCIÓN. Consultar antes de preparar encargos con inferencia externa. Este registro de observaciones no autoriza tráfico, credenciales, cambio de proveedor, plan de pago ni gasto.

## Groq — Personal / Default Project

**Evidencia del fundador:** captura de Organization Limits, 13/12/2026, aproximadamente 19:02 hora de México. Panel: [Groq Console — Limits](https://console.groq.com/settings/limits). El selector Show Current Project Limits estaba desactivado: son límites base de la organización, no una comprobación de restricciones específicas del proyecto. El panel indica que los límites pueden personalizarse por proyecto.

| Modelo | RPM | RPD | TPM | TPD |
|---|---:|---:|---:|---:|
| openai/gpt-oss-120b | 30 | 1000 | 8000 | 200000 |
| openai/gpt-oss-20b | 30 | 1000 | 8000 | 200000 |

RPM/RPD: solicitudes por minuto/día. TPM/TPD: tokens por minuto/día. El segundo modelo se registra únicamente como referencia observada, no como alternativa aprobada.

## Coste y antecedentes

Capturas de Usage del 13/12/2026, All projects, Activity últimos 30 días: actividad histórica del modelo openai/gpt-oss-120b on_demand. Cost muestra USD 0.03 proyectados y aviso de que no se facturará hasta actualizar el plan. Conciliación económica favorable según aviso, conciliación técnica parcial; no es factura auditada ni atribución exacta por sesión. Evidencia en [Issue #1, comentario 7684127546](https://github.com/AdolfoCampos/autarka-reborn/issues/1#issuecomment-7684127546). REV03 histórico: 2 errores 429 y truncamiento; no repetir por rutina. Presupuesto incremental autorizado $0 MXN.

## Reutilización y control

- Usar esta línea base fechada sin pedir capturas repetidas en cada encargo. No asumir permanencia contractual ni cuota restante. Revisar ante cambio de modelo, proveedor, plan, organización/proyecto, discrepancia o antes de una inferencia si la vigencia aplicable no se puede acreditar con evidencia disponible. Comprobar límites efectivos del proyecto una vez, si aplica.
- Las cuotas son techos del proveedor, no presupuesto autorizado ni controles implementados. Mantener margen, contar contexto y solicitudes auxiliares, evitar concurrencia, fallback y reintentos automáticos. STOP ante 429, truncamiento, uso desconocido o cargo inesperado.
- El ensayo futuro de R-001.3 se propuso con 2 solicitudes totales, máximo 1024 tokens de entrada y 512 de salida por solicitud, 3072 acumulados, separación mínima 65 s, timeout 30 s por llamada/180 s total; son límites propuestos no comprobados en runtime. Referencia: [harness/README.md](../harness/README.md) y #15. Requiere controles efectivos y autorización expresa antes de tráfico.
- No almacenar API keys, datos reales ni cuerpos sensibles. No generar una clave, actualizar plan ni realizar llamadas por este registro.

## Aclaración sobre límites del proyecto — 13/12/2026
El fundador informa que Show Current Project Limits no es interactivo y entiende que no existen límites personalizados. La documentación oficial de Groq ([Projects, Rate Limit Management](https://console.groq.com/docs/projects), consultada el 13/12/2026) confirma que un proyecto sin límites personalizados hereda los de la organización; los personalizados solo pueden reducirlos. No confirma por sí sola la causa exacta del interruptor deshabilitado ni la configuración privada de Default Project. Se adopta la línea base de organización como hipótesis operativa razonable para preparar controles offline, sin modificar configuración ni exigir capturas repetidas. La disponibilidad restante depende de actividad compartida y no se presume. Ante discrepancia o antes de tráfico si persiste incertidumbre material, verificar configuración aplicable por lectura, no crear límites para probar.
