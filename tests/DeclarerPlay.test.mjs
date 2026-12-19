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
const model = (game, cards, stitch, playableCards = cards) => {
    const declarer = { name: "Declarer", game };
    return { skatTable: {
        gamePlayer: declarer, currentPlayer: declarer,
        players: [declarer, { name: "Opponent1" }, { name: "Opponent2" }],
        cards, playableCards, stitch, gameStarted: true
    } };
};
const choose = (game, cards, stitch, playableCards) => {
    engine.initComputerPlayModel("Human");
    return engine.chooseComputerPlayCard(model(game, cards, stitch, playableCards));
};

test("declarer leads the highest trump to draw remaining trumps", () => {
    const jack = card("Clubs", "Jack"), trump = card("Hearts", "Ace"), low = card("Spades", "Digit7");
    assert.equal(choose({ type: "Color", color: "Hearts" }, [jack, trump, low], []), jack);
});

test("declarer cashes the trump ace when all higher trumps are known", () => {
    const ace = card("Hearts", "Ace"), jack = card("Clubs", "Jack"), otherJack = card("Spades", "Jack");
    const m = model({ type: "Color", color: "Hearts" }, [jack, otherJack, ace], []);
    engine.initComputerPlayModel("Human");
    engine.storeComputerDiscard("Declarer", card("Hearts", "Jack"));
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Jack"));
    assert.equal(engine.chooseComputerPlayCard(m), ace);
});

test("another player's discarded cards are not treated as the declarer's knowledge", () => {
    const ace = card("Hearts", "Ace"), jack = card("Clubs", "Jack"), otherJack = card("Spades", "Jack");
    const m = model({ type: "Color", color: "Hearts" }, [jack, otherJack, ace], []);
    engine.initComputerPlayModel("Human");
    engine.storeComputerDiscard("Opponent1", card("Hearts", "Jack"));
    engine.storeComputerDiscard("Opponent1", card("Diamonds", "Jack"));
    assert.equal(engine.chooseComputerPlayCard(m), jack);
});

test("a new round clears knowledge of discarded cards", () => {
    const ace = card("Hearts", "Ace"), jack = card("Clubs", "Jack"), otherJack = card("Spades", "Jack");
    const m = model({ type: "Color", color: "Hearts" }, [jack, otherJack, ace], []);
    engine.initComputerPlayModel("Human");
    engine.storeComputerDiscard("Declarer", card("Hearts", "Jack"));
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Jack"));
    assert.equal(engine.chooseComputerPlayCard(m), ace);
    engine.initComputerPlayModel("Human");
    assert.equal(engine.chooseComputerPlayCard(m), jack);
});

test("with a long trump suit, declarer draws using a low trump and protects the ace", () => {
    const trumps = ["Ace", "Digit10", "King", "Queen", "Digit9", "Digit8", "Digit7"].map(value => card("Hearts", value));
    const sideAce = card("Clubs", "Ace");
    assert.equal(choose({ type: "Color", color: "Hearts" }, [...trumps, sideAce], []), trumps[6]);
});

test("declarer secures the trump ace when last to play and it wins the trick", () => {
    const ace = card("Hearts", "Ace"), seven = card("Hearts", "Digit7");
    const stitch = [card("Spades", "Ace"), card("Spades", "Digit10")];
    assert.equal(choose({ type: "Color", color: "Hearts" }, [ace, seven], stitch), ace);
});

test("declarer protects a trump ace from a higher trump in the current trick", () => {
    const ace = card("Hearts", "Ace"), seven = card("Hearts", "Digit7");
    const stitch = [card("Spades", "Ace"), card("Diamonds", "Jack")];
    assert.equal(choose({ type: "Color", color: "Hearts" }, [ace, seven], stitch), seven);
});

test("declarer protects trump points when the last opponent could overtrump", () => {
    const ace = card("Hearts", "Ace"), seven = card("Hearts", "Digit7");
    assert.equal(choose({ type: "Color", color: "Hearts" }, [ace, seven], [card("Spades", "Ace")]), seven);
});

test("declarer wins a valuable trick with the lowest sufficient trump", () => {
    const heartJack = card("Hearts", "Jack"), clubsJack = card("Clubs", "Jack"), low = card("Hearts", "Digit7");
    const stitch = [card("Spades", "Ace"), card("Spades", "Digit10")];
    assert.equal(choose({ type: "Grand" }, [clubsJack, heartJack, low], stitch), heartJack);
});

test("declarer does not overtake an opponent's trump with a side-suit ace", () => {
    const ace = card("Spades", "Ace"), jack = card("Hearts", "Jack");
    const stitch = [card("Spades", "Digit10"), card("Diamonds", "Jack")];
    assert.equal(choose({ type: "Grand" }, [ace, jack], stitch), jack);
});

test("declarer selects only playable cards and conserves points when unable to win", () => {
    const ace = card("Clubs", "Ace"), seven = card("Clubs", "Digit7"), trump = card("Hearts", "Jack");
    const stitch = [card("Clubs", "Digit10"), card("Spades", "Jack")];
    assert.equal(choose({ type: "Grand" }, [ace, seven, trump], stitch, [ace, seven]), seven);
});

test("Null declarer plays highest card below the current winning card", () => {
    const seven = card("Clubs", "Digit7"), nine = card("Clubs", "Digit9"), king = card("Clubs", "King");
    const stitch = [card("Clubs", "Queen"), card("Clubs", "Digit10")];
    assert.equal(choose({ type: "Null" }, [seven, nine, king], stitch), nine);
});

test("Null declarer throws a high card when unable to follow suit", () => {
    const ace = card("Hearts", "Ace"), seven = card("Diamonds", "Digit7");
    assert.equal(choose({ type: "Null" }, [ace, seven], [card("Clubs", "Digit7")]), ace);
});

test("Null declarer leads a low card rather than an uncovered ace", () => {
    const ace = card("Hearts", "Ace"), seven = card("Diamonds", "Digit7");
    assert.equal(choose({ type: "Null" }, [ace, seven], []), seven);
});

test("a complete visible trick is treated as cleared before the next lead", () => {
    const jack = card("Clubs", "Jack"), seven = card("Diamonds", "Digit7");
    const previousTrick = [card("Spades", "Ace"), card("Spades", "Digit10"), card("Spades", "King")];
    assert.equal(choose({ type: "Grand" }, [jack, seven], previousTrick), jack);
});

test("declarer uses previously played cards to identify a winning side card", () => {
    const king = card("Clubs", "King"), seven = card("Diamonds", "Digit7");
    const game = { type: "Grand" };
    const m = model(game, [king, seven], []);
    engine.initComputerPlayModel("Human");
    engine.storeComputerPlayCard(m, "Opponent1", card("Clubs", "Ace"));
    engine.storeComputerPlayCard(m, "Opponent2", card("Clubs", "Digit10"));
    assert.equal(engine.chooseComputerPlayCard(m), king);
});
