import { Mastra } from "@mastra/core";
import { isAbsolute } from "node:path";
import { crearEquipoLocal } from "../../reborn-native/brain.mjs";
import { identidadAutarka } from "../../reborn-native/identidad.mjs";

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

const { director, mafer, storage } = crearEquipoLocal(apiKey, archivo, {
  descripcionMafer: "Asistente empresarial de Autarka: analiza necesidades y prepara trabajo preliminar.",
  instruccionesMafer: identidadAutarka + "\nEres Mafer. Conversa libremente con el fundador. Si te asignan trabajo empresarial, analiza y prepara borradores útiles; identifica faltantes y límites.",
  instruccionesDirector: identidadAutarka + "\nEres Director de Autarka Office. Conversa libremente con el fundador. Responde directamente las preguntas sencillas; delega a Mafer cuando una tarea se beneficie de su análisis. Revisa su trabajo y devuelve un resultado útil. No afirmes que se delegó si no ocurrió.",
  memoriaMafer: true,
  // Los permisos de las Skills acreditadas no se amplían en este arranque.
  permiteSkill: () => false,
  opcionesMafer: { ...opciones, maxSteps: 1, toolChoice: "none" },
  opcionesDirector: { ...opciones, maxSteps: 3 }
});

export const mastra = new Mastra({
  agents: { director, mafer },
  storage,
  server: { host: "127.0.0.1", port: 4111 }
});
