# R-001.2 · Prueba local de Mastra Agent Harness

[Contrato #11](https://github.com/AdolfoCampos/autarka-reborn/issues/11) · [Transición](../docs/R001-TRANSITION.md) · D-002 sigue condicionada a validación.

## Reproducción

Linux con libseccomp.so.2, Python 3 y Node >=22.13.0. Usar un checkout limpio en el entorno autorizado para #11. Desde la raíz:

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

check.py compila con TypeScript estricto y verifica el código propio (skipLibCheck omite el interior de declaraciones de terceros). Inicializa el controlador, comprueba su identidad y vínculo con Mastra y consulta su modo por una única petición GET /health. HTTP es un adaptador de diagnóstico propio. No hay rutas de generación. Se destruye el controlador y se espera el cierre de Mastra y del proceso. No se prueba Studio, inferencia, persistencia, sesiones ni colaboración.

- Solo InMemoryStore. Sin memoria de agente, títulos, tareas periódicas, canales, workspace, shell, web, subagentes ni exportadores. Herramientas integradas deshabilitadas y lista del agente verificada vacía. La resolución de modelo lanza un error. Sin proveedores configurados.
- El lanzador proporciona a Node un entorno mínimo sin credenciales, HOME temporal, DO_NOT_TRACK y MASTRA_TELEMETRY_DISABLED. No inicia CLI ni observabilidad. El control efectivo de salida durante compilación y prueba es seccomp.
- Antes de cada exec, el hijo bloquea socket, connect, bind e io_uring_setup y comprueba la denegación de sockets IPv4, IPv6 y Unix. Si falla, se cancela. Solo el servidor hereda el listener creado por Python en 127.0.0.1 con puerto efímero. El cliente local pertenece al lanzador. No hay preview. El filtro no aísla archivos, otros procesos locales ni la instalación. No usar para código hostil.

## Revisión acotada de dependencias

- Las 659 entradas incluyen 658 declaraciones de licencia. Predominan MIT, Apache-2.0, ISC y BlueOak. Conservar avisos y revisar atribución antes de redistribuir, incluido caniuse-lite (CC-BY-4.0). limiter 1.1.5 carece de campo license. Su LICENSE.txt contiene la concesión MIT de John Hurliman (2011) y exige preservar el aviso.
- Se cotejó SHA-512 contra el lock para los tarballs de Core, limiter, esbuild y fsevents. esbuild 0.28.2 ejecutaría node install.js en postinstall, con verificación de binario y alternativas de instalación npm o descarga HTTPS si falta. fsevents 2.3.3 es opcional de macOS. Aunque el lock marca hasInstallScript, el manifiesto no declara install, preinstall ni postinstall. Su prepublishOnly invoca build con node-gyp. Ninguno fue necesario ni autorizado para ejecución.
- Sin servicio de vulnerabilidades autorizado para enviar el inventario. No se ejecutó npm audit ni se acredita ausencia de vulnerabilidades. El grafo incluye binarios nativos y componentes con capacidad de red. Mantener scripts bloqueados y revisar antes de ampliar el uso.
