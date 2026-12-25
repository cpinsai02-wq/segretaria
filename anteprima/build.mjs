import mainSHA from "./verify-base.mjs";
// Bundle locale con gli stessi componenti della UI. Nessun accesso a Next, Supabase o .env.
import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const demo = process.argv.includes("--aria");
const [result, css, font, icon] = await Promise.all([
  build({
    entryPoints: ["anteprima/index.tsx"], bundle: true, minify: true,
    write: false, jsx: "automatic", define: { "process.env.NEXT_PUBLIC_ARIA_DEMO": JSON.stringify(demo ? "1" : "0"), "process.env.NEXT_PUBLIC_OFFLINE_PREVIEW": '"1"', "process.env.NODE_ENV": '"production"' },
    alias: {
      "next/navigation": "./anteprima/navigation.tsx",
      "next/link": "./anteprima/navigation.tsx",
      "next/image": "./anteprima/image.tsx",
      "@/app/lib/api-client": "./anteprima/data.js",
      "@/lib/supabase/client": "./anteprima/data.js",
    },
  }),
  readFile("app/globals.css","utf8").then(input => postcss([tailwind({optimize:true})]).process(input, { from: "app/globals.css" })),
  readFile("app/fonts/montserrat.woff2","base64"), readFile("app/icon.png","base64"),
]);
// L'anteprima resta autonoma anche con connect-src disabilitato.
let styles = css.css;
for (const name of ["AriA", "AriA-curiosa"]) {
  const svg = await readFile(`public/aria/${name}.svg`, "base64");
  styles = styles.replaceAll(`/aria/${name}.svg`, `data:image/svg+xml;base64,${svg}`);
}
for (const name of ["curiosa", "felice", "sorpresa", "triste"]) {
  const data = await readFile(`public/aria/${name}.webp`, "base64");
  styles = styles.replaceAll(`/aria/${name}.webp`, `data:image/webp;base64,${data}`);
}
const html = `<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<meta name="segretaria-base" content="${mainSHA}">
<title>SegretarIA · AriA — Locale · ${mainSHA.slice(0,7)}</title>
<link rel="icon" href="data:image/png;base64,${icon}">
<style>@font-face{font-family:Montserrat;font-weight:100 900;src:url(data:font/woff2;base64,${font})} :root{--font-montserrat:Montserrat}
${styles}</style></head><body><div id="root"></div><script>${result.outputFiles[0].text.replaceAll("</script","<\\/script")}</script></body></html>`;
await mkdir("out",{recursive:true});
await writeFile(demo ? "out/SegretarIA-AriA.html" : "out/SegretarIA.html",html);
