import { readFile } from "node:fs/promises";
import { summarizeHistories } from "./history-validator.mjs";

if (process.argv.length !== 3) {
    console.error("Usage: node tools/validate-histories.mjs <export.json>");
    process.exitCode = 2;
} else {
    try {
        const histories = JSON.parse(await readFile(process.argv[2], "utf8"));
        const summary = summarizeHistories(histories);
        console.log(JSON.stringify(summary, null, 2));
        if (summary.invalid > 0) process.exitCode = 1;
    } catch (error) {
        console.error(error instanceof SyntaxError ? "Unable to validate export: invalid JSON." : `Unable to validate export: ${error.message}`);
        process.exitCode = 2;
    }
}
