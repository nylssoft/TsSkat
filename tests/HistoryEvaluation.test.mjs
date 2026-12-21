import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { dealKey, splitForDeal, playerPositions, evaluateDevelopment, seedForPosition } from "../tools/history-evaluation.mjs";
import { validateHistory } from "../tools/history-validator.mjs";

const colors = ["Diamonds", "Hearts", "Spades", "Clubs"];
const values = ["Digit7", "Digit8", "Digit9", "Digit10", "Jack", "Queen", "King", "Ace"];
const points = [0, 0, 0, 10, 2, 3, 4, 11];
const card = n => ({ orderNumber: n, color: colors[Math.floor(n / 8)], value: values[n % 8] });
function game(offset = 0, handGame = false) {
    const deck = Array.from({ length: 32 }, (_, i) => (i + offset) % 32);
    const hands = [deck.slice(0, 10), deck.slice(10, 20), deck.slice(20, 30)];
    const skat = deck.slice(30), back = handGame ? [] : hands[0].slice(0, 2);
    const h = { gameText: handGame ? "Grand Hand" : "Grand", gameTextLabels: [], gamePlayerName: "p1", gamePlayerScore: 0, gameValue: 24,
        playerCards: hands.map((items, i) => ({ playerName: `p${i + 1}`, cards: items.map(card) })),
        skat: skat.map(card), back: back.map(card), played: [] };
    if (!handGame) hands[0] = hands[0].slice(2).concat(skat);
    const category = n => n % 8 === 4 ? -1 : Math.floor(n / 8);
    const strength = n => category(n) === -1 ? 100 + Math.floor(n / 8) : [0,1,2,6,0,3,4,7][n % 8];
    let lead = 0;
    for (let round = 0; round < 10; round++) {
        const trick = [];
        for (let turn = 0; turn < 3; turn++) {
            const player = (lead + turn) % 3, available = hands[player];
            const following = turn ? available.filter(n => category(n) === category(trick[0].n)) : available;
            const n = (following.length ? following : available)[0];
            available.splice(available.indexOf(n), 1); trick.push({ player, n });
            h.played.push({ player: `p${player + 1}`, card: card(n) });
        }
        const trumps = trick.filter(play => category(play.n) === -1);
        const contenders = trumps.length ? trumps : trick.filter(play => category(play.n) === category(trick[0].n));
        lead = contenders.reduce((a, b) => strength(a.n) > strength(b.n) ? a : b).player;
        if (lead === 0) h.gamePlayerScore += trick.reduce((sum, play) => sum + points[play.n % 8], 0);
    }
    h.gamePlayerScore += (handGame ? skat : back).reduce((sum, n) => sum + points[n % 8], 0);
    assert.equal(validateHistory(h).status, "complete");
    return h;
}
function forSplit(split) {
    for (let i = 0; i < 32; i++) { const h = game(i); if (splitForDeal(dealKey(h)) === split) return h; }
    throw new Error(`No fixture for ${split}`);
}

test("split is deterministic, independent of names, hand order, history order and duplicate games", () => {
    const h = game(), changed = structuredClone(h);
    changed.playerCards.reverse();
    for (const hand of changed.playerCards) { hand.playerName += "changed"; hand.cards.reverse(); }
    changed.skat.reverse();
    assert.equal(dealKey(h), dealKey(changed));
    assert.equal(splitForDeal(dealKey(h)), splitForDeal(dealKey(changed)));
    assert.equal(splitForDeal(dealKey(h)), splitForDeal(dealKey(h)));
    assert.notEqual(splitForDeal(dealKey(forSplit("development"))), splitForDeal(dealKey(forSplit("holdout"))));
});

test("positions expose only the acting hand, public past plays and own discarded cards", () => {
    const h = game(), positions = [...playerPositions(h)];
    assert.equal(positions.length, 30);
    assert.equal(positions[0].role, "declarer");
    assert.deepEqual(positions[0].knownDiscards, h.back.map(c => ({ orderNumber: c.orderNumber, color: c.color, value: c.value })));
    assert.equal(positions[0].previousPlays.length, 0);
    assert.equal(positions[0].model.skatTable.cards.length, 10);
    assert.deepEqual(Object.keys(positions[0].model.skatTable).sort(), ["cards", "currentPlayer", "gamePlayer", "gameStarted", "playableCards", "players", "stitch"].sort());
    assert.equal(positions[1].role, "defender");
    assert.deepEqual(positions[1].knownDiscards, []);
    assert.equal(positions[1].previousPlays.length, 1);
    assert.deepEqual(positions[1].model.skatTable.stitch, [positions[1].previousPlays[0].card]);
    assert.ok(positions.every(p => p.model.skatTable.playableCards.some(c => c.orderNumber === p.recorded)));
    assert.equal(positions[4].previousPlays.length, 4);
    assert.equal(positions[4].model.skatTable.stitch.length, 1);
    const changedAnswer = structuredClone(positions[1]);
    changedAnswer.recorded = -1;
    assert.equal(seedForPosition(changedAnswer), seedForPosition(positions[1]));
    const handPositions = [...playerPositions(game(0, true))];
    assert.equal(handPositions[0].role, "declarer");
    assert.deepEqual(handPositions[0].knownDiscards, []);
    assert.throws(() => [...playerPositions({})], /validated complete/);
});

test("evaluator never chooses for holdout and uses deterministic RNG restored afterwards", () => {
    const development = forSplit("development"), holdout = forSplit("holdout");
    let choices = 0;
    const fake = {
        initComputerPlayModel() {}, storeComputerDiscard() {}, storeComputerPlayCard() {},
        chooseComputerPlayCard(model) { choices++; const legal = model.skatTable.playableCards; return legal[Math.floor(Math.random() * legal.length)]; }
    };
    const random = Math.random;
    const a = evaluateDevelopment([development, holdout], fake);
    assert.equal(choices, 30); assert.equal(Math.random, random);
    assert.equal(a.development, 1); assert.equal(a.holdout, 1); assert.equal(a.overall.decisions, 30);
    const b = evaluateDevelopment([holdout, development], fake);
    assert.deepEqual(a, b);
    const invalid = { ...development, played: [] };
    assert.equal(evaluateDevelopment([invalid], fake).excluded.incomplete, 1);
    const broken = { ...fake, chooseComputerPlayCard() { throw new Error("failed"); } };
    assert.throws(() => evaluateDevelopment([development], broken), /failed/);
    assert.equal(Math.random, random);
});

test("rejects an illegal engine decision", () => {
    const fake = { initComputerPlayModel() {}, storeComputerDiscard() {}, storeComputerPlayCard() {}, chooseComputerPlayCard() { return { orderNumber: -1 }; } };
    assert.throws(() => evaluateDevelopment([forSplit("development")], fake), /illegal card/);
});

let server, engine;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true }, logLevel: "silent" });
    ({ skatengine: engine } = await server.ssrLoadModule("/SkatEngine.js"));
});
after(async () => { await server.close(); });
test("real engine produces a repeatable, legal complete baseline", () => {
    const h = forSplit("development");
    const first = evaluateDevelopment([h], engine);
    const second = evaluateDevelopment([h], engine);
    assert.deepEqual(first, second);
    assert.equal(first.overall.decisions, 30);
    assert.equal(first.byRole.declarer.decisions, 10);
    assert.equal(first.byRole.defender.decisions, 20);
});
