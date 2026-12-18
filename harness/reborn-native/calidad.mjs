import { createSkill } from "@mastra/core/skills";
import { crearEquipoLocal } from "./brain.mjs";
export { turnoDirector as turnoCalidad } from "./team.mjs";

const perfil = {
  descripcionMafer: "Revisa el plan de oficina IA frente al diagnóstico comercial.",
  instruccionesMafer: "Contrasta el diagnóstico, el plan y sus criterios de entrega. Solicita cualquier insumo faltante y carga la competencia de calidad si está autorizada.",
  instruccionesDirector: "Delega a Mafer la solicitud y el diagnóstico y plan del historial con sus criterios de entrega. Revisa su dictamen y distingue revisión documental, pruebas propuestas, pruebas ejecutadas con evidencia y aprobación humana. Si faltan evidencias, el dictamen preliminar debe ser NO LIBERABLE.",
  skill: createSkill({
    name: "revision-calidad",
    description: "Contrasta diagnóstico, plan, criterios de entrega y evidencias.",
    instructions: "Vincula cada hallazgo con el diagnóstico y el plan. Enumera inconsistencias, evidencias faltantes, pruebas propuestas, pruebas ejecutadas con resultados verificables y criterios de aceptación. Dictamina NO LIBERABLE si falta evidencia. La aprobación humana sigue pendiente hasta que se registre."
  }),
  // El servidor autoriza esta competencia en un RequestContext nuevo por solicitud.
  permiteSkill: ({ requestContext }) => requestContext?.get("maferCalidad") === true
};

export function crearEquipoCalidad(apiKey, archivo) {
  return crearEquipoLocal(apiKey, archivo, perfil);
}

export const skillCalidad = perfil.skill;
