import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "vite";

class Storage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
    removeItem(key) { this.values.delete(key); }
}

class Element {
    children = [];
    style = {};
    className = "";
    textContent = "";
    appendChild(child) { this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
    setAttribute() {}
    addEventListener() {}
}

let server, skat, utils, nextFrame;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom", optimizeDeps: { noDiscovery: true } });
    ({ utils } = await server.ssrLoadModule("/Platform.ts"));
    ({ skat } = await server.ssrLoadModule("/Game.js"));
    globalThis.window = {
        location: new URL("http://localhost:8080/skat/?embedded=1"),
        localStorage: new Storage(), sessionStorage: new Storage(),
        requestAnimationFrame: callback => { nextFrame = callback; },
        matchMedia: () => ({ matches: false })
    };
    globalThis.document = {
        body: new Element(), createElement: () => new Element(), getElementById: () => null
    };
});

after(async () => {
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
});

test("computer declarer picks up two cards, discards two, starts and the forehand plays", () => {
    const colors = ["Diamonds", "Hearts", "Spades", "Clubs"];
    const values = ["Digit7", "Digit8", "Digit9", "Digit10", "Jack", "Queen", "King", "Ace"];
    const card = nr => ({ orderNumber: nr, color: colors[Math.floor(nr / 8)], value: values[nr % 8] });
    const names = ["TEXT_YOU", "TEXT_COMPUTER_1", "TEXT_COMPUTER_2"];
    const human = names[0], forehand = names[1], declarer = names[2];
    const hands = new Map([[human, [card(0)]], [forehand, [card(1)]],
        [declarer, [28, 12, 24, 25, 26, 8, 9, 10, 23, 7].map(card)]]);
    let skatCards = [card(15), card(11)];
    let selectedGame = { type: "Grand", option: {} };
    let skatTaken = false, started = false, currentPlayer = declarer, revision = 0;
    const stitch = [];
    const operations = [], selectedGames = [];
    const model = viewer => {
        const players = names.map(name => ({ name, game: selectedGame, summaryLabel: `SUMMARY:${name}:0`, bidStatus: 0 }));
        const player = players.find(p => p.name === viewer);
        const gamePlayer = players[2];
        const isDeclarer = viewer === declarer;
        const actions = !started && isDeclarer && !skatTaken ? [{ name: "TakeSkat", descriptionLabel: "Take" }] :
            !started && isDeclarer && skatTaken && skatCards.length === 2 ? [{ name: "StartGame", descriptionLabel: "Start" }] : [];
        return {
            state: revision, internalState: String(revision), allUsers: players,
            currentUser: { name: viewer, startGameConfirmed: true },
            skatTable: {
                player, players, gamePlayer, currentPlayer: players.find(p => p.name === currentPlayer),
                gameStarted: started, gameEnded: false, skatTaken, actions,
                cards: [...hands.get(viewer)], skat: isDeclarer && skatTaken && !started ? [...skatCards] : [],
                playableCards: started ? (viewer === currentPlayer ? [...hands.get(viewer)] : []) :
                    (isDeclarer && skatTaken && skatCards.length < 2 ? [...hands.get(viewer)] : []),
                stitch: [...stitch], lastStitch: [], stitches: [], ouvert: [], messageLabels: [], gameCounter: 1
            }
        };
    };
    utils.fetch_photo = () => {};
    utils.fetch_api_call = (url, init, resolve) => {
        const body = JSON.parse(init.body);
        if (url === "/api/skat/computer/model") {
            resolve(model(body.CurrentPlayerName));
            return;
        }
        if (url === "/api/skat/computer/game") {
            selectedGame = { ...body.GameModel, option: {} };
            selectedGames.push(body.GameModel);
            operations.push("game");
        } else if (url === "/api/skat/computer/bid") {
            operations.push(body.Action);
            if (body.Action === "TakeSkat") skatTaken = true;
            else if (body.Action === "StartGame") {
                assert.equal(skatCards.length, 2);
                assert.equal(hands.get(declarer).length, 10);
                started = true;
                currentPlayer = forehand;
            } else assert.fail(`Unexpected action ${body.Action}`);
        } else if (url === "/api/skat/computer/pickupskat") {
            operations.push("pickup");
            const index = skatCards.findIndex(c => c.orderNumber === body.Card);
            assert.notEqual(index, -1);
            hands.get(declarer).push(...skatCards.splice(index, 1));
        } else if (url === "/api/skat/computer/playcard") {
            const hand = hands.get(body.CurrentPlayerName);
            const index = hand.findIndex(c => c.orderNumber === body.Card);
            assert.notEqual(index, -1);
            const [played] = hand.splice(index, 1);
            if (!started) {
                operations.push("discard");
                skatCards.push(played);
            } else {
                operations.push("play");
                assert.equal(body.CurrentPlayerName, forehand);
                stitch.push(played);
                currentPlayer = human;
            }
        } else assert.fail(`Unexpected endpoint ${url}`);
        resolve(String(++revision));
    };
    skat.renderInit();
    for (let frame = 0; frame < 1000 && !operations.includes("play"); frame++) nextFrame();
    assert.deepEqual(operations, ["game", "TakeSkat", "pickup", "pickup", "game", "discard", "discard", "StartGame", "play"]);
    assert.deepEqual(selectedGames, [{ type: "Color", color: "Clubs" }, { type: "Color", color: "Hearts" }]);
    assert.equal(stitch.length, 1);
    assert.equal(currentPlayer, human);
    const find = element => element.className === "text-body-secondary" ? element : element.children.map(find).find(Boolean);
    const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
    assert.equal(find(document.body).textContent, `HEADER_SKAT v${version}`);
});
