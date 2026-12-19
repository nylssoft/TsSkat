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
const model = (game, cards, stitch = []) => {
    const declarer = { name: "Declarer", game };
    return { skatTable: {
        gamePlayer: declarer, currentPlayer: declarer,
        players: [declarer, { name: "Opponent1" }, { name: "Opponent2" }],
        cards, playableCards: cards, stitch, gameStarted: true
    } };
};

test("estimates risk with an unknown skat rather than treating it as opponents' cards", () => {
    const ace = card("Hearts", "Ace"), clubs = card("Clubs", "Jack");
    const cards = [ace, clubs, card("Spades", "Jack"), card("Hearts", "Jack"),
        card("Hearts", "Digit10"), card("Hearts", "King"), card("Hearts", "Queen"),
        card("Clubs", "Ace"), card("Spades", "Ace"), card("Diamonds", "Ace")];
    const m = model({ type: "Color", color: "Hearts" }, cards);
    engine.initComputerPlayModel("Human");
    const risks = engine.estimateComputerPlayRisks(m);
    assert.equal(risks.get(clubs), 0);
    assert.ok(risks.get(ace) > 0.8 && risks.get(ace) < 1, `risk was ${risks.get(ace)}`);
    const inactive = { name: "Inactive" };
    m.skatTable.players.splice(1, 0, inactive);
    m.skatTable.inactivePlayer = inactive;
    assert.equal(engine.estimateComputerPlayRisks(m).get(ace), risks.get(ace));
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Jack"));
    engine.storeComputerDiscard("Declarer", card("Clubs", "Digit7"));
    assert.equal(engine.estimateComputerPlayRisks(m).get(ace), 0);
});

test("a declarer with five low trumps draws when each opponent is likely shorter", () => {
    const trumps = ["King", "Queen", "Digit9", "Digit8", "Digit7"].map(value => card("Hearts", value));
    const sideAce = card("Clubs", "Ace");
    const cards = [...trumps, sideAce, card("Clubs", "King"), card("Spades", "Ace"),
        card("Spades", "King"), card("Diamonds", "Ace")];
    const m = model({ type: "Color", color: "Hearts" }, cards);
    engine.initComputerPlayModel("Human");
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Digit7"));
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Digit8"));
    const chosen = engine.chooseComputerPlayCard(m);
    assert.equal(chosen, trumps[4]);
    assert.ok(m.skatTable.playableCards.includes(chosen));
});

test("declarer stops drawing trumps when both opponents are known to have none", () => {
    const trumps = ["Clubs", "Spades", "Hearts", "Diamonds"].map(color => card(color, "Jack"));
    trumps.push(...["Ace", "Digit10", "King", "Queen", "Digit9"].map(value => card("Hearts", value)));
    const sideAce = card("Clubs", "Ace");
    const m = model({ type: "Color", color: "Hearts" }, [...trumps, sideAce]);
    engine.initComputerPlayModel("Human");
    engine.storeComputerDiscard("Declarer", card("Hearts", "Digit7"));
    engine.storeComputerDiscard("Declarer", card("Hearts", "Digit8"));
    assert.equal(engine.chooseComputerPlayCard(m), sideAce);
});

test("remembers which opponent is void in a side suit and in trump", () => {
    const ace = card("Hearts", "Ace");
    const cards = [ace, card("Hearts", "Digit10"), card("Spades", "Ace"), card("Spades", "King"),
        card("Diamonds", "Ace"), card("Diamonds", "King"), card("Clubs", "Digit10")];
    const m = model({ type: "Grand" }, cards);
    engine.initComputerPlayModel("Human");
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Digit7"));
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Digit8"));
    const plays = [
        ["Opponent1", card("Hearts", "Digit7")], ["Opponent2", card("Clubs", "Digit7")], ["Declarer", card("Hearts", "Digit8")],
        ["Declarer", card("Clubs", "Jack")], ["Opponent1", card("Spades", "Jack")], ["Opponent2", card("Clubs", "Digit8")],
        ["Declarer", card("Clubs", "Digit9")], ["Opponent1", card("Clubs", "Ace")], ["Opponent2", card("Clubs", "King")],
        ["Opponent1", card("Hearts", "King")]
    ];
    for (const [player, played] of plays) engine.storeComputerPlayCard(m, player, played);
    m.skatTable.stitch = [plays[9][1]];
    assert.equal(engine.estimateComputerPlayRisks(m).get(ace), 0);
    assert.equal(engine.chooseComputerPlayCard(m), ace);
});

test("the declarer's card choice reflects whether a higher trump could be held by the last opponent", () => {
    const ace = card("Hearts", "Ace"), seven = card("Hearts", "Digit8");
    const cards = [ace, seven, card("Clubs", "Jack"), card("Spades", "Jack"), card("Hearts", "Jack"),
        card("Hearts", "Digit10"), card("Hearts", "King"), card("Hearts", "Queen"), card("Hearts", "Digit9"), card("Clubs", "Ace")];
    const lead = card("Hearts", "Digit7");
    const m = model({ type: "Color", color: "Hearts" }, cards, [lead]);
    m.skatTable.playableCards = [ace, seven];
    engine.initComputerPlayModel("Human");
    engine.storeComputerPlayCard(m, "Opponent2", lead);
    assert.equal(engine.chooseComputerPlayCard(m), seven);
    engine.storeComputerDiscard("Declarer", card("Diamonds", "Jack"));
    engine.storeComputerDiscard("Declarer", card("Spades", "Digit7"));
    assert.equal(engine.chooseComputerPlayCard(m), ace);
});

test("a defender distinguishes a declarer-winning trick from a secured team trick", () => {
    const ace = card("Spades", "Ace"), seven = card("Spades", "Digit7");
    const cards = [ace, seven, card("Spades", "Digit8"), card("Hearts", "Ace"), card("Hearts", "King"),
        card("Diamonds", "Ace"), card("Diamonds", "King"), card("Clubs", "Ace"), card("Clubs", "King"), card("Clubs", "Queen")];
    const lead = card("Spades", "King");
    const m = model({ type: "Grand" }, cards, [lead]);
    m.skatTable.currentPlayer = m.skatTable.players[1];
    m.skatTable.playableCards = [ace, seven];
    engine.initComputerPlayModel("Human");
    engine.storeComputerPlayCard(m, "Declarer", lead);
    const risks = engine.estimateComputerPlayRisks(m);
    assert.equal(risks.get(ace), 0);
    assert.equal(risks.get(seven), 1);
    assert.equal(engine.chooseComputerPlayCard(m), ace);
});

test("reports an incomplete play history instead of manufacturing probabilities", () => {
    const m = model({ type: "Grand" }, [card("Clubs", "Jack")]);
    engine.initComputerPlayModel("Human");
    const originalWarn = console.warn;
    const warnings = [];
    console.warn = message => warnings.push(message);
    try {
        assert.equal(engine.estimateComputerPlayRisks(m), undefined);
        assert.equal(engine.estimateComputerPlayRisks(m), undefined);
        assert.equal(warnings.length, 1);
        assert.match(warnings[0], /history is incomplete or inconsistent/);
    } finally {
        console.warn = originalWarn;
    }
});
