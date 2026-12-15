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

El intermediario emite un resumen numérico por ensayo en stderr, también al detenerse. Cada intento incluye bytes, estimación, reserva acumulada, estado HTTP y resultado. Si el uso es coherente, conserva entrada, salida, total, tokens de razonamiento informados (incluidos en la salida) y diferencia firmada (entrada observada menos estimación). Un valor desconocido se indica con `null`. Una diferencia positiva o negativa conserva la medición y produce STOP antes de entregar la respuesta. No se añaden mensajes ni métricas a SQLite.

## R-001.5 · NVIDIA NIM offline

[Encargo 7728703238](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7728703238). **Sin autorización de tráfico.** Desde la raíz con el grafo ya instalado, ejecutar `cd harness && python3 -u check.py --nim`. Incluye verify.py, compilación estricta del código propio, pruebas de NIM y regresiones afectadas de Groq, admisión, reloj y SQLite. Omite el diagnóstico HTTP y las sesiones con el doble de modelo independiente. `--calibration` conserva la prueba focal de Groq.

### Evidencia y supuestos

- En @mastra/core 1.89.0, dist/provider-registry-BhgFNR0Z.js contiene el proveedor nvidia, URL y candidato exactos. El gateway de dist/netlify-rv7wALha.js usa createOpenAICompatible de @ai-sdk/openai-compatible 2.0.88 empaquetado. native.ts usa la API pública de Agent con providerId nvidia y chat. Se reemplaza fetch antes de importar Mastra. El agente exige la credencial ficticia y el POST exacto a `https://integrate.api.nvidia.com/v1/chat/completions`. Por los pipes solo pasa el cuerpo. El intermediario comprueba modelo `nvidia/nemotron-3.5-lightning-30b-a3b`, messages, stream y max_tokens=512. Añade exclusivamente reasoning_budget=128 como supuesto de prueba, sin parámetros específicos de Groq, herramientas ni salida estructurada.
- La [referencia de inferencia](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer) según el [cotejo de DIRECCIÓN](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7726530124) y EXECUTION documenta SSE, [DONE], max_tokens, reasoning_budget y posibilidad de 202. El formato exacto de los eventos y la contabilidad siguientes son hipótesis locales. Se prueban deltas de texto, UTF-8 fragmentado y final stop con un solo uso en usage, en el final o en evento separado. Se presupone que completion_tokens incluye reasoning_tokens, sin sumarlos dos veces. Se rechazan razonamiento textual, desglose ausente, uso duplicado o incoherente, errores y truncamiento. Solo se entrega al SDK el stream validado completo. 202 termina sin sondeo y 429 sin reintento.
- Un hilo y dos intentos como máximo. Cada entrega comprueba 1536 reservados en SQLite antes de responder. El perfil 65 s entre inicios, 30 s por llamada y 180 s global se comprueba rechazando un segundo envío inmediato. La prueba positiva entre procesos usa tiempos nativos reducidos de 65 ms, 3 s y 18 s respectivamente. Se prueban vencimientos de lectura pendientes a 40 ms. La cancelación local no acredita cancelación remota.
- El grafo no aporta un tokenizador acreditado para la plantilla efectiva. Solo para fixtures se exige JSON de mensajes de hasta 512 bytes UTF-8 y se estima bytes + 512. Cualquier diferencia detiene el ensayo. Los objetivos de 1024 de entrada, 512 de salida y 3072 acumulados no son garantías preventivas. No se transfiere la excepción Groq. Antes de conectar se exige acreditar plantilla, conteo, validez del presupuesto de razonamiento, límite inclusivo y uso efectivo.

### Pendientes ajenos a la simulación

Los dos procesos comprueban EPERM bajo seccomp. Se prueba SAN sintético, sin TLS real. Comparten usuario y archivos. Antes de tráfico, verificar identidad separada, aislamiento de archivos, WSL/interop, almacenamiento protegido, custodia temporal exclusiva del intermediario y revocación, TLS y salida denegada salvo ruta fija sin proxy alternativo ni redirecciones. No se modificó WSL.

