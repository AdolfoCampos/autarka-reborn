import { createSkill } from "@mastra/core/skills";
import { crearEquipoLocal } from "./brain.mjs";
export { turnoDirector as turnoEntrega } from "./team.mjs";

const perfil = {
  descripcionMafer: "Prepara el expediente preliminar de entrega y el procedimiento de soporte.",
  instruccionesMafer: "Usa el diagnóstico, plan y dictamen delegados. Carga la competencia de entrega y soporte si está autorizada. Documenta guías e incidencias para revisión humana.",
  instruccionesDirector: "Delega a Mafer la solicitud, el diagnóstico, el plan y el dictamen persistidos. Revisa el expediente y el seguimiento de incidencias. Con dictamen NO LIBERABLE, evidencia insuficiente o aprobación humana ausente, entrega solo un borrador bloqueado y acciones correctivas. Evita afirmar una entrega realizada o activar servicios.",
  skill: createSkill({
    name: "entrega-y-soporte",
    description: "Documenta la entrega preliminar, guía de uso y atención de incidencias.",
    instructions: "Mantén la trazabilidad al diagnóstico, plan y dictamen. Incluye guía de uso, pendientes, responsables, canal propuesto y procedimiento de incidencias con registro, impacto, seguimiento y escalamiento humano. Para un dictamen NO LIBERABLE o sin evidencia y aprobación, marca BORRADOR BLOQUEADO y enumera acciones correctivas. Limita el trabajo a documentación y deja la liberación a una decisión humana."
  }),
  // El servidor autoriza la competencia en un RequestContext nuevo por solicitud.
  permiteSkill: ({ requestContext }) => requestContext?.get("maferEntrega") === true
};

export function crearEquipoEntrega(apiKey, archivo) {
  return crearEquipoLocal(apiKey, archivo, perfil);
}

export const skillEntrega = perfil.skill;
