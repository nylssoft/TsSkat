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

const hand = (pairs) => pairs.map(([color, value]) => ({ color, value }));
const action = (cards, currentBidValue, hold = false) => engine.chooseComputerBidAction({
    skatTable: {
        cards, currentBidValue,
        actions: hold ? [{ name: "HoldBid" }, { name: "PassHold" }] : [{ name: "Bid" }, { name: "PassBid" }]
    }
});

const strong = hand([
    ["Clubs", "Jack"], ["Spades", "Jack"],
    ["Hearts", "Ace"], ["Hearts", "Digit10"], ["Hearts", "King"], ["Hearts", "Digit7"],
    ["Spades", "Ace"], ["Spades", "Digit10"], ["Diamonds", "Ace"], ["Diamonds", "Digit7"]
]);
const weak = hand([
    ["Clubs", "Jack"], ["Diamonds", "Jack"], ["Clubs", "King"], ["Clubs", "Queen"],
    ["Spades", "King"], ["Spades", "Queen"], ["Hearts", "King"], ["Hearts", "Queen"],
    ["Diamonds", "King"], ["Diamonds", "Queen"]
]);
const nullHand = hand([
    ["Clubs", "Digit7"], ["Clubs", "Digit8"], ["Spades", "Digit7"], ["Spades", "Digit8"],
    ["Hearts", "Digit7"], ["Hearts", "Digit8"], ["Hearts", "Digit9"],
    ["Diamonds", "Digit7"], ["Diamonds", "Digit8"], ["Diamonds", "Digit9"]
]);

test("strong trump control and side aces support bidding, but not unannounced Schneider", () => {
    assert.equal(action(strong, 0), "Bid");
    assert.equal(action(strong, 72, true), "HoldBid");
    assert.equal(action(strong, 77, true), "PassHold");
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards: strong, currentBidValue: 72 } }), { type: "Grand", color: undefined });
});

test("accounts for a higher jack hidden in the skat when bidding without top jacks", () => {
    const withoutTopJacks = hand([
        ["Hearts", "Jack"], ["Diamonds", "Jack"], ["Hearts", "Ace"], ["Hearts", "Digit10"],
        ["Hearts", "King"], ["Hearts", "Queen"], ["Hearts", "Digit9"],
        ["Clubs", "Ace"], ["Spades", "Ace"], ["Diamonds", "Ace"]
    ]);
    assert.equal(action(withoutTopJacks, 20, true), "HoldBid");
    assert.equal(action(withoutTopJacks, 22, true), "PassHold");
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards: withoutTopJacks, currentBidValue: 20 } }), { type: "Color", color: "Hearts" });
});

test("passes a hand with a few jacks but no point-taking side suits", () => {
    assert.equal(action(weak, 0), "PassBid");
    assert.equal(action(weak, 18, true), "PassHold");
});

test("bids a low, gap-free Null hand only up to the Null value", () => {
    assert.equal(action(nullHand, 22), "Bid");
    assert.equal(action(nullHand, 23, true), "HoldBid");
    assert.equal(action(nullHand, 23), "PassBid");
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards: nullHand, currentBidValue: 23 } }), { type: "Null", color: undefined });
});

test("avoids a Null hand with many unprotected high cards", () => {
    assert.equal(action(weak, 23), "PassBid");
});

test("bids a five-trump suit with lower jacks and a side ace", () => {
    const cards = hand([
        ["Hearts", "Jack"], ["Diamonds", "Jack"], ["Hearts", "Ace"], ["Hearts", "Digit10"], ["Hearts", "Digit7"],
        ["Clubs", "Ace"], ["Clubs", "Digit8"], ["Spades", "King"], ["Spades", "Digit7"], ["Diamonds", "Digit9"]
    ]);
    assert.equal(action(cards, 0), "Bid");
    assert.equal(action(cards, 18, true), "HoldBid");
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 18 } }), { type: "Color", color: "Hearts" });
    assert.equal(action(cards, 20, true), "HoldBid");
    assert.equal(action(cards, 22, true), "PassHold");
});

test("bids with five suit trumps headed by ace and ten even without a jack", () => {
    const cards = hand([
        ["Hearts", "Ace"], ["Hearts", "Digit10"], ["Hearts", "King"], ["Hearts", "Queen"], ["Hearts", "Digit7"],
        ["Clubs", "Ace"], ["Clubs", "Digit7"], ["Spades", "Ace"], ["Spades", "Digit8"], ["Diamonds", "Digit9"]
    ]);
    assert.equal(action(cards, 0), "Bid");
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 18 } }), { type: "Color", color: "Hearts" });
});

test("bids a four-trump game with two strong jacks and supporting aces", () => {
    const cards = hand([
        ["Clubs", "Jack"], ["Hearts", "Jack"], ["Spades", "Ace"], ["Spades", "Digit10"],
        ["Clubs", "Ace"], ["Clubs", "Digit7"], ["Hearts", "King"], ["Hearts", "Digit8"], ["Diamonds", "King"], ["Diamonds", "Digit9"]
    ]);
    assert.equal(action(cards, 0), "Bid");
    const game = engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 18 } });
    assert.equal(game.type, "Color");
    assert.ok(["Hearts", "Spades"].includes(game.color));
});

