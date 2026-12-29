// Builds the page into this folder. Run from growth/: node site/build.mjs
// SITE_URL=https://example.com/since/ adds the address that link previews need.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = dirname(fileURLToPath(import.meta.url)), pub = resolve(here, "../web/public"), at = (...p) => resolve(here, ...p);
let site = process.env.SITE_URL ?? "";
if (site) { const u = new URL(site); if (u.protocol !== "https:") throw new Error("SITE_URL has to start with https://"); site = u.origin + u.pathname.replace(/\/?$/, "/"); }

const made = await build({ configFile: false, root: at("src"), publicDir: false, logLevel: "warn", build: { write: false, target: "es2022", modulePreload: false, rollupOptions: { input: at("src/page.ts"), output: { format: "es", entryFileNames: "page.js" } } } });
writeFileSync(at("page.js"), [made].flat()[0].output[0].code);
const page = readFileSync(at("src/index.html"), "utf8").replaceAll("%SITE%", site).replace("<!--CANONICAL-->", site ? `<link rel="canonical" href="${site}"><meta property="og:url" content="${site}">` : "");
writeFileSync(at("index.html"), page);
cpSync(at("src/page.css"), at("page.css"));
cpSync(resolve(pub, "icon.jpg"), at("icon.jpg"));
cpSync(resolve(pub, "patterns"), at("patterns"), { recursive: true });
mkdirSync(at("fonts"), { recursive: true });
for (const f of ["Allo-Medium.otf", "Allo-SemiBold.otf", "Allo-Bold.otf", "Allo-Black.otf", "Allo-OFL.txt"]) cpSync(resolve(pub, "fonts", f), at("fonts", f));
console.log(`Built site/${site ? ` for ${site}` : ". Set SITE_URL before publishing, or link previews won't show the picture"}`);
