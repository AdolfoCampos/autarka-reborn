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

## R-001.5 · Preparación supervisada, solo offline

[Contrato #20](https://github.com/AdolfoCampos/autarka-reborn/issues/20) y [dictamen de DIRECCIÓN](https://github.com/AdolfoCampos/autarka-reborn/issues/1#issuecomment-7684856262). **Admisión real bloqueada.** Desde la raíz, con el grafo verificado, ejecutar `cd harness && python3 -u check.py`. Para este incremento rige exclusivamente la autorización de #20. Se mantienen el filtro seccomp, el entorno mínimo y el transporte sintético de #17.

### Evidencia reproducible

- [SQLite de Node](https://nodejs.org/docs/latest-v24.x/api/sqlite.html). Verificado con Node 24.22.3 y SQLite 3.54.1. En una carpeta temporal nueva, la fase seed de restart.ts prepara permisos ficticios una sola vez. Solo guarda ID sintético, estado y reserva. Un UPDATE condicional en autocommit consume ready y reserva 1536 antes de la primera entrega. Solo la instancia ganadora puede sumar la segunda reserva hasta 3072. Dos inicios solapados producen una entrega. El cierre deja closed y una salida abrupta deja spent, ambos irrecuperables. El lanzador exige código 23 al interrumpir el proceso en el transporte y verifica en otro proceso que no se recuperan reservas ni se envía con identidad ausente. El adaptador integrado utiliza el mismo archivo. Al terminar se elimina el directorio. Esta prueba no concede permisos reales ni protege contra sustitución del archivo. Una autorización futura debe emitirse por separado en almacenamiento persistente protegido, sin ejecutar seed.
- Tiempo. Se conserva el reloj virtual para las fronteras de #17. El perfil fijo es 65 s entre inicios, 30 s por llamada y 180 s globales. El caso 429 usa el perfil nativo. performance.now, temporizadores y AbortController se prueban también con separación de 20 ms y plazos reducidos de 40 ms frente a 1000 ms. Se verifican transporte pendiente, lectura pendiente y espera entre turnos, sin reintentos. Solo se acredita cancelación local.
- Entrada. [Harmony](https://github.com/openai/harmony/blob/abd677f7ac962629c808197caa1feb9e3e95d2b0/docs/python.md) permite renderizar con HARMONY_GPT_OSS y render_conversation_for_completion hasta el rol assistant. No está instalado. Sin plantilla efectiva y sobrecarga de Groq verificadas no hay cota defendible del contexto completo. La prueba asigna costes ficticios a mensajes Unicode y comprueba admisión a 1024 y rechazo al añadir historial. No cuenta tokens reales. Solicitar a DIRECCIÓN la plantilla y codificación exactas o cota oficial. Solo si coinciden, pedir autorización específica para Harmony y vocabulario fijados y cotejar vectores completos, incluidos roles, sistema y prefijos.
- Salida. El [SDK oficial de Groq](https://github.com/groq/groq-typescript/blob/c0f7d7dea69659edb64486f4a53aea9ae541d957/src/resources/chat/completions.ts#L1992-L2023) confirma la deprecación descrita en el dictamen sobre [API](https://console.groq.com/docs/api-reference) y [razonamiento](https://console.groq.com/docs/reasoning). El adaptador empaquetado emite max_tokens=512. La prueba exige ese campo exacto. Los eventos sintéticos separan rol, texto, fin y uso en x_groq. Se rechazan error, truncamiento, fin incompleto y uso ausente o excesivo. El razonamiento forma parte del total de salida aunque no se muestre. Antes de conectar, exigir confirmación oficial del techo inclusivo para el modelo o autorizar un ajuste mínimo verificado a max_completion_tokens. Quedan pendientes el formato SSE efectivo y la contabilización del servidor.

### Condiciones previas a cualquier conexión

El entorno informa red restringida y registry.npmjs.org. Los [controles de Codex Cloud](https://developers.openai.com/codex/cloud/internet-access) descritos por DIRECCIÓN para dominios y métodos no acreditan filtrado de ruta. No se modificó la red. Solicitar una verificación separada de una frontera con denegación predeterminada y sin salida directa alternativa. Con un destino de prueba controlado y sin credenciales, verificar certificados y nombre TLS, permitir únicamente POST al host y ruta exactos de #17 y rechazar otro método, ruta, consulta, redirección, certificado inválido y salida directa. Exigir evidencia de cada rechazo antes de considerar tráfico. Si no existe ese control, elevar a DIRECCIÓN la autorización mínima para un intermediario restringido.

Aplicar el [registro económico](../docs/PROVIDER-LIMITS.md). Los USD 0.03 proyectados y el aviso histórico de no cobro no prueban saldo actual. Conciliar la atribución pendiente de REV03 o elevar las diferencias de Activity/Cost a DIRECCIÓN para resolución expresa. Confirmar plan sin facturación, cuota efectiva restante compartida y del proyecto, privacidad y retención. Solo con aceptación y autorización nueva del fundador, custodiar temporalmente la clave fuera de repositorio, chat y registros, revocarla incluso ante fallo y cotejar Activity/Cost antes y después. Mantener $0 MXN incremental.

## R-001.5 · Delta de calibración offline tras el PR #21

[Contrato y ratificación del fundador](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7685666982). Ejecutar desde la raíz `cd harness && python3 -u check.py --calibration` sobre la instalación existente. El modo focal compila y ejecuta solo el delta. **No habilita tráfico real.**

- El lanzador aplica seccomp a ambos procesos y los comunica por dos pipes heredados. Una línea JSON por turno, hasta 768 bytes de petición y 32.768 de respuesta antes del delimitador. El agente reutiliza la configuración nativa de #21 y la credencial ficticia no utilizable. Solo pasa el cuerpo del SDK. El intermediario valida el esquema cerrado y controla reserva, historial y transporte. Usa una base SQLite temporal de prueba por escenario y el reloj virtual de #17 con 65.000 ms entre inicios. Se conservan los plazos y mecanismos nativos de #21.
- Solo se admiten el sistema «Ensayo local», «uno», la respuesta exacta observada y «dos» en ese orden. Se mide el JSON completo de mensajes serializado en UTF-8, sin recortar. Máximo 512 bytes, estimación de entrada igual a bytes más 512. Se interpreta discrepancia en ambos sentidos. Incluso un uso inferior al estimado detiene el ensayo. Una respuesta que no cabe en el historial impide el segundo envío. Los 1.024 de entrada y 3.072 acumulados son reservas y umbrales posteriores. El consumo inicial podría superar la estimación antes de detectarse. Esta excepción no acredita un contador exacto ni se extiende fuera de la calibración ratificada.
- Según el [dictamen](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7685190586), se exige max_tokens=512 del SDK y se serializa solo max_completion_tokens=512, reasoning_effort=low e include_reasoning=false. El SSE sintético incluye 500 tokens de razonamiento dentro de los 512 de salida. Ocultarlos no elimina consumo. No hay confirmación de semántica del servidor.
- El destino del transporte inyectado es fijo, sin proxy ni seguimiento de redirecciones. La prueba de nombre TLS usa SAN sintético. No prueba cadena de confianza, conexión ni aislamiento del host. Los procesos comparten usuario y sistema de archivos. Antes de conectar, verificar por separado aislamiento y custodia del intermediario, salida restringida, TLS y ruta exacta. Solo ese intermediario podría custodiar una credencial futura.
- Siguen vigentes las condiciones de cuenta y revocación anteriores. Groq contempla retención excepcional de hasta 30 días según las [fuentes revisadas por DIRECCIÓN](https://console.groq.com/docs/your-data). No presumir ZDR. Exigir conciliación histórica o resolución expresa de DIRECCIÓN de cualquier diferencia no atribuible, cotejo de plan, cuota efectiva restante, privacidad y Activity/Cost antes y después. Sin nueva autorización específica, mantener STOP.