test("bids a moderately risky Null hand without exceeding 23", () => {
    const cards = hand([
        ["Clubs", "Digit7"], ["Clubs", "Digit8"], ["Clubs", "Digit9"],
        ["Spades", "Digit8"], ["Spades", "Digit9"],
        ["Hearts", "Digit7"], ["Hearts", "Digit8"], ["Hearts", "Digit9"],
        ["Diamonds", "Digit9"], ["Diamonds", "Digit10"]
    ]);
    assert.equal(action(cards, 22), "Bid");
    assert.equal(action(cards, 23, true), "HoldBid");
    assert.equal(action(cards, 23), "PassBid");
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 23 } }), { type: "Null", color: undefined });
});

test("prefers the longer trump suit over a shorter suit with high cards", () => {
    const cards = hand([
        ["Clubs", "Jack"], ["Hearts", "Jack"], ["Clubs", "Digit7"], ["Clubs", "Digit8"], ["Clubs", "Digit9"], ["Clubs", "Digit10"],
        ["Hearts", "Ace"], ["Hearts", "King"], ["Spades", "Ace"], ["Diamonds", "Digit7"]
    ]);
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 18 } }), { type: "Color", color: "Clubs" });
});

test("considers a strong Grand at a low bid, but prefers a long suit if Grand would lose too many tricks", () => {
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards: strong, currentBidValue: 18 } }), { type: "Grand", color: undefined });
    const cards = hand([
        ["Clubs", "Jack"], ["Spades", "Jack"], ["Hearts", "Ace"], ["Hearts", "Digit10"],
        ["Hearts", "King"], ["Hearts", "Queen"], ["Hearts", "Digit9"],
        ["Clubs", "Digit7"], ["Spades", "Digit8"], ["Diamonds", "Digit7"]
    ]);
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 18 } }), { type: "Color", color: "Hearts" });
});

test("reassesses the suit after taking the skat", () => {
    const cards = hand([
        ["Clubs", "Jack"], ["Hearts", "Jack"], ["Clubs", "Digit7"], ["Clubs", "Digit8"], ["Clubs", "Digit9"],
        ["Hearts", "Digit7"], ["Hearts", "Digit8"], ["Hearts", "Digit9"], ["Spades", "Ace"], ["Diamonds", "Ace"]
    ]);
    const before = engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 18 } });
    const after = engine.chooseComputerGame({ skatTable: { cards: [...cards, ...hand([["Hearts", "Ace"], ["Hearts", "Digit10"]])], currentBidValue: 18 } });
    assert.deepEqual(before, { type: "Color", color: "Clubs" });
    assert.deepEqual(after, { type: "Color", color: "Hearts" });
});

test("evaluates Null after discarding two dangerous skat cards", () => {
    const cards = [...nullHand, ...hand([["Clubs", "Ace"], ["Spades", "Ace"]])];
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 23 } }), { type: "Null", color: undefined });
});

test("does not choose a long suit whose value is below the winning bid", () => {
    const cards = hand([
        ["Clubs", "Jack"], ["Hearts", "Jack"], ["Hearts", "Ace"], ["Hearts", "Digit10"], ["Hearts", "King"],
        ["Hearts", "Digit9"], ["Clubs", "Digit7"], ["Clubs", "Digit8"], ["Spades", "Digit7"], ["Diamonds", "Ace"]
    ]);
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 24 } }), { type: "Color", color: "Clubs" });
});

test("uses the known skat when determining the final contract value", () => {
    const cards = hand([
        ["Hearts", "Jack"], ["Diamonds", "Jack"], ["Hearts", "Ace"], ["Hearts", "Digit10"], ["Hearts", "King"],
        ["Hearts", "Digit9"], ["Clubs", "Ace"], ["Clubs", "Digit7"], ["Spades", "Digit7"], ["Diamonds", "Digit7"],
        ["Hearts", "Queen"], ["Clubs", "Digit8"]
    ]);
    assert.deepEqual(engine.chooseComputerGame({ skatTable: { cards, currentBidValue: 24 } }), { type: "Color", color: "Hearts" });
});

test("a seeded variety of ten-card hands produces a meaningful share of opening bids", t => {
    const deck = ["Clubs", "Spades", "Hearts", "Diamonds"].flatMap(color =>
        ["Digit7", "Digit8", "Digit9", "Digit10", "Jack", "Queen", "King", "Ace"].map(value => ({ color, value })));
    let seed = 1234567, bids = 0;
    for (let deal = 0; deal < 1000; deal++) {
        const shuffled = [...deck];
        for (let i = shuffled.length - 1; i > 0; i--) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            const j = Math.floor(seed / 4294967296 * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        if (action(shuffled.slice(0, 10), 0) == "Bid") bids++;
    }
    t.diagnostic(`opening bids: ${bids}/1000`);
    assert.ok(bids >= 250 && bids <= 700, `opening bids: ${bids}/1000`);
});
