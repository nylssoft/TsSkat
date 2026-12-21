import { createHash } from "node:crypto";
import { category, parseContract, validateHistory } from "./history-validator.mjs";

// A deal, rather than a history index, is the split unit: repeated or reordered exports stay together.
export function dealKey(history) {
    const hands = history.playerCards.map(hand => hand.cards.map(card => card.orderNumber).sort((a, b) => a - b).join(",")).sort();
    const skat = history.skat.map(card => card.orderNumber).sort((a, b) => a - b).join(",");
    return createHash("sha256").update(`skat-split-v1|${hands.join("|")}|${skat}`).digest("hex");
}

export const splitForDeal = key => parseInt(key.slice(0, 8), 16) % 10 < 8 ? "development" : "holdout";

function cardOrder(number, game) {
    const rank = number % 8;
    if (game.type === "Null") return number;
    let order = number;
    if (rank === 4) order += 64;
    else {
        if (game.type === "Color" && category(number, game) === -1) order += 32;
        if (rank === 3) order += 3;
        else if (rank === 5 || rank === 6) order--;
    }
    return order;
}
const copyCard = card => ({ orderNumber: card.orderNumber, color: card.color, value: card.value });

// Only the returned model and public play prefix are supplied to the engine.
export function* playerPositions(history) {
    if (validateHistory(history).status !== "complete") throw new Error("Only validated complete histories can be evaluated.");
    const game = parseContract(history);
    const players = history.playerCards.map(hand => ({ name: hand.playerName }));
    const declarer = players.find(player => player.name === history.gamePlayerName);
    declarer.game = { type: game.type, ...(game.color ? { color: game.color } : {}) };
    const hands = new Map(history.playerCards.map(hand => [hand.playerName, hand.cards.map(copyCard)]));
    if (!game.hand) {
        const hand = hands.get(declarer.name);
        hand.push(...history.skat.map(copyCard));
        for (const card of history.back) hand.splice(hand.findIndex(item => item.orderNumber === card.orderNumber), 1);
    }
    const prefix = [];
    for (const entry of history.played) {
        const hand = hands.get(entry.player);
        const cards = [...hand].sort((a, b) => cardOrder(b.orderNumber, game) - cardOrder(a.orderNumber, game)).map(copyCard);
        const trick = prefix.slice(prefix.length - prefix.length % 3).map(play => copyCard(play.card));
        const lead = trick.length ? category(trick[0].orderNumber, game) : null;
        const matching = lead === null ? cards : cards.filter(card => category(card.orderNumber, game) === lead);
        const playableCards = matching.length ? matching : cards;
        const player = players.find(item => item.name === entry.player);
        yield {
            model: { skatTable: { gamePlayer: declarer, currentPlayer: player, players, cards, playableCards, stitch: trick, gameStarted: true } },
            previousPlays: prefix.map(play => ({ player: play.player, card: copyCard(play.card) })),
            knownDiscards: player === declarer && !game.hand ? history.back.map(copyCard) : [],
            recorded: entry.card.orderNumber,
            role: player === declarer ? "declarer" : "defender",
            contract: game.type,
            position: trick.length
        };
        prefix.push({ player: entry.player, card: copyCard(entry.card) });
        hand.splice(hand.findIndex(card => card.orderNumber === entry.card.orderNumber), 1);
    }
}

export function seedForPosition(position) {
    const table = position.model.skatTable;
    const visible = {
        game: table.gamePlayer.game,
        declarer: table.gamePlayer.name,
        current: table.currentPlayer.name,
        players: table.players.map(player => player.name),
        hand: table.cards.map(card => card.orderNumber),
        discards: position.knownDiscards.map(card => card.orderNumber),
        played: position.previousPlays.map(play => [play.player, play.card.orderNumber])
    };
    return parseInt(createHash("sha256").update(`skat-visible-v1|${JSON.stringify(visible)}`).digest("hex").slice(0, 8), 16);
}

function seededRandom(seed) {
    let state = seed >>> 0;
    return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
const bucket = () => ({ decisions: 0, forced: 0, matches: 0, unforcedMatches: 0 });
function add(stats, forced, match) {
    stats.decisions++;
    if (forced) stats.forced++;
    if (match) { stats.matches++; if (!forced) stats.unforcedMatches++; }
}

export function evaluateDevelopment(histories, engine) {
    if (!Array.isArray(histories)) throw new Error("Expected a JSON array of histories.");
    const report = { split: "deal-hash-v1-80-20", seed: "visible-position-v1", complete: 0, development: 0, holdout: 0, excluded: { incomplete: 0, noContract: 0, invalid: 0 }, overall: bucket(), byRole: {}, byContract: {}, byPosition: {} };
    for (const history of histories) {
        const validation = validateHistory(history);
        if (validation.status !== "complete") {
            const status = validation.status === "no-contract" ? "noContract" : validation.status;
            report.excluded[status]++;
            continue;
        }
        report.complete++;
        const key = dealKey(history), split = splitForDeal(key);
        report[split]++;
        if (split === "holdout") continue;
        for (const position of playerPositions(history)) {
            engine.initComputerPlayModel("evaluation");
            for (const card of position.knownDiscards) engine.storeComputerDiscard(position.model.skatTable.currentPlayer.name, card);
            for (const play of position.previousPlays) engine.storeComputerPlayCard({ skatTable: { gameStarted: true, stitch: [] } }, play.player, play.card);
            const seed = seedForPosition(position);
            const originalRandom = Math.random;
            let chosen;
            try {
                Math.random = seededRandom(seed);
                chosen = engine.chooseComputerPlayCard(position.model);
            } finally {
                Math.random = originalRandom;
            }
            const legal = position.model.skatTable.playableCards;
            if (!chosen || !legal.some(card => card.orderNumber === chosen.orderNumber)) throw new Error("Engine chose a missing or illegal card.");
            const forced = legal.length === 1, match = chosen.orderNumber === position.recorded;
            add(report.overall, forced, match);
            for (const [group, key] of [[report.byRole, position.role], [report.byContract, position.contract], [report.byPosition, String(position.position + 1)]]) {
                group[key] ??= bucket();
                add(group[key], forced, match);
            }
        }
    }
    return report;
}
