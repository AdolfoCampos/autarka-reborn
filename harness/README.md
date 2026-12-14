# R-001.2 y R-001.3 · Prueba local de Mastra Agent Harness

[Contrato #11](https://github.com/AdolfoCampos/autarka-reborn/issues/11) · [Transición](../docs/R001-TRANSITION.md) · D-002 sigue condicionada a validación.

## Reproducción

Linux con libseccomp.so.2, Python 3 y Node >=22.13.0. Usar un checkout limpio en el entorno autorizado para el encargo vigente. Desde la raíz:

```sh
set -e
cd harness
python3 verify.py
cache=$(mktemp -d)
npm ci --cache "$cache" --registry=https://registry.npmjs.org --ignore-scripts --no-audit --no-fund --fetch-retries=1 --update-notifier=false
npm ls --all --offline --cache "$cache"
python3 check.py
```

Solo la instalación requiere red al registro autorizado. Detenerse ante cualquier discrepancia. No ejecutar npm en [las referencias](../references/harness-historical/README.md), ni lanzar la plantilla, scripts de dependencias o el módulo de prueba directamente.

## Procedencia y diferencias

Se cotejó el [árbol oficial](https://github.com/mastra-ai/template-agent-harness/tree/32156251455210e7bfe39ecd905d5ad0623d7ad9) y los blobs de manifiesto, agente e índice indicados en #11. El manifiesto coincide como JSON con el histórico y declara Apache-2.0. El árbol carece de LICENSE y lock. Ante la incertidumbre sobre la licencia de la plantilla, la prueba es propia, sin copiar código upstream. Conserva el registro de un Agent en Mastra mediante la API oficial de Core 1.89.0 (Apache-2.0). En `dist/harness/index.d.ts`, Harness es el alias obsoleto de AgentController.

Se preserva el grafo histórico completo por contrato, incluso CLI y adaptadores no usados. La raíz privada reborn-harness conserva versión y engines, fija los nueve paquetes y omite la licencia de la plantilla, scripts de Studio y metadatos ajenos. verify.py coteja ambos SHA-256, el origen HTTPS, formato SRI y la igualdad JSON completa con esas transformaciones. El lock de trabajo usa LF. npm verifica integridad al instalar. No se descargaron todas las variantes opcionales.

## Qué acredita la prueba

check.py compila con TypeScript estricto y verifica el código propio (skipLibCheck omite el interior de declaraciones de terceros). Inicializa el controlador, comprueba su identidad y vínculo con Mastra y consulta su modo por una única petición GET /health. HTTP es un adaptador de diagnóstico propio. No hay rutas de generación. Se destruye el controlador y se espera el cierre de Mastra y del proceso. El diagnóstico de #11 no prueba sesiones, Studio, inferencia, persistencia ni colaboración.

- Solo InMemoryStore. Sin memoria de agente, títulos, tareas periódicas, canales, workspace, shell, web, subagentes ni exportadores. Herramientas integradas deshabilitadas y lista del agente verificada vacía. La resolución de modelo lanza un error. Sin proveedores configurados.
- El lanzador proporciona a Node un entorno mínimo sin credenciales, HOME temporal, DO_NOT_TRACK y MASTRA_TELEMETRY_DISABLED. No inicia CLI ni observabilidad. El control efectivo de salida durante compilación y prueba es seccomp.
- Antes de cada exec, el hijo bloquea socket, connect, bind e io_uring_setup y comprueba la denegación de sockets IPv4, IPv6 y Unix. Si falla, se cancela. Solo el servidor hereda el listener creado por Python en 127.0.0.1 con puerto efímero. El cliente local pertenece al lanzador. No hay preview. El filtro no aísla archivos, otros procesos locales ni la instalación. No usar para código hostil.

## Revisión acotada de dependencias

- Las 659 entradas incluyen 658 declaraciones de licencia. Predominan MIT, Apache-2.0, ISC y BlueOak. Conservar avisos y revisar atribución antes de redistribuir, incluido caniuse-lite (CC-BY-4.0). limiter 1.1.5 carece de campo license. Su LICENSE.txt contiene la concesión MIT de John Hurliman (2011) y exige preservar el aviso.
- Se cotejó SHA-512 contra el lock para los tarballs de Core, limiter, esbuild y fsevents. esbuild 0.28.2 ejecutaría node install.js en postinstall, con verificación de binario y alternativas de instalación npm o descarga HTTPS si falta. fsevents 2.3.3 es opcional de macOS. Aunque el lock marca hasInstallScript, el manifiesto no declara install, preinstall ni postinstall. Su prepublishOnly invoca build con node-gyp. Ninguno fue necesario ni autorizado para ejecución.
- Sin servicio de vulnerabilidades autorizado para enviar el inventario. No se ejecutó npm audit ni se acredita ausencia de vulnerabilidades. El grafo incluye binarios nativos y componentes con capacidad de red. Mantener scripts bloqueados y revisar antes de ampliar el uso.

## R-001.3 · Sesiones nativas con modelo de prueba

[Contrato #15](https://github.com/AdolfoCampos/autarka-reborn/issues/15). Con el grafo instalado basta ejecutar `cd harness && python3 -u check.py` desde la raíz. Si falta, aplicar la instalación anterior únicamente bajo la autorización de #15. Mantener los scripts bloqueados.

El registro y el HTTP 200 de #11 no ejercitan el historial. Por eso check.py compila también session.ts y lo ejecuta antes de la regresión HTTP, en otro proceso con el mismo filtro, entorno mínimo y timeout de 30 s. La sesión no hereda sockets. Una conexión a 127.0.0.1:1 debe fallar con EPERM. Una conexión aceptada o un simple rechazo del puerto hacen fallar la prueba.

- Core 1.89.0 aporta AgentController, Session y MastraLanguageModelV2Mock. Solo el modelo es un doble programado en proceso. No se llama a proveedores. La prueba compara los eventos de texto de Session.subscribe con las respuestas programadas y examina los prompts capturados en doStreamCalls. Exige tres llamadas de streaming sin herramientas y ninguna llamada a doGenerate.
- Dos sesiones comparten el mismo recurso sintético. En A, el segundo sendMessage envía solo «continuar». El prompt debe incluir el primer mensaje y la respuesta anterior, con sus roles y el mismo hilo. B abre un hilo distinto y su entrada debe excluir todo marcador de A.
- Memory 1.44.0 conserva contexto reciente sobre InMemoryStore. Sin títulos generados, recuperación semántica, memoria de trabajo ni observacional. Se comprueba la baja de cada sesión con deleteSession, getSession y una segunda baja negativa, seguida de destroy y shutdown. La baja retira la sesión activa. No acredita borrado del historial, persistencia tras reinicio, inteligencia, control de acceso entre usuarios ni aislamiento completo del sistema.

### Propuesta separada de ensayo real · Sin autorización de ejecución

1. EXECUTION debe conciliar primero Activity/Cost del recorrido histórico parcial (dos 429 y truncamiento) y acreditar con el fundador cuota, tarifa, retención y coste incremental de $0 MXN sin créditos adicionales. No se presume vigente ningún proveedor, modelo ni clave. Exigir autorización nueva para identidad, adaptador oficial, credencial temporal mínima y destino HTTPS exclusivo. Mantener intacta la prueba aislada.
2. Usar AgentController.createSession, Session.sendMessage y subscribe con un solo hilo sintético de dos turnos. Revisar las firmas del adaptador autorizado. Imponer maxSteps=1, defaultOptions.modelSettings.maxRetries=0 y cero reintentos también en el adaptador y transporte. Sin herramientas, títulos, fallback ni solicitudes auxiliares. Verificar los topes y cancelación antes de habilitar red.
3. Contar en el transporte como máximo dos solicitudes totales secuenciales. Separar inicios al menos 65 s o más si la cuota lo exige. Abortar a los 30 s por llamada o 180 s globales. Limitar entrada a 1.024 tokens por solicitud con historial e instrucciones, salida a 512 incluido razonamiento, total a 3.072. Si no se puede contar, imponer o conciliar cualquier límite, detenerse.
4. Ante 429, truncamiento, timeout, error, uso desconocido o respuesta incompatible, cancelar el ensayo sin repetir. Registrar solo correlación, tiempos, número de solicitudes, estado, motivo de fin y uso. Sin claves ni contenido en logs. Cerrar sesión y controlador, revocar la credencial temporal y cotejar consumo y coste antes/después con el panel oficial, incluso ante fallo. Sin conciliación y coste cero comprobados, dejar pendiente la aceptación.

## R-001.4 · Admisión y transporte exclusivamente offline

[Contrato #17](https://github.com/AdolfoCampos/autarka-reborn/issues/17) · [Referencia operativa y conciliación histórica](../docs/PROVIDER-LIMITS.md)

**Tráfico real bloqueado.** Desde la raíz, con el grafo instalado, ejecutar `cd harness && python3 -u check.py`. Si se requiere reinstalar bajo la autorización de #17, aplicar únicamente el npm ci fijado arriba. El lanzador verifica el grafo y compila las pruebas. Vuelve a ejecutar #15 y #11 porque comparten lanzador. El nuevo proceso se ejecuta con el mismo filtro, entorno mínimo y límite de 30 s, sin listener heredado. No ejecutar los módulos directamente.

### Qué se comprueba

- `require.resolve('@ai-sdk/groq')` falla con MODULE_NOT_FOUND. Core 1.89.0 ya empaqueta el adaptador oficial 4.0.74. Su package.json identifica el alias groq-v7 y en dist/netlify-rv7wALha.js la rama groq usa createGroq. Se usa la configuración pública de modelo de Agent con providerId groq y API chat, sin importar archivos internos. La prueba sustituye fetch antes de cargar Core y descarta el original. Solo admite la credencial ficticia fija. El transporte inyectado recibe una señal de cancelación, nunca cabeceras ni credenciales.
- Una sesión nativa envía dos turnos. Se comprueban las respuestas a través de eventos y la continuidad del hilo y del historial en el cuerpo serializado. El mismo control intercepta cada intento del adaptador. Solo acepta POST a `https://api.groq.com/openai/v1/chat/completions`, modelo `openai/gpt-oss-120b`, mensajes de texto previstos, stream y `max_tokens: 512` observado. Rechaza campos adicionales, herramientas y desvíos. No existe envío HTTP ni seguimiento de redirecciones.
- Cada turno concede un permiso consumible. Un ensayo admite dos inicios, uno en vuelo, y reserva 1.536 por intento antes del transporte sin devolución. La prueba avanza un reloj monotónico virtual, sin dormir. Rechaza separación inferior a 65 s. Los vencimientos a 30 s por solicitud o 180 s desde la creación incluyen lectura y espera dentro del plazo aplicable. SIGINT cancela ambos escenarios. El control no tiene reinicio. Cada escenario es independiente y efímero.
- Se valida un subconjunto SSE de prueba, acotado y almacenado hasta EOF antes de devolverlo al adaptador. Exige texto, fin stop, uso entero coherente de x_groq y terminador DONE. Solo se conservan contadores numéricos como métricas. Los valores 400 + 10 por turno son ficticios. No se registran cuerpos, razonamiento, claves ni cabeceras. Un escenario nativo separado devuelve 429 con Retry-After y exige un solo intento.
- Las pruebas directas de admission.ts en offline.ts verifican STOP, número de entregas y reserva retenida ante concurrencia, petición auxiliar, destino, redirección, modelo, límites, uso desconocido o excesivo, truncamiento, desconexión, cancelación y vencimiento con lectura pendiente. El techo reducido de 3.071 permite probar el rechazo acumulado independientemente del tercer intento.

### Condiciones pendientes para DIRECCIÓN y EXECUTION

1. El contador inyectado es sintético. El grafo actual no acredita un tokenizador ni una cota superior para el formato completo de este modelo. Requerir una solución oficial validada contra la plantilla exacta (sistema, historial y formato incluidos) antes de admitir hasta 1.024 de entrada. Comprobar en documentación vigente que el parámetro enviado limita a 512 incluyendo razonamiento. El uso posterior no demuestra límites preventivos. No ampliar dependencias sin aprobación.
2. Antes de conectar, exigir autorización nueva y consumible que sobreviva a reinicios, reloj monotónico real con cancelación efectiva y límites de extremo a extremo. Verificar el formato de streaming y errores del proveedor, cero reintentos en todas las capas y bloqueo de redirecciones. Exigir aislamiento de salida por defecto denegada con intermediario autorizado que compruebe TLS, host, método y ruta exactos. La validación local de URL por sí sola no aísla un proceso conectado. No relajar el filtro actual.
3. Confirmar plan sin facturación, cuota efectiva y restante del proyecto y actividad compartida. Los techos históricos de organización no prueban disponibilidad. Resolver la conciliación técnica parcial de REV03 y confirmar $0 MXN incremental. Sin cargo ni créditos adicionales. Revisar privacidad y retención con datos sintéticos y prever custodia temporal de mínimo privilegio fuera de repo, chat y logs. No generar credenciales ahora.
4. Para un ensayo futuro autorizado, registrar solo correlación, tiempos, estado, motivo de fin, uso y valores numéricos permitidos de cuota. Ante incertidumbre, 429 o truncamiento, detener sin repetir. Cerrar sesiones, revocar la credencial temporal y conciliar Activity/Cost antes y después incluso ante fallo. Sin evidencia suficiente, no declarar aceptación.