[Cuenta Developer](https://docs.api.nvidia.com/nim/docs/product) solo para desarrollo y prototipos. El [catálogo](https://build.nvidia.com/nvidia/nemotron-3-5-lightning-30b-a3b) y hasta 40 RPM anunciadas no acreditan acceso autenticado, TPM, RPD, cuota restante, privacidad, retención ni coste. Excluir datos personales y confidenciales. Verificar cuenta, plan sin cargos, cuotas y conciliación antes/después. El [antecedente Groq](../docs/PROVIDER-LIMITS.md) conserva atribución técnica parcial separada de NIM. Elevar discrepancias a DIRECCIÓN. Cualquier ejecución real exige verificar estos mínimos y obtener nueva autorización específica.

## R-001.5 · Lanzador transitorio de prueba DynamicUser

[Autorización de alcance](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7729722641) y [antecedente local](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7729694254). Solo NIM offline. El ensayo preliminar no acredita la integración.

### Revisión y ejecución

Desde un checkout revisado en Linux x86-64, con Python ≥3.11, libseccomp, Node v24.22.3 y el grafo existente. Sin instalar nada. Como usuario ordinario, desde la raíz:

```sh
cd harness
python3 -Bu check.py --dynamic-check
```

Verifica referencias, compila bajo seccomp, obtiene un inventario con registerHooks en una calibración aislada y ejecuta seis escenarios con el agente real desde la copia temporal. Comprueba la construcción del comando y fallos del supervisor (ejecutable ausente, timeout, recolección de hijos y rechazo de unidad/modo ajenos). Usa /tmp. Ambos procesos conservan la misma identidad. No invoca sudo ni acredita systemd.

**Solo en WSL tras revisión de EXECUTION del diff y del comando**, con PID 1 systemd 259, checkout y HOME en /home, desde harness, en la terminal local del fundador. Si la política existente requiere autenticación, validar sudo en esa terminal antes de la prueba con `sudo -v`. No pasar contraseñas al lanzador. Ejecutar exclusivamente:

```sh
python3 -Bu check.py --dynamic-local
```

No anteponer sudo a Python. La comprobación previa detiene el modo local si faltan capacidades. El supervisor no acepta opciones de unidad, rutas ni comandos desde los mensajes. Revisar en [dynamic_user.py](dynamic_user.py) las constantes PROPERTIES, HOST, service y pair. Para cada escenario únicamente genera esta invocación privilegiada, como vector sin shell (campos entre ángulos generados por el supervisor):

```text
/usr/bin/sudo -n /usr/bin/systemd-run --system --quiet --wait --pipe --collect
  --service-type=exec --expand-environment=no --unit=reborn-<16 hex>.service
  <una opción --property= por cada entrada fija de PROPERTIES>
  --property=BindReadOnlyPaths=/var/tmp/reborn-<8 caracteres>/app:/run/reborn:norbind
  --property=RuntimeMaxSec=<25s o 3s en timeout>
  -- /usr/bin/env -i LC_CTYPE=C.UTF-8 HOME=/tmp NODE_ENV=test DO_NOT_TRACK=1 MASTRA_TELEMETRY_DISABLED=1
  /usr/bin/python3 -I -B -S /run/reborn/guard.py <modo> <uid> <gid> <pid broker>
  <directorio privado broker> <inode namespace usuario> <inode namespace red> <SHA-256 copia>
```

La unidad ejecuta env, Python y Node con DynamicUser. Ningún script del repositorio se ejecuta como root. El servicio recibe tres pipes sin TTY, dos para el protocolo y stderr para diagnóstico. Se exige el entorno exacto antes de reemplazar la guarda mediante execve. No se entrega el contenido del señuelo. El identificador ficticio del SDK sigue siendo el de #23.

### Integridad de Node.js v24.22.3

El modo explícito fija el SHA-256 de `bin/node` tanto en la comprobación previa como en la copia temporal. Una discrepancia detiene el ensayo. No se elige el perfil por el valor observado.

| Modo | Referencia | SHA-256 del ejecutable |
|---|---|---|
| `--dynamic-check` | Cloud, referencia conservada del PR #24 | `acbe4b8d9153b841ed0697cbfc4f93e767386620edb745ab9358306c0a6f31aa` |
| `--dynamic-local` | WSL, [Node.js oficial Linux x64](https://nodejs.org/dist/v24.22.3/) | `a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01` |

[EXECUTION registró el cotejo del fundador](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7730404899). Se verificó el tarball Linux x64 contra SHASUMS256.txt del mismo origen HTTPS y se comparó la huella del ejecutable extraído con la del instalado en WSL. No se verificó una firma independiente. La diferencia de huellas no determina la procedencia del binario Cloud.

En Cloud, desde harness, `python3 -B -m unittest -v test_node_integrity` prueba ambas referencias a nivel lógico y modifica un bit en una copia temporal del Node de Cloud sin ejecutarla. La integración local con systemd requiere su propia ejecución en WSL tras revisión.

### Qué comprobar

- El supervisor sin privilegios usa umask 0077. Comprueba el binario por SHA-256 y los paths y bytes de las dependencias cargadas (477 módulos y 40 manifiestos) contra la referencia de Node del modo seleccionado y la huella común DEPS. Se añade únicamente Node, tres JS compilados, package.json y guard.py. Se comprueban rutas canónicas, enlaces, modos y hashes durante la copia. Directorio exterior 0700, árbol interior 0555, archivos 0444 salvo Node 0555. El servicio vuelve a comprobar el árbol y el montaje de solo lectura. Un binario distinto, incluso con la misma versión, exige STOP y cotejo con EXECUTION. Las huellas comparan con lo probado, sin acreditar procedencia criptográfica del proveedor.
- El broker conserva seccomp, identidad del usuario ordinario, directorio temporal 0700, señuelo aleatorio y SQLite 0600 por caso. [guard.py](guard.py) comprueba UID/GID temporales diferentes en el mismo namespace de usuario, grupos, capacidades, NoNewPrivileges, seccomp, namespace de red distinto, descriptores, denegación de escritura de código y apertura de archivos privados por ruta conocida. Comprueba /proc del broker, señales, rutas WSL, sockets IPv4/IPv6/Unix, socketpair, connect, bind, unshare e io_uring_setup (425 en x86-64). Debe aparecer Guard OK con identidades y modo en cada unidad.
- ProtectProc=invisible oculta procesos de otros usuarios. RestrictNamespaces restringe creación y cambio de namespaces. Se deniegan también setns, unshare, montaje y depuración. PrivateDevices, PrivateTmp, ProtectHome, ProtectSystem y las restricciones del kernel complementan la identidad. /run se sustituye por tmpfs de solo lectura con la copia montada explícitamente. Se ocultan /mnt, /init y rutas auxiliares de WSL. Fuentes oficiales v259 de [systemd.exec](https://github.com/systemd/systemd/blob/v259/man/systemd.exec.xml) y [systemd-run](https://github.com/systemd/systemd/blob/v259/man/systemd-run.xml). Si falla una protección, detenerse y comunicar unidad, modo y error saneado. Revisar compatibilidad en el entorno autorizado sin retirar la propiedad.
- Éxito de dos turnos con 3072 reservados. 429, uso ambiguo y cancelación durante entrega retienen 1536. IPC inválido y EOF previo a entrega conservan cero. Se comprueba SQLite tras el cierre, sin reenvíos ni texto parcial. Se mantienen límites 768/32768, perfil fijo y reloj reducido de #23. Solo en local se añaden fallo de exec del agente dentro del servicio (127) y SIGTERM por RuntimeMaxSec a los 3 s en la guarda. Ambos esperan EOF y cero entregas.

### Limpieza y alcance

El supervisor cierra pipes, recoge los procesos y comprueba con systemctl list-units y /run/systemd/transient la desaparición de cada unidad después de --collect. Si persiste, la única limpieza privilegiada prevista es `/usr/bin/sudo -n /usr/bin/systemctl --system stop reborn-<16 hex>.service` para el nombre exacto impreso por esa corrida. Volver a comprobar su ausencia. Los temporales se retiran al salir. Ante interrupción irrecuperable como SIGKILL, inspeccionar la unidad exacta y los temporales propios antes de cualquier limpieza. No borrar por patrón ni cambiar permisos de HOME. No hay instalación de servicio ni cambios de host.

Se presupone confiable el usuario que prepara y revisa los artefactos, junto con el kernel y systemd. Las comprobaciones cubren rutas y permisos concretos, sin demostrar aislamiento universal de Windows, inmunidad frente a código hostil, ni protección frente a otros procesos del mismo propietario. No se usa Bubblewrap. Siguen pendientes la custodia real, almacenamiento duradero, TLS, cuotas, privacidad, semántica de tokens y tratamiento histórico Groq. Sin autorización de tráfico.

### Diagnóstico de fallos del supervisor

[Corrección 7730658847](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7730658847). En Cloud, desde harness, ejecutar `python3 -Bu check.py --diagnostics` y `python3 -Bu check.py --dynamic-check`. El primer modo usa el supervisor y el broker NIM compilado bajo seccomp. Una guarda simulada informa de un fallo de identidad y sale con 17 antes de enviar nada. El broker recibe EOF, sale con 1 y conserva cero reservas en SQLite. La prueba exige ambos códigos y la etapa original. También comprueba la guarda real sin identidad separada, texto arbitrario en ambos canales, arranques fallidos, plazos de ambos procesos y limpieza. No invoca sudo.

El supervisor drena simultáneamente ambos stderr y mantiene los dos pipes de protocolo separados. Por proceso considera solo líneas completas en los primeros 8192 bytes, con un byte adicional para detectar truncamiento. Descarta el resto y libera los búferes tras extraer los campos permitidos. La guarda comunica una etapa fija de STAGES y, cuando está disponible, un errno reconocido. Se distinguen la comprobación de identidad, cada namespace, pipe, familia de socket, syscall, ruta protegida, lectura o escritura privada y las verificaciones del montaje y de la copia. El supervisor reconoce la prueba de éxito, SIGTERM y categorías acotadas de sudo, systemd-run y Node. El broker aporta estado y reserva sintéticos cuando hay un resumen reconocido.

Ante STOP se muestran por separado `agente` (proceso supervisado, systemd-run en local) y `broker`. NA indica que no se inició, un valor negativo indica señal en el proceso observado. Los cierres forzados pueden reflejar al supervisor. Se añade la fase de arranque o timeout y cualquier error al recoger procesos o retirar la unidad. Un EOF del broker no identifica por sí solo el origen del fallo.

Las líneas no reconocidas, incompletas o fuera del límite, el detalle que systemd-run omite y los datos nunca emitidos no se recuperan. Los diagnósticos son indicios, no autorización para retirar protecciones. El diagnóstico posterior de libffi se documenta al final de esta sección. Tras revisión de EXECUTION se conserva el mismo comando local y el mismo alcance de sudo.

### Descriptores antes de ejecutar el agente

[Encargo 7731137590](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7731137590). La guarda mínima de WSL terminó con tres pipes y ningún FD adicional. Usó un script temporal y capture_output. [La unidad del Harness](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7731025299) ejecutó la guarda con sus imports y controles previos, stdin y stdout conectados al broker y stderr supervisado. Su STOP ocurrió después de comprobar los pipes 0, 1 y 2. Esa evidencia no distingue un descriptor vivo de un error de inspección.

El modo existente `--dynamic-local` incorpora un diagnóstico en la misma etapa, sin inspeccionar contenidos ni resolver enlaces. El supervisor admite una línea FD inicial y una FD final de campos cerrados en el límite existente de 8192 bytes más el indicador de truncamiento. Conserva por separado el STOP, los códigos de los procesos y la limpieza.

- `FD ok ebadf=1` indica que una entrada mayor que 2 ya estaba cerrada al hacer el primer fstat. La enumeración de /proc/self/fd puede observar su propio descriptor antes de cerrarlo. El contador no atribuye el origen de una entrada concreta.
- `FD vivo fd=3 tipo=pipe stdio=010 heredable=1 cloexec=0 ebadf=0` es un ejemplo de prueba. Los tres bits corresponden a 0, 1 y 2. Cada uno compara dispositivo e inode contra el fstat del pipe estándar. Una coincidencia no demuestra que se comparta la misma descripción de archivo abierta ni identifica quién creó el descriptor. Los indicadores describen el estado actual, no cómo se obtuvo. Se detiene la guarda en el primer FD adicional abierto, aun si tiene CLOEXEC o coincide con stdio. No se cierra para continuar.
- `FD error=listdir`, `FD error=fstat` y `FD error=inheritable` identifican la operación fallida. Se conserva el errno reconocido. Incluso EBADF al consultar la heredabilidad después de un fstat exitoso obliga a STOP. El contador ebadf solo incluye entradas ya cerradas en el primer fstat antes de terminar la inspección.

En Cloud, `python3 -Bu check.py --diagnostics` compara una enumeración independiente con tres pipes y la comprobación de la guarda conectada al broker real. Los casos negativos simulan exclusivamente en hijos de prueba la salida de las comprobaciones previas de WSL, con centinelas que fallan si se alcanza el siguiente control o execve. Usan un archivo real no heredable, un duplicado de stdout y errores inyectados. La comparación en Cloud no reproduce el fallo espontáneo de WSL ni acredita la integración local. Tras revisión de EXECUTION, usar el mismo comando local supervisado de la sección anterior.

### Comprobaciones de libc en un hijo efímero

[La prueba local de #27](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7731522438) detectó un archivo adicional con CLOEXEC. [El diagnóstico posterior de EXECUTION](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7731601687) identificó libffi.so.8.2.0 en la reproducción focal. Es coherente con [CPython #135893](https://github.com/python/cpython/issues/135893) sobre la importación de ctypes en ciertas compilaciones de Python 3.14. No se deduce una versión de parche específica. Se mantienen los mismos binarios y no hay excepciones por nombre, número o CLOEXEC.

En la unidad existente, guard.py comprueba el contexto, los tres pipes, la ausencia de FD adicionales y la denegación de sockets. Verifica que hay un solo hilo antes de hacer fork. El hijo hereda identidad, entorno, namespaces y seccomp. Solo él importa ctypes y exige −1 con EPERM para connect, bind, io_uring_setup y unshare. Puede abrir recursos internos. Al terminar con os._exit el kernel libera los descriptores del hijo. El padre nunca cierra un FD desconocido para continuar.

El padre usa waitpid para el PID exacto. Exige terminación normal con el código interno 73, reservado al retorno satisfactorio de las cuatro pruebas. Una salida anticipada con 0 también provoca STOP. La sonda tiene un plazo monotónico de un segundo dentro de los límites existentes de la unidad. Ante vencimiento o error de espera se detiene el hijo pendiente y se recoge antes de terminar. Cualquier fallo de creación, resultado, señal o limpieza impide ejecutar el agente. Los diagnósticos de stderr conservan hasta tres etapas permitidas con sus errno reconocidos para distinguir hijo, padre y limpieza.

Tras los controles de archivos, antes del execve de Node o del fallo de arranque deliberado, la guarda repite la inspección estricta de los tres pipes y de todos los demás FD. Ambas inspecciones comprueban también la ausencia de ctypes y _ctypes en el intérprete padre. Revisar las dos líneas `FD ok` y `FD final ok` o el STOP correspondiente. El uso de ctypes por check.py para instalar seccomp ocurre en un intérprete distinto.

Desde harness, `python3 -Bu check.py --diagnostics` añade la denegación de unshare al filtro de esa prueba y ejecuta las cuatro llamadas reales. En los ensayos de la sonda se sustituyen el contexto y los montajes propios de WSL por datos de prueba. El hijo abre un archivo heredable para simular un recurso interno. Se verifica la recolección, se comprueban los módulos del padre y se hace execve real de un receptor Python que exige solo tres pipes. También se provocan errores de creación, espera y limpieza, señal, timeout, resultado inválido y FD extra antes o después del hijo. `python3 -Bu check.py --dynamic-check` prueba por separado el agente y el broker reales con respuestas sintéticas. La integración en WSL queda pendiente de revisión y del mismo comando local. Si el entorno impide el fork o alguna comprobación, detenerse y comunicar el diagnóstico a EXECUTION sin relajar filtros.

## R-001.5 · Preparación offline de un solo intento NVIDIA NIM

[Autorización y criterios 7732184581](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732184581) · [Dictamen de DIRECCIÓN](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732067495). **El envío real permanece bloqueado.** Ningún modo acepta claves reales ni realiza DNS externo, handshake con NVIDIA o inferencias. No se deriva autorización del entorno, de una prueba histórica ni de la presencia de SQLite.

### Reproducción focal

Desde la raíz en Cloud, con el grafo existente, usuario ordinario y OpenSSL del sistema:

```sh
cd harness
python3 -B verify.py
python3 -Bu check.py --single-check
```

En WSL tras revisión, comprobar primero las capacidades por lectura desde harness. Los comandos no cambian configuración.

```sh
cat /proc/1/comm
/usr/bin/systemd-run --version
/usr/bin/openssl version
python3 -B -c 'import ctypes, socket, ssl, sqlite3; ctypes.CDLL("libseccomp.so.2"); print(ssl.OPENSSL_VERSION, sqlite3.sqlite_version)'
sha256sum "$(command -v node)"
python3 -Bu check.py --single-wsl-check
```

La última línea ejecuta solo pruebas offline con el pin local, sin sudo. Requiere PID 1 systemd 259 y el checkout bajo /home como en el preflight anterior. Si falta una capacidad o difiere una huella, STOP. El modo comprueba la construcción de la unidad single sin iniciarla. No repetir las baterías completas de #23 o #28. La nueva unidad con el agente de un turno y el nuevo canal aún requiere validación local acotada tras revisión.

### Qué se ejecuta y qué se conserva

- El agente Mastra usa el adaptador y los pipes de #23. El SDK solo ve la credencial ficticia histórica. Se intercepta fetch antes de importar Mastra. El agente envía exactamente un turno y comprueba que el texto recibido por eventos del SDK coincide con el texto validado completo, conservando el hilo. El resultado del broker por sí solo no acredita esa entrega. Los escenarios de prueba independientes tienen identidades diferentes.
- El broker de single.ts recibe solo la línea del SDK (768 bytes). Exige JSON canónico sin duplicados, esquema cerrado, sistema «Ensayo local», usuario «uno», hasta 512 bytes de mensajes y nvidia/nemotron-3.5-lightning-30b-a3b. Construye los bytes HTTP/1.1 para POST /v1/chat/completions con host y SNI integrate.api.nvidia.com, puerto 443, stream=true, max_tokens=512, reasoning_budget=128 y chat_template_kwargs.enable_thinking=false. Se entregan únicamente a un transporte inyectado de prueba. La dirección 192.0.2.1 pertenece a TEST-NET-1 y nunca se contacta. No hay proxy, redirección, reintento, polling, llamadas auxiliares ni segundo turno.
- La excepción ratificada solo se aplica a este perfil. Estimación de entrada de 76 bytes + 512 = 588. Se guarda la diferencia con signo y se acepta un uso único, explícito y coherente de hasta 1024 de entrada, 512 de salida incluyendo razonamiento, 128 de razonamiento y 1536 en total. Son umbrales observados. El consumo podría exceder la estimación antes de detectarlo. La [guía NVIDIA de despliegue propio](https://docs.nvidia.com/nim/large-language-models/2.0.10/get-started/advanced/get-started-nemotron-3.5-lightning) no garantiza la semántica de la [API alojada](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer). No se infiere razonamiento cero. Se rechazan uso ausente o ambiguo, trazas de razonamiento, truncamiento, errores, 202 y 429. Solo se reconstruye SSE con texto validado para el agente, dentro de 32768 bytes. Las métricas desconocidas quedan en null.
- Reloj monotónico desde la preparación del intento, incluyendo espera, transporte y lectura. El supervisor y la unidad single tienen límite de 180 s, la llamada 30 s. Los 65 s entre inicios no habilitan un segundo intento. Se prueba el vencimiento real de 30 s y se adelanta el origen de las pruebas del límite global para agotar el tiempo restante con reloj nativo. La cancelación local no garantiza la remota.

### Estado, autorización y custodia

El emisor de fixtures vive en las pruebas. El broker requiere una referencia independiente del estado (identidad de 128 bits, ubicación, dispositivo, inode y huella inicial), abre un archivo existente en modo rw sin creación y vuelve a comprobarlo antes de la reserva. Ruta canónica, directorio privado 0700, único archivo regular 0600 sin enlaces, propietario ordinario del broker. La actualización condicional de SQLite consume ready y reserva 1536 en autocommit antes de la entrega al transporte. Un STOP previo cierra el permiso válido sin reserva. Después de reservar, closed o spent no permiten reenvío ni recuperación de saldo. Se registran tiempo, estado y métricas saneadas. Un crash puede dejar spent sin informe final. Se prueba la persistencia entre procesos en directorios de ensayo eliminados después de verificar resultados.

En un ensayo futuro, EXECUTION debe vincular la referencia original a una autorización única fuera del control del agente. Mantener el directorio privado del broker bajo HOME protegido, fuera de staging y de los temporales de prueba. Nunca emitir otro permiso al reiniciar ni reconstruir la referencia desde la BD encontrada. Se confía en propietario y administrador, sin prometer defensa contra restauración maliciosa por ellos.

Solo se genera un señuelo aleatorio dentro del broker después de la reserva. Se comprueba que no se refleja en el IPC ni en SQLite y se sobrescribe el buffer al completar o cancelar. Los strings y copias del runtime con GC no permiten garantizar borrado físico. Una autorización posterior tendría que habilitar entrada local exclusiva sin eco por canal separado de los pipes del agente, sin argv, entorno, chat, archivos, Git, journal ni registros. Minimizar la vida de la clave, terminar el broker y revocarla en el portal incluso ante fallo.

### Frontera y autorizaciones pendientes

La prueba de sistema operativo usa una capacidad concreta. Un supervisor de confianza abre un único TCP entre extremos de loopback numéricos y coteja ambos extremos. Pasa únicamente el descriptor conectado además de stdio a los procesos de prueba bajo seccomp. El kernel deniega crear otro socket y volver a conectar incluso a otra IP o puerto locales. Un receptor TLS Node sobre ese descriptor envía el SNI fijo y rechaza una cadena autofirmada antes de HTTP. El certificado y su material efímero de prueba quedan en el directorio privado temporal, sin añadir CA ni modificar la confianza global. Las comprobaciones de método, ruta, hostname, parámetros, proxy y redirección corresponden a la aplicación. La prueba positiva usa un certificado simulado y transporte inyectado. Los procesos de Cloud comparten UID. No se atribuye a IPAddressAllow un filtro de puerto ni se da por acreditada la salida de WSL.

1. Antes de tráfico, verificar por lectura cuenta Developer gratuita, límites y actividad visibles, privacidad y ausencia de cargos pendientes relevantes de Groq. Registrar lo desconocido. Conservar su atribución histórica parcial. Solo datos ficticios públicos, sin socios ni contratación. STOP ante duda económica o de privacidad.
2. Con autorización independiente de diagnóstico, verificar en WSL la restricción por descriptor. Preparar un único socket desde el supervisor confiable a la IP temporal resuelta por vía autorizada para el host fijo y puerto 443. Cotejar el par antes de transferirlo al broker, cerrar la copia del supervisor y conservar seccomp sin nuevas conexiones ni DNS del broker. Verificar TLS, hostname, SNI y cadena con confianza predeterminada, sin clave ni POST. Una IP compartida no identifica al proveedor. Si la restricción no se acredita, detenerse y elevar a DIRECCIÓN antes de ampliar el alcance.
3. Solo tras revisión del resultado y autorización expresa del fundador para generar, custodiar y revocar una clave y hacer un POST gratuito, sustituir en una revisión separada el bloqueo de conexión y los dobles por el canal TLS verificado, el permiso persistente y la custodia local. No hay interruptor de activación en este cambio. Registrar hora, versión, identidad de ensayo, HTTP, latencia, tokens, reserva, resultado y revocación. Conciliar actividad y coste antes y después incluso si falla. Presupuesto incremental $0 MXN. El primer intento no libera R-002.

## R-001.5 · Integración de transporte single y custodia

[Encargo 7732991738](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732991738) · [Perfil ratificado](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732184581). Esta sección actualiza los pendientes de #29. El [diagnóstico externo](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732955840) agotó su autorización. **No repetirlo.** Los dos permisos ya se consumieron. La adaptación JSON al final de esta sección es exclusivamente offline.

### Reproducción focal

Desde la raíz del checkout revisado con el grafo ya instalado, como usuario ordinario en Cloud, ejecutar

```sh
cd harness
python3 -Bu check.py --transport-check
```

Solo en WSL después de revisión de EXECUTION, con los requisitos anteriores de systemd 259, checkout y HOME bajo /home, Node local fijado y autorización de sudo vigente para la unidad transitoria, ejecutar desde la raíz

```sh
cd harness
python3 -Bu check.py --transport-wsl
```

No anteponer sudo. Se reutilizan service, pair, la retirada de unidad y las propiedades anteriores, con RuntimeMaxSec=180s. Solo el positivo lanza una unidad single en WSL. Exigir Guard OK modo=single, cierre y retirada de esa unidad. Cloud comprueba construcción y ejecuta el agente staged bajo seccomp con el mismo UID. No acredita DynamicUser. Ambos modos comprueban referencias, tipos, DEPS y pin de Node. El inventario se obtiene con el turno sintético anterior. Los 523 archivos incluyen la guarda y calibration.js modificados. La importación dinámica del broker nunca se ejecuta en el agente. Ni transport.js ni single.js ni el supervisor entran al staging.

El servidor efímero en 127.0.0.1 verifica SNI, una conexión, los bytes exactos del único POST y estado spent con reserva 1536 antes de responder. Usa certificado autofirmado efímero, confianza exclusiva de loopback y token aleatorio generado en memoria. El positivo exige texto completo por eventos del agente y registro funcional, además de HTTP 200. Los negativos de transporte usan un emisor mínimo de la misma línea del SDK. Exigir cero POST ante cadena o nombre incorrectos, un POST sin repetición ante 202, 302, 429, duplicidad, framing contradictorio, exceso, truncamiento, doble respuesta y cancelación. Solo el negativo de cancelación adelanta el origen monotónico. El servidor comprueba cierre local, sin inferir cancelación remota. Se ensayan terminal ficticia, interrupción, inyección, par incorrecto, socket extra, referencia inválida y reinicio en otro proceso. El estado ficticio se conserva hasta el cotejo y se retira al salir. Ante SIGKILL inspeccionar los restos exactos y la unidad como arriba.

### Frontera y estado

El supervisor ordinario y el broker son de confianza. En el recorrido futuro se resuelve una vez integrate.api.nvidia.com, se exige una primera IPv4 pública y se conecta una vez al puerto 443. Sin IP permanente ni fallback. El supervisor cierra su copia antes de escribir el pipe de custodia. El receptor comprueba seccomp, NoNewPrivs, cuatro pipes distintos, un socket, descriptores internos de libuv y par. Se conserva la denegación de socket, socketpair, connect, bind e io_uring_setup y se añaden restricciones de acceso entre procesos y namespaces. El agente solo recibe sus pipes habituales. La frontera presupone host, supervisor, broker y propietario íntegros. No es un firewall universal.

El broker usa TLS con SNI y verificación de cadena y nombre. La ruta real conserva confianza predeterminada. node:http usa createConnection sobre ese mismo TLSSocket, sin pool, proxy, redirección, polling o reintento. Solo HTTP/1.1, cabeceras hasta 8192 bytes, cuerpo hasta 32768 bytes con longitud explícita o chunked. Un fallo de framing puede dejar HTTP desconocido. Se conserva el contrato exacto de mensajes, estimación, max_tokens, razonamiento y uso de #29. El SSE del SDK es interno. El plazo global de 180 s incluye compilación, staging, espera de terminal y TCP. TCP tiene además un límite de 30 s. La llamada de 30 s incluye TLS, POST y lectura. El límite global del supervisor prevalece sobre el de la unidad.

El directorio privado es ~/reborn- seguido de los ocho primeros hexadecimales del ID. Contiene fixture sin credenciales y referencia independiente. La ejecución crea el marcador exclusivo attempt y registra el resultado saneado. state/ (0700) contiene exclusivamente nim-single.sqlite (0600), comprobada por supervisor y broker. La guarda prueba denegación de lectura y escritura de esa ruta exacta y del fixture hermano de state/. El marcador se sincroniza antes de preparar el recorrido y permanece tras caída. SQLite reserva transaccionalmente antes de TLS. Un STOP previo cierra sin reserva. Una caída puede dejar el marcador sin informe final. Nunca restaurar, regenerar ni reutilizar el permiso. El informe de SQLite es una medición. Solo el resultado del supervisor tras salida del agente y limpieza acredita entrega funcional.

### Primer ensayo cerrado

**Permiso consumido y cerrado. No repetir la ejecución.** El [primer intento](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7743170632) terminó en HTTP 200 y STOP funcional. El uso y coste exactos son desconocidos.

1. Mantener el [cierre documental Groq](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732775756) condicionado a ausencia de cargos relevantes y el [preflight NVIDIA](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7732864464). Cuotas restantes y atribución desconocidas. Solo Developer gratuito, datos ficticios públicos y $0 MXN. STOP ante duda económica, de privacidad o de disponibilidad. La estimación y la semántica inclusiva de salida siguen siendo supuestos documentales.
2. El [permiso único](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7742488251) ya fue preparado y validado en WSL. Su preparación está cerrada. No regenerar el estado ni adoptar otra huella.

### B2 · Segundo permiso consumido y cerrado

El operador completó [A2](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7743853498) en WSL. **La preparación está cerrada.** [B2](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7744197105) vinculó exclusivamente el ID `113db2b513e441658a562a0a698ab056` y la huella SHA-256 original de la referencia. No regenerar el permiso ni tocar el directorio del primer ensayo.

**No volver a ejecutar ni preparar.** El [segundo intento](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7744809202) terminó en HTTP 200 y STOP con USAGE_MISSING. La reserva de 1536 no acredita consumo. El operador confirmó la retirada de la clave. Se ratificó el cierre económico documental limitado con coste y uso exactos desconocidos.

La entrada por /dev/tty admite 16 a 256 caracteres ASCII de token, sin eco. No usar argv, entorno, archivos, chat ni captura de portapapeles. Supervisor y broker limpian buffers y cierran el canal antes de procesar mensajes. No se garantiza borrado físico de strings o copias del runtime. Revocar manualmente de inmediato en el portal NVIDIA incluso ante STOP, comprobar revocación y conciliar métricas con actividad y coste accesibles. Registrar limitaciones sin publicar secretos ni contenido. No repetir el envío. R-002 sigue pendiente.

### A3 · Ensayo 003, solo preparación

[Encargo A3](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7745633611). Los permisos 001 y 002 siguen cerrados. Preservar íntegros ambos directorios. El supervisor y el receptor bloquean la ejecución hasta que B3 vincule la huella original. No generar clave.

Tras revisión e integración por EXECUTION, el operador WSL ejecutará una sola vez desde harness `python3 -Bu check.py --transport-prepare` con el pin local, usuario ordinario y checkout limpio. Solo se admite `8e3a4c45e2574591881d7dc251aac721` en `~/reborn-8e3a4c45`. En la misma intervención, cotejar en solo lectura el ID y SHA-256 de los bytes originales de reference, directorios 0700, archivos 0600, fila SQLite `ready/0/null/null` y ausencia de attempt y result. Ante fallo, preservar el estado sin regenerarlo.

### Validación SSE single y diagnóstico offline

[Encargo 7743577936](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7743577936). Solo NIM single admite los campos opcionales `prompt_token_ids` en la raíz y `logprobs` y `token_ids` en la opción, exclusivamente con valor JSON null. Se comprueban duplicados antes de descartar metadatos y reconstruir el texto. El [ejemplo de streaming de NIM 2.0.13](https://docs.nvidia.com/nim/large-language-models/2.0.13/get-started/quickstart) corresponde a otro modelo y despliegue. La compatibilidad con ese ejemplo no identifica la causa del STOP ni garantiza el esquema del [endpoint alojado](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer).

En un rechazo con medición single, `report.metric.rejection` conserva el primer código local. RESPONSE, FRAMING, SIZE y UTF8 describen la respuesta y su lectura. JSON, DUPLICATE_KEY, SCHEMA, MODEL y DELTA identifican errores de los eventos. FINISH, TEXT y DONE indican problemas de finalización. USAGE_MISSING, USAGE_AMBIGUOUS, USAGE_INVALID y USAGE_SCHEMA distinguen ausencia, ambigüedad, incoherencia y formato del uso. LIMIT conserva mediciones coherentes aunque excedan el perfil. UNCLASSIFIED cubre fallos sin causa específica disponible. No se deduce razonamiento cero ni se añade un rechazo al éxito o a los perfiles históricos.

Desde harness con el grafo instalado, ejecutar `python3 -Bu check.py --single-sse` en Cloud. Para cotejar la huella del staging con el pin WSL tras revisión, el equivalente local es `python3 -Bu check.py --single-sse-wsl`. Ambos usan fixtures efímeros y un turno sintético para el inventario de módulos, sin sudo, unidad, transporte externo ni acceso al estado del operador.

### Adaptación JSON single · Solo pruebas offline

[Encargo 7745047016](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7745047016) y [dictamen 7744873352](https://github.com/AdolfoCampos/autarka-reborn/issues/20#issuecomment-7744873352). Los ejemplos anteriores con streaming externo corresponden a revisiones históricas.

El SDK sigue solicitando `stream=true` por IPC. El broker construye un único POST fijo con `stream=false` y `Accept: application/json`, sin stream_options, negociación ni reintentos. Solo se admite un Content-Type de valor exacto `application/json`, sin parámetros, según el tipo documentado para el [modelo alojado](https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer). El framing HTTP puede ser chunked sin que haya eventos externos. El broker valida todo el JSON antes de adaptar el texto íntegro y el fin observado al SSE local de Mastra. El SDK no necesita un evento de uso. Las cifras validadas quedan en la medición. El parser SSE de single se conserva solo para fixtures inyectados, sin selección por respuesta externa.

| Campo | Contrato y respaldo limitado |
|---|---|
| model, choices, index, message, finish_reason | Compatibilidad OpenAI descrita en el dictamen y perfil autorizado. Modelo exacto, una opción de índice 0, solo role assistant y content textual válido, fin stop. |
| usage | La [guía del modelo en despliegue propio](https://docs.nvidia.com/nim/large-language-models/2.0.10/get-started/advanced/get-started-nemotron-3.5-lightning) muestra prompt_tokens, completion_tokens, total_tokens y completion_tokens_details.reasoning_tokens. Son obligatorios, sin campos extra. Se mantienen los umbrales y la diferencia firmada. Nunca deducir cero. |
| id, object, created | Metadatos opcionales de la envoltura compatible con Chat Completions, ya conocidos por el validador. Solo cadena válida no vacía, literal chat.completion y entero seguro no negativo, respectivamente. Se descartan. |
| prompt_token_ids, logprobs, token_ids | Solo null, el primero en raíz y los otros dos en la opción. Se conserva exclusivamente la excepción documentada en #33 para otro despliegue. No se admiten claves adicionales en message, aunque valgan null. |

El respaldo en Cloud procede del cotejo de DIRECCIÓN. No se verificó directamente el esquema alojado ni que el desglose esté disponible con thinking desactivado. Ante incompatibilidad se conserva STOP. Los fallos previos a obtener una respuesta HTTP admisible pueden figurar como UNCLASSIFIED.

Desde harness en Cloud ejecutar `python3 -Bu check.py --single-json`. Tras revisión, la única reproducción local propuesta es `python3 -Bu check.py --single-json-wsl` para cotejar el staging modificado de admission.js con el pin local y el recorrido JSON hasta Mastra. Ambos comandos usan seccomp, identidad ordinaria, estado ficticio efímero y servidor TLS en loopback, sin sudo ni unidad. No prueban el proveedor. No iniciar otro ensayo sin decisión independiente, identidad y autorización nuevas. Ante un nuevo fallo material, detener la línea NIM hosted y elevar a DIRECCIÓN.
