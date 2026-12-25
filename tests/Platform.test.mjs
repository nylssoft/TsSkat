import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

let server;
let utils;
let translate;
let engine;

before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true } });
    ({ utils, _T: translate } = await server.ssrLoadModule("/Platform.ts"));
    ({ skatengine: engine } = await server.ssrLoadModule("/SkatEngine.js"));
    const makeStorage = () => {
        const values = new Map();
        return {
            getItem: key => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value),
            removeItem: key => values.delete(key),
        };
    };
    globalThis.window = {
        localStorage: makeStorage(),
        sessionStorage: makeStorage(),
        location: { origin: "http://localhost:8080" },
    };
    window.localStorage.setItem("locale", "de-DE");
    globalThis.document = { documentElement: {} };
});

after(async () => {
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
});

test("prefers the portal language and retains standalone fallbacks", async t => {
    window.sessionStorage.setItem("locale", "fr");
    window.sessionStorage.setItem("portal-display-locale", "en");
    assert.equal(utils.get_locale(), "en");
    window.sessionStorage.setItem("portal-display-locale", "de");
    window.localStorage.setItem("locale", "en");
    assert.equal(utils.get_locale(), "de");
    window.sessionStorage.removeItem("portal-display-locale");
    assert.equal(utils.get_locale(), "en");
    window.localStorage.removeItem("locale");
    assert.equal(utils.get_locale(), "fr");
    window.sessionStorage.removeItem("locale");
    assert.equal(utils.get_locale(), navigator.language);
    window.sessionStorage.setItem("portal-display-locale", "de");
    window.localStorage.setItem("locale", "en");

    const urls = [];
    t.mock.method(globalThis, "fetch", async url => {
        urls.push(url);
        return Response.json(urls.length === 1 ? "/locale/de.json" : { TURN: "Am Zug: {0}" });
    });
    await utils.set_locale();
    assert.deepEqual(urls, ["/api/pwdman/locale/url/de", "http://localhost:8080/locale/de.json"]);
    assert.equal(translate("TURN", "Computer"), "Am Zug: Computer");
    assert.equal(document.documentElement.lang, "de");
});

test("reports API errors to the caller", async t => {
    t.mock.method(globalThis, "fetch", async () => new Response("Unavailable", { status: 503, statusText: "Unavailable" }));
    t.mock.method(console, "error", () => {});
    const message = await new Promise(resolve => utils.fetch_api_call("/api/skat/model", undefined, () => resolve("unexpected success"), resolve));
    assert.equal(message, "503 Unavailable");
});

test("preserves reservation validation messages from JSON and Problem Details responses", async t => {
    for (const contentType of ["application/json", "application/problem+json; charset=utf-8"]) {
        await t.test(contentType, async t => {
            t.mock.method(globalThis, "fetch", async () => Response.json(
                { title: "ERROR_RESERVATION_REQUIREMENT", status: 400 },
                { status: 400, statusText: "Bad Request", headers: { "content-type": contentType } },
            ));
            t.mock.method(console, "error", () => {});
            const message = await new Promise(resolve => utils.fetch_api_call(
                "/api/skat/reservation", { method: "POST" }, () => resolve("unexpected success"), resolve,
            ));
            assert.equal(message, "ERROR_RESERVATION_REQUIREMENT");
        });
    }
});

test("uses a complete authenticated session, but not one awaiting a second password", () => {
    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "token" }));
    assert.equal(utils.get_authentication_token(), "token");
    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "token", requiresPass2: true }));
    assert.equal(utils.get_authentication_token(), undefined);
    window.sessionStorage.removeItem("pwdman-state");
});

test("recognizes trumps for suit, grand and null games", () => {
    const jack = { color: "Clubs", value: "Jack" };
    const heart = { color: "Hearts", value: "Ace" };
    assert.equal(engine.isTrump({ type: "Color", color: "Hearts" }, jack), true);
    assert.equal(engine.isTrump({ type: "Color", color: "Hearts" }, heart), true);
    assert.equal(engine.isTrump({ type: "Grand" }, heart), false);
    assert.equal(engine.isTrump({ type: "Grand" }, jack), true);
    assert.equal(engine.isTrump({ type: "Null" }, jack), false);
});

test("moves to the next active player at a four-player table", () => {
    const players = ["A", "B", "C", "D"].map(name => ({ name }));
    const model = { skatTable: { players, inactivePlayer: players[1] } };
    assert.equal(engine.getNextPlayer(model, players[0]), players[2]);
    assert.equal(engine.getNextPlayer(model, players[3]), players[0]);
});

test("bids when a strong hand supports the next legal value", () => {
    const cards = ["Clubs", "Spades", "Hearts", "Diamonds"].map(color => ({ color, value: "Jack" }));
    cards.push(...["Clubs", "Spades", "Hearts", "Diamonds"].map(color => ({ color, value: "Ace" })));
    const model = {
        skatTable: {
            cards,
            currentBidValue: 0,
            actions: [{ name: "Bid" }, { name: "PassBid" }]
        }
    };
    assert.equal(engine.chooseComputerBidAction(model), "Bid");
});

test("chooses a playable contract and rejects unsupported bid actions", () => {
    const cards = ["Clubs", "Spades", "Hearts", "Diamonds"].map(color => ({ color, value: "Jack" }));
    cards.push(...["Clubs", "Spades", "Hearts", "Diamonds"].map(color => ({ color, value: "Ace" })));
    const game = engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 0 } });
    assert.ok(["Grand", "Color"].includes(game.type));
    if (game.type == "Color") assert.ok(["Clubs", "Spades", "Hearts", "Diamonds"].includes(game.color));
    assert.equal(engine.chooseComputerBidAction({ skatTable: { cards, actions: [] } }), undefined);
});

test("discards a dangerous high card in Null and preserves trumps in a suit game", () => {
    const ace = { color: "Hearts", value: "Ace", orderNumber: 7 };
    const lowCard = { color: "Diamonds", value: "Digit7", orderNumber: 0 };
    const nullModel = { skatTable: { gamePlayer: { game: { type: "Null" } }, cards: [ace, lowCard], playableCards: [ace, lowCard] } };
    assert.equal(engine.chooseComputerDiscardCard(nullModel), ace);

    const jack = { color: "Clubs", value: "Jack", orderNumber: 28 };
    const sideLowCard = { color: "Diamonds", value: "Digit7", orderNumber: 0 };
    const suitModel = { skatTable: { gamePlayer: { game: { type: "Color", color: "Hearts" } }, cards: [jack, sideLowCard], playableCards: [jack, sideLowCard] } };
    assert.equal(engine.chooseComputerDiscardCard(suitModel), sideLowCard);
});
