import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeHistories, validateHistory } from "../tools/history-validator.mjs";

const colors = ["Diamonds", "Hearts", "Spades", "Clubs"];
const values = ["Digit7", "Digit8", "Digit9", "Digit10", "Jack", "Queen", "King", "Ace"];
const card = n => ({ orderNumber: n, color: colors[Math.floor(n / 8)], value: values[n % 8] });
const play = (player, n) => ({ player, card: card(n) });
const hand = (name, numbers) => ({ playerName: name, cards: numbers.map(card) });
function fixture(text = "Grand") {
    return {
        gameText: text, gameTextLabels: [], gamePlayerName: "p1", gamePlayerScore: 0, gameValue: 24,
        playerCards: [hand("p1", [0,1,2,3,4,5,6,7,8,9]), hand("p2", [10,11,12,13,14,15,16,17,18,19]), hand("p3", [20,21,22,23,24,25,26,27,28,29])],
        skat: [card(30), card(31)], back: [card(0), card(1)], played: []
    };
}
function completedGrand() {
    const h = fixture();
    const hands = [[2,3,4,5,6,7,8,9,30,31], [10,11,12,13,14,15,16,17,18,19], [20,21,22,23,24,25,26,27,28,29]];
    const players = ["p1", "p2", "p3"], points = [0,0,0,10,2,3,4,11];
    const category = n => n % 8 === 4 ? -1 : Math.floor(n / 8);
    const strength = n => category(n) === -1 ? 100 + Math.floor(n / 8) : [0,1,2,6,0,3,4,7][n % 8];
    let leader = 0, score = 0;
    for (let round = 0; round < 10; round++) {
        const trick = [];
        for (let offset = 0; offset < 3; offset++) {
            const player = (leader + offset) % 3, cards = hands[player];
            const follows = offset ? cards.filter(n => category(n) === category(trick[0].n)) : cards;
            const n = (follows.length ? follows : cards)[0];
            cards.splice(cards.indexOf(n), 1); trick.push({ player, n }); h.played.push(play(players[player], n));
        }
        const led = category(trick[0].n);
        const contenders = trick.filter(entry => category(entry.n) === -1 || category(entry.n) === led);
        const winners = contenders.filter(entry => category(entry.n) === -1);
        const winner = (winners.length ? winners : contenders).reduce((a, b) => strength(a.n) > strength(b.n) ? a : b);
        leader = winner.player;
        if (leader === 0) score += trick.reduce((sum, entry) => sum + points[entry.n % 8], 0);
    }
    h.gamePlayerScore = score;
    return h;
}

test("replays a complete game including discards, turn order and card score", () => {
    const h = completedGrand();
    assert.equal(h.played.length, 30);
    assert.deepEqual(validateHistory(h), { status: "complete" });
    h.gamePlayerScore++;
    assert.deepEqual(validateHistory(h), { status: "invalid", reason: "recorded card score mismatch" });
});

test("recognizes short games, passed-out games, modern labels and hand contracts", () => {
    const h = completedGrand(); h.played.length = 5;
    assert.equal(validateHistory(h).status, "incomplete");
    const passed = fixture(""); passed.back = []; passed.gamePlayerName = "";
    assert.deepEqual(validateHistory(passed), { status: "no-contract" });
    const modern = fixture(""); modern.gameTextLabels = ["TEXT_GRAND", "TEXT_HAND"]; modern.back = [];
    assert.equal(validateHistory(modern).status, "incomplete");
    const ouvert = fixture("Grand Ouvert"); ouvert.back = [];
    assert.equal(validateHistory(ouvert).status, "incomplete");
    const nullOuvert = fixture("Null Ouvert");
    assert.equal(validateHistory(nullOuvert).status, "incomplete");
});

test("rejects malformed or inconsistent input without exposing its contents", () => {
    const h = fixture(); h.playerCards[0].cards[0].color = "Clubs";
    assert.deepEqual(validateHistory(h), { status: "invalid", reason: "inconsistent card identity" });
    const duplicate = fixture(); duplicate.skat[0] = card(1);
    assert.equal(validateHistory(duplicate).reason, "duplicate dealt cards");
    const badDiscard = fixture(); badDiscard.back = [card(10), card(1)];
    assert.equal(validateHistory(badDiscard).reason, "discard not held by declarer");
    const unknown = fixture("unexpected contract");
    assert.equal(validateHistory(unknown).reason, "unknown contract");
    assert.throws(() => summarizeHistories({}), /JSON array/);
});

test("validates ownership, turn order, follow-suit and trump including jacks", () => {
    const badTurn = fixture(); badTurn.played = [play("p1", 2), play("p3", 20)];
    assert.equal(validateHistory(badTurn).reason, "incorrect player turn");
    const notHeld = fixture(); notHeld.played = [play("p1", 10)];
    assert.equal(validateHistory(notHeld).reason, "played card not held");
    const follow = fixture(); follow.played = [play("p1", 8), play("p2", 16)];
    assert.equal(validateHistory(follow).reason, "failed to follow suit");
    const trump = fixture(); trump.played = [play("p1", 4), play("p2", 10)];
    assert.equal(validateHistory(trump).reason, "failed to follow suit");
    const jackNotSuit = fixture("Herz"); jackNotSuit.played = [play("p1", 8), play("p2", 12)];
    assert.equal(validateHistory(jackNotSuit).status, "incomplete");
});

test("checks winner leads the next trick and Null uses its different rank order", () => {
    const wrongWinner = fixture(); wrongWinner.played = [play("p1", 2), play("p2", 10), play("p3", 20), play("p1", 3)];
    assert.equal(validateHistory(wrongWinner).reason, "incorrect player turn");
    const nullGame = fixture("Null");
    nullGame.played = [play("p1", 2), play("p2", 10), play("p3", 20), play("p1", 3)];
    assert.equal(validateHistory(nullGame).reason, "play continued after null loss");

    const ordering = fixture("Null");
    [ordering.playerCards[0].cards[4], ordering.playerCards[1].cards[0]] = [ordering.playerCards[1].cards[0], ordering.playerCards[0].cards[4]];
    [ordering.playerCards[0].cards[7], ordering.playerCards[2].cards[0]] = [ordering.playerCards[2].cards[0], ordering.playerCards[0].cards[7]];
    ordering.played = [play("p1", 3), play("p2", 4), play("p3", 7), play("p3", 21)];
    assert.equal(validateHistory(ordering).status, "incomplete");
    ordering.gameText = "Grand";
    ordering.played[3] = play("p2", 11);
    assert.equal(validateHistory(ordering).status, "incomplete");
});

test("summarizes each category and failure reason", () => {
    const complete = completedGrand(), incomplete = fixture(), passed = fixture("");
    passed.back = []; passed.gamePlayerName = "";
    const invalid = fixture(); invalid.back = [card(10), card(11)];
    assert.deepEqual(summarizeHistories([complete, incomplete, passed, invalid]), {
        total: 4, complete: 1, incomplete: 1, noContract: 1, invalid: 1, invalidReasons: { "discard not held by declarer": 1 }
    });
});
