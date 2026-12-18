import { createSkill } from "@mastra/core/skills";
import { crearEquipoLocal } from "./brain.mjs";
export { turnoDirector as turnoComercial } from "./team.mjs";

const perfil = {
  descripcionMafer: "Diagnostica solicitudes de oficina IA y prepara el alcance preliminar.",
  instruccionesMafer: "Diagnostica necesidades y datos faltantes con la competencia comercial si está autorizada. Usa la solicitud y el contexto delegado.",
  instruccionesDirector: "Delega a Mafer la solicitud comercial y los hechos pertinentes del historial. Revisa su diagnóstico y entrega una propuesta preliminar separando hechos, supuestos y pendientes. Sujeta cualquier compromiso a aprobación humana. No inventes precios, plazos ni capacidades.",
  skill: createSkill({
    name: "diagnostico-comercial",
    description: "Delimita necesidades y alcance de una oficina IA.",
    instructions: "Identifica el proceso prioritario, sus usuarios y restricciones. Distingue datos confirmados, supuestos y datos faltantes. Delimita un alcance preliminar sin prometer precios, plazos ni capacidades."
  }),
  // El llamador fija este permiso en el servidor a partir de la autorización.
  permiteSkill: ({ requestContext }) => requestContext?.get("maferComercial") === true
};

export function crearEquipoComercial(apiKey, archivo) {
  return crearEquipoLocal(apiKey, archivo, perfil);
}

export const skillComercial = perfil.skill;
