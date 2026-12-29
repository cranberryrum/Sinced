import { spawn } from "node:child_process";
const run = (cmd, args) => spawn(cmd, args, { stdio: "inherit" });
const kids = [run("node", ["--disable-warning=ExperimentalWarning", "--watch", "server/index.ts"]), run("npx", ["vite"])];
const stop = () => { kids.forEach((k) => k.kill()); process.exit(); };
process.on("SIGINT", stop); process.on("SIGTERM", stop); kids.forEach((k) => k.on("exit", stop));
