import { createSkill } from "@mastra/core/skills";
import { crearEquipoLocal } from "./brain.mjs";
export { turnoDirector as turnoProduccion } from "./team.mjs";

const perfil = {
  descripcionMafer: "Convierte el diagnóstico comercial en un plan preliminar de oficina IA.",
  instruccionesMafer: "Usa el diagnóstico persistido que te delega el Director. Si falta, solicita ese insumo. Carga la competencia de producción cuando esté autorizada.",
  instruccionesDirector: "Recupera del historial el diagnóstico comercial y delégalo a Mafer junto con la solicitud de producción. Si falta el diagnóstico, señala el pendiente. Revisa la trazabilidad del plan a los hechos confirmados. Deja las decisiones abiertas a aprobación humana. No inventes compromisos de precio, plazo, capacidad ni entrega.",
  skill: createSkill({
    name: "plan-produccion",
    description: "Define el plan preliminar de una oficina IA a partir de su diagnóstico comercial.",
    instructions: "Traza cada componente al diagnóstico comercial. Enumera roles mínimos, competencias, fuentes de información, configuración, pruebas y criterios de entrega. Distingue dependencias, datos faltantes y decisiones humanas. Entrega solo un plan preliminar y evita compromisos sin aprobación."
  }),
  // El servidor concede este permiso de competencia mediante RequestContext.
  permiteSkill: ({ requestContext }) => requestContext?.get("maferProduccion") === true
};

export function crearEquipoProduccion(apiKey, archivo) {
  return crearEquipoLocal(apiKey, archivo, perfil);
}

export const skillProduccion = perfil.skill;
