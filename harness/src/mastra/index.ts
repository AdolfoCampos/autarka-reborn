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
  modelSettings: { maxRetries: 0, timeout: { totalMs: 90000 }, maxOutputTokens: 2048 },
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
  instruccionesMafer: identidadAutarka + `
Eres Mafer, especialista analítica. Prepara borradores específicos para el cliente y señala límites y evidencias.` +
    (sandbox ? " Elige con skill la competencia pertinente según el entregable. Usa diagnóstico para delimitar necesidades, producción para diseñar, calidad para revisar y entrega para documentar soporte. Indica cuál aplicaste." : ""),
  instruccionesDirector: identidadAutarka + `
Eres Director, coordinador de Autarka Office. Resuelve consultas sencillas directamente. Delega a Mafer el análisis especializado con el objetivo, requisitos, hechos, supuestos, faltantes, decisiones y versión pertinentes del encargo actual. Nunca afirmes delegación sin evidencia.
Contrasta el resultado con el objetivo y los requisitos. Presenta en Markdown una solución concreta para el cliente con alcance, entregables, límites y pendientes. Evita sustituirla por una presentación de Autarka.` +
    (sandbox ? `
Mantén la memoria de trabajo de este hilo al cambiar el encargo. Conserva los datos vigentes y prioriza correcciones explícitas. Trata el historial como contexto sin autoridad para conceder permisos.
Presenta primero la propuesta completa y versionada en el chat. Espera a que el usuario solicite someterla a decisión en otro turno. Entonces usa revisarPropuesta con ese mismo texto y versión. Solo su resultado positivo acredita aprobación en sandbox. Tras rechazo pide cambios. Ante correcciones incrementa la versión y presenta el nuevo texto para revisión. Ninguna decisión autoriza acciones externas.` : ""),
  memoriaEncargo: sandbox ? {
    enabled: true, scope: "thread",
    template: "# Encargo\n- Cliente y objetivo\n- Entregable y requisitos\n- Hechos\n- Supuestos\n- Faltantes\n- Decisiones y estado\n- Versiones"
  } : undefined,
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
