import type { FileStore } from "../../lib/expenses-offline/store";

/**
 * The app's storage of copied files, in memory, for the tests of «Por subir»: a file is its path. `lose(path)` takes one away
 * as the system would; `failNext()` makes the next copy fail.
 */
export function memoryFiles(): FileStore & { paths: Set<string>; lose: (path: string) => void; failNext: () => void } {
  const paths = new Set<string>();
  let failing = false;

  return {
    paths,
    lose: (path) => {
      paths.delete(path);
    },
    failNext: () => {
      failing = true;
    },
    copyIn: (id, uri, name) => {
      if (failing) {
        failing = false;
        return Promise.reject(new Error("The copy failed."));
      }
      const path = `file:///docs/humetria-expenses/${id}/${name}`;
      if (uri !== path) paths.add(path);
      return Promise.resolve(path);
    },
    remove: (id) => {
      for (const path of paths) if (path.startsWith(`file:///docs/humetria-expenses/${id}/`)) paths.delete(path);
      return Promise.resolve();
    },
    exists: (path) => Promise.resolve(paths.has(path)),
  };
}
