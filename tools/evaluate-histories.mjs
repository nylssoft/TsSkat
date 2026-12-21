import { readFile } from "node:fs/promises";
import { createServer } from "vite";
import { evaluateDevelopment } from "./history-evaluation.mjs";

if (process.argv.length !== 3) {
    console.error("Usage: node tools/evaluate-histories.mjs <export.json>");
    process.exitCode = 2;
} else {
    let server;
    try {
        const histories = JSON.parse(await readFile(process.argv[2], "utf8"));
        server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true }, logLevel: "silent" });
        const { skatengine } = await server.ssrLoadModule("/SkatEngine.js");
        let riskWarnings = 0;
        const originalWarn = console.warn;
        let report;
        try {
            console.warn = (...args) => {
                if (args[0] === "Computer card history is incomplete or inconsistent; using play heuristics without risk estimates.") riskWarnings++;
                else originalWarn(...args);
            };
            report = evaluateDevelopment(histories, skatengine);
        } finally {
            console.warn = originalWarn;
        }
        report.riskEstimateWarnings = riskWarnings;
        console.log(JSON.stringify(report, null, 2));
        if (report.excluded.invalid > 0) process.exitCode = 1;
    } catch (error) {
        console.error(error instanceof SyntaxError ? "Unable to evaluate export: invalid JSON." : `Unable to evaluate export: ${error.message}`);
        process.exitCode = 2;
    } finally {
        if (server) await server.close();
    }
}
