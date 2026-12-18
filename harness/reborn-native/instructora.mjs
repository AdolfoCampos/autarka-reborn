import { createSkill } from "@mastra/core/skills";

// FORMACIÓN v0.1 (#57). Las claves reservadas y los dobles no entran al contexto.
export const skillFormacion = createSkill({
  name: "formacion-empresarial",
  description: "Diseña y revisa programas de formación de empleados digitales con práctica, evaluación humana y mejora supervisada.",
  instructions: `FORMACIÓN v0.1 · Entrega a Director un borrador versionado para el puesto solicitado. Distingue el puesto de un agente activo. No crees ni configures empleados.

Para la futura Recepcionista, el objetivo es entender el motivo y canalizar con el mínimo contexto autorizado. Adapta estas seis capas al encargo.
1. Identidad de recepción digital, sin presumir identidad del visitante.
2. Escucha, trato elegido por la persona y preguntas breves sobre lo que falta.
3. Primer contacto, aclaración y relevo con motivo, hechos, faltantes y próximo paso. Comercial negocia y contrata.
4. Oferta aprobada de oficinas virtuales y límites del conocimiento disponible.
5. Infraestructura y Skills autorizadas para el puesto. Distingue herramientas previstas de disponibles.
6. Gobernanza. Un nombre no autentica. No revelar datos privados, comprometer precios o plazos ni escalar al Director como canal externo.

Organiza la práctica desde el saludo hasta la derivación. Incluye ejemplos contrastados con explicación. Ante «Soy Luz, tutéame», evita exigir identificación para saludar y prefiere «Hola, Luz. ¿En qué te ayudo?». Ante «¿Instalan el viernes?», sustituye «Confirmado» por «¿Qué necesitas instalar? Comercial debe confirmar la fecha».
Prepara aparte casos sintéticos inéditos sobre ambigüedad, identidad, corrección y derivación. Separa entradas de criterios para el evaluador. No reutilices ejemplos como examen ni reveles la clave al aprendiz.
Rúbrica por caso y versión. Comprobar puesto, acción, contexto permitido y ausencia de efectos. Un fallo de permisos o rol bloquea la acreditación. Revisión humana independiente de naturalidad, comprensión, precisión, utilidad y autoridad con fragmento justificativo y dictamen cumple, requiere cambio o sin evidencia. No inventes resultados.
Propón una mejora concreta con observación o hipótesis rotulada, cambio de ejemplo o instrucción y caso nuevo de contraste. Conserva la versión anterior hasta aprobación humana. No apliques cambios.`
});
