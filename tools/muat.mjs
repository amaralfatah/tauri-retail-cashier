// Muat modul aplikasi (termasuk .tsx dan alias "@/") di Node lewat Vite, supaya tes memakai kode yang sama dengan aplikasi.
import path from "node:path";
import { createServer } from "vite";

const akar = path.resolve(import.meta.dirname, "..");

/** `berkas` ditulis dari akar proyek, mis. "/src/components/Struk.tsx". */
export async function muat(berkas) {
  const server = await createServer({
    root: akar,
    configFile: false,
    appType: "custom",
    logLevel: "error",
    resolve: { alias: { "@": path.join(akar, "src") } },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return await server.environments.ssr.runner.import(berkas);
  } finally {
    await server.close();
  }
}
