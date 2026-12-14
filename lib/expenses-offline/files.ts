import { Directory, File, Paths } from "expo-file-system";

import type { FileStore } from "./store";

/**
 * The files of «Por subir» in the app's documents, `humetria-expenses/{slug}/{id}/`: never the cache, which the system may
 * empty while an expense waits for signal.
 */
export function deviceFiles(slug: string): FileStore {
  const folder = (id: string) => new Directory(Paths.document, "humetria-expenses", slug, id);
  return {
    async copyIn(id, uri, name) {
      const directory = folder(id);
      const target = new File(directory, name.replace(/[/\\]/g, "-"));
      if (target.uri === uri) return target.uri;
      directory.create({ intermediates: true, idempotent: true });
      await new File(uri).copy(target, { overwrite: true });
      return target.uri;
    },
    remove(id) {
      const directory = folder(id);
      if (directory.exists) directory.delete();
      return Promise.resolve();
    },
    exists: (path) => Promise.resolve(new File(path).exists),
  };
}
