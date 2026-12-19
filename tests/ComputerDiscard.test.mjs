import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

let server, engine;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom", optimizeDeps: { noDiscovery: true } });
    ({ skatengine: engine } = await server.ssrLoadModule("/SkatEngine.js"));
});
after(async () => { await server.close(); });

const card = (color, value) => ({ color, value });
const choose = (game, cards, playableCards = cards) => engine.chooseComputerDiscardCard({ skatTable: {
    gamePlayer: { game }, cards, playableCards
} });
const hearts = { type: "Color", color: "Hearts" };

test("secures a singleton side ten instead of a low card", () => {
    const ten = card("Spades", "Digit10"), low = card("Clubs", "Digit7");
    assert.equal(choose(hearts, [ten, low, card("Hearts", "Ace")]), ten);
});

test("secures an unprotected side ten even with a small card in its suit", () => {
    const ten = card("Spades", "Digit10"), low = card("Spades", "Digit7");
    assert.equal(choose(hearts, [ten, low, card("Clubs", "Digit8")]), ten);
});

test("keeps a ten protected by its ace and secures another vulnerable ten", () => {
    const protectedTen = card("Spades", "Digit10"), ace = card("Spades", "Ace"), exposedTen = card("Clubs", "Digit10");
    assert.equal(choose(hearts, [protectedTen, ace, exposedTen, card("Diamonds", "Digit7")]), exposedTen);
});

test("secures two exposed tens across both discard decisions with twelve cards", () => {
    const first = card("Spades", "Digit10"), second = card("Clubs", "Digit10");
    const cards = [first, second, card("Diamonds", "Digit7"), card("Diamonds", "King"),
        card("Hearts", "Ace"), card("Hearts", "Digit10"), card("Hearts", "King"), card("Hearts", "Queen"),
        card("Clubs", "Jack"), card("Spades", "Jack"), card("Hearts", "Jack"), card("Diamonds", "Jack")];
    const chosen = choose(hearts, cards);
    assert.ok(chosen === first || chosen === second);
    assert.equal(choose(hearts, cards.filter(c => c !== chosen)), chosen === first ? second : first);
});

test("keeps an ace-ten combination rather than discarding either for points", () => {
    const ten = card("Spades", "Digit10"), ace = card("Spades", "Ace"), low = card("Clubs", "Digit7");
    assert.equal(choose(hearts, [ten, ace, low]), low);
});

test("preserves trump ten and jacks instead of treating them as vulnerable side cards", () => {
    const trumpTen = card("Hearts", "Digit10"), jack = card("Clubs", "Jack"), low = card("Spades", "Digit7");
    assert.equal(choose(hearts, [trumpTen, jack, low]), low);
    assert.equal(choose({ type: "Grand" }, [jack, low]), low);
});

test("Grand also secures an exposed ten and uses only playable cards", () => {
    const ten = card("Spades", "Digit10"), low = card("Clubs", "Digit7"), king = card("Diamonds", "King");
    assert.equal(choose({ type: "Grand" }, [ten, low, king]), ten);
    assert.ok([low, king].includes(choose({ type: "Grand" }, [ten, low, king], [low, king])));
});

test("Null continues to discard dangerous high cards, not low safe cards", () => {
    const ace = card("Spades", "Ace"), low = card("Clubs", "Digit7");
    assert.equal(choose({ type: "Null" }, [ace, low]), ace);
});
