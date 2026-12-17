import { Mastra } from "@mastra/core";
import { isAbsolute } from "node:path";
import { crearEquipoLocal } from "../../reborn-native/brain.mjs";
import { identidadAutarka } from "../../reborn-native/identidad.mjs";

import { skillComercial } from "../../reborn-native/comercial.mjs";
import { skillProduccion } from "../../reborn-native/produccion.mjs";
import { skillCalidad } from "../../reborn-native/calidad.mjs";
import { skillEntrega } from "../../reborn-native/entrega.mjs";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

// Solo configuración local. La clave se proporciona al proceso para la sesión;
// nunca se escribe aquí, en .env ni en la base de datos.
const apiKey = process.env.NVIDIA_API_KEY;
const archivo = process.env.AUTARKA_OFFICE_DB;
if (!apiKey || !archivo || !isAbsolute(archivo)) {
  throw new Error("Falta configuración privada de sesión o ruta absoluta de LibSQL");
}

const opciones = {
  modelSettings: { maxRetries: 0, timeout: { totalMs: 30000 }, maxOutputTokens: 512 },
  providerOptions: { nvidia: { chat_template_kwargs: { enable_thinking: false } } }
};

// Alcance fijo del proceso local. El cliente no concede competencias.
const sandbox = process.env.AUTARKA_OFFICE_SANDBOX === "1";
const revisarPropuesta = createTool({
  id: "revisarPropuesta",
  description: "Solicita decisión humana sobre esta versión del borrador en el chat. Sin efectos externos.",
  inputSchema: z.object({ version: z.string().min(1), propuesta: z.string().min(1) }),
  requireApproval: true,
  execute: ({ version }) => ({ version, estado: "APROBADA EN SANDBOX" })
});

const { director, mafer, storage } = crearEquipoLocal(apiKey, archivo, {
  descripcionMafer: "Asistente empresarial de Autarka: analiza necesidades y prepara trabajo preliminar.",
  instruccionesMafer: identidadAutarka + "\nEres Mafer. Conversa libremente con el fundador. Si te asignan trabajo empresarial, analiza y prepara borradores útiles; identifica faltantes y límites." +
    (sandbox ? " Para trabajo especializado elige y carga con skill la competencia pertinente si está disponible. Indica cuál usaste y prepara el borrador con sus límites." : ""),
  instruccionesDirector: identidadAutarka + "\nEres Director de Autarka Office. Conversa libremente con el fundador. Responde directamente las preguntas sencillas; delega a Mafer cuando una tarea se beneficie de su análisis. Revisa su trabajo y devuelve un resultado útil. No afirmes que se delegó si no ocurrió." +
    (sandbox ? " Para diagnóstico, producción, calidad o entrega delega la tarea y el contexto pertinente. Indica la competencia utilizada solo si consta. Presenta propuestas versionadas en Markdown. Para someter a decisión usa revisarPropuesta con la versión y el texto íntegro si está disponible. Sin confirmación humana no declares aprobación. Ninguna decisión autoriza acciones externas." : ""),
  memoriaMafer: true,
  skills: [skillComercial, skillProduccion, skillCalidad, skillEntrega],
  toolsDirector: sandbox ? { revisarPropuesta } : {},
  permiteSkill: () => sandbox,
  opcionesMafer: sandbox ? { ...opciones, maxSteps: 2 } : { ...opciones, maxSteps: 1, toolChoice: "none" },
  opcionesDirector: { ...opciones, maxSteps: 3 }
});

export const mastra = new Mastra({
  agents: { director, mafer },
  storage,
  server: { host: "127.0.0.1", port: 4111 }
});
