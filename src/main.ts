import { skat } from "./Game.js";
import { utils } from "./Platform";

async function start(): Promise<void> {
    try {
        await utils.set_locale();
        skat.renderInit();
        void skat.pollState();
    } catch (error) {
        console.error("Skat initialization failed:", error);
        const message = document.createElement("p");
        message.setAttribute("role", "alert");
        message.textContent = `Skat could not start: ${String(error)}`;
        document.body.appendChild(message);
    }
}

void start();
