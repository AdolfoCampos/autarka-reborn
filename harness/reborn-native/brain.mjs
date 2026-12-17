import { LibSQLStore } from "@mastra/libsql";
import { resolve } from "node:path";
import { crearEquipo } from "./team.mjs";

export function crearEquipoLocal(apiKey, archivo, perfil) {
  const storage = new LibSQLStore({ id: "brain-local", url: "file:" + resolve(archivo) });
  return { ...crearEquipo(apiKey, storage, perfil), storage };
}
