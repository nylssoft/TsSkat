import { skat } from "./Game.js";
import { utils } from "./Platform";
import Collapse from "bootstrap/js/dist/collapse";

for (const phase of ["show", "hide"]) {
    document.addEventListener(`${phase}.bs.collapse`, event => {
        const panel = event.target;
        if (!(panel instanceof HTMLElement) || panel.id !== "skat-options") return;
        const completed = phase === "show" ? "shown" : "hidden";
        panel.addEventListener(`${completed}.bs.collapse`, () => Collapse.getInstance(panel)?.dispose(), { once: true });
    });
}

async function start(): Promise<void> {
    try {
        await utils.set_locale();
        skat.renderInit();
        void skat.pollState();
    } catch (error) {
        console.error("Skat initialization failed:", error);
        const message = document.createElement("p");
        message.className = "alert alert-danger m-3";
        message.setAttribute("role", "alert");
        message.textContent = `Skat could not start: ${String(error)}`;
        document.body.appendChild(message);
    }
}

void start();
