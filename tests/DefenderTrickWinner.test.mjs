import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server, engine;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true }, logLevel: "silent" });
    ({ skatengine: engine } = await server.ssrLoadModule("/SkatEngine.js"));
});
after(async () => { await server.close(); });
const card = (color, value) => ({ color, value });
function choose(game, first, second, cards) {
    const declarer = { name: "Declarer", game };
    const defender = { name: "Defender" };
    const m = { skatTable: { gamePlayer: declarer, currentPlayer: defender, players: [declarer, { name: "Partner" }, defender],
        gameStarted: true, stitch: [first, second], cards, playableCards: cards } };
    engine.initComputerPlayModel("Human");
    const originalWarn = console.warn, warnings = [];
    try {
        console.warn = message => warnings.push(message);
        const result = engine.chooseComputerPlayCard(m);
        assert.equal(warnings.length, 1);
        assert.match(warnings[0], /history is incomplete or inconsistent/);
        return result;
    } finally { console.warn = originalWarn; }
}

test("defender captures declarer's led suit despite a higher off-suit discard", () => {
    const king = card("Clubs", "King"), seven = card("Clubs", "Digit7");
    assert.equal(choose({ type: "Grand" }, card("Clubs", "Digit9"), card("Hearts", "Ace"), [king, seven]), king);
});

test("defender captures a suit trump despite a higher off-suit discard", () => {
    const king = card("Hearts", "King"), seven = card("Hearts", "Digit7");
    assert.equal(choose({ type: "Color", color: "Hearts" }, card("Hearts", "Digit9"), card("Spades", "Ace"), [king, seven]), king);
});

test("defender captures declarer's trump with a higher jack rather than a lower one", () => {
    const clubsJack = card("Clubs", "Jack"), diamondsJack = card("Diamonds", "Jack");
    assert.equal(choose({ type: "Grand" }, card("Spades", "Jack"), card("Hearts", "Jack"), [clubsJack, diamondsJack]), clubsJack);
});

test("defender follows led suit and cannot beat an opponent's trump with a side-suit ace", () => {
    const ace = card("Clubs", "Ace"), seven = card("Clubs", "Digit7");
    const declarer = { name: "Declarer", game: { type: "Grand" } };
    const defender = { name: "Defender" };
    const m = { skatTable: { gamePlayer: declarer, currentPlayer: defender, players: [{ name: "Partner" }, declarer, defender],
        gameStarted: true, stitch: [card("Clubs", "Digit9"), card("Diamonds", "Jack")], cards: [ace, seven], playableCards: [ace, seven] } };
    engine.initComputerPlayModel("Human");
    const originalWarn = console.warn;
    try { console.warn = () => {}; assert.equal(engine.chooseComputerPlayCard(m), seven); }
    finally { console.warn = originalWarn; }
});
