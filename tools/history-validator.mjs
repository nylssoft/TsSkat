const colors = ["Diamonds", "Hearts", "Spades", "Clubs"];
const values = ["Digit7", "Digit8", "Digit9", "Digit10", "Jack", "Queen", "King", "Ace"];
const points = [0, 0, 0, 10, 2, 3, 4, 11];
const legacyTypes = { Karo: "Diamonds", Herz: "Hearts", Pik: "Spades", Kreuz: "Clubs" };
const labelTypes = { TEXT_DIAMONDS: "Diamonds", TEXT_HEARTS: "Hearts", TEXT_SPADES: "Spades", TEXT_CLUBS: "Clubs" };

class InvalidHistory extends Error {}
const requireHistory = (condition, message) => { if (!condition) throw new InvalidHistory(message); };

export function parseContract(history) {
    const labels = history.gameTextLabels;
    requireHistory(Array.isArray(labels) && typeof history.gameText === "string", "invalid contract format");
    const text = history.gameText;
    if (!text && labels.length === 0) return null;
    const types = { Grand: { type: "Grand" }, Null: { type: "Null" }, ...Object.fromEntries(Object.entries(legacyTypes).map(([key, color]) => [key, { type: "Color", color }])) };
    let game, options;
    if (labels.length) {
        requireHistory(labels.every(label => typeof label === "string"), "invalid contract labels");
        const type = labels[0];
        game = type === "TEXT_GRAND" ? { type: "Grand" } : type === "TEXT_NULL" ? { type: "Null" } : labelTypes[type] ? { type: "Color", color: labelTypes[type] } : null;
        options = labels.slice(1);
        requireHistory(options.every(option => ["TEXT_HAND", "TEXT_OUVERT", "TEXT_SCHNEIDER_SAID", "TEXT_SCHWARZ_SAID"].includes(option)) && new Set(options).size === options.length, "unknown contract option");
        requireHistory(!text, "ambiguous contract representation");
        requireHistory(game, "unknown contract");
        requireHistory(game.type !== "Null" || !options.some(option => option === "TEXT_SCHNEIDER_SAID" || option === "TEXT_SCHWARZ_SAID"), "invalid null option");
        return { ...game, hand: options.includes("TEXT_HAND") || game.type !== "Null" && options.includes("TEXT_OUVERT") };
    }
    const match = /^(Grand|Null|Kreuz|Pik|Herz|Karo)((?: Hand| Ouvert| Schneider Angesagt| Schwarz Angesagt)*)$/.exec(text);
    requireHistory(match, "unknown contract");
    game = types[match[1]];
    options = match[2];
    requireHistory(game.type !== "Null" || !/Schneider|Schwarz/.test(options), "invalid null option");
    return { ...game, hand: options.includes(" Hand") || game.type !== "Null" && options.includes(" Ouvert") };
}

function cardNumber(card) {
    requireHistory(card && typeof card === "object" && Number.isInteger(card.orderNumber) && card.orderNumber >= 0 && card.orderNumber < 32, "invalid card");
    const number = card.orderNumber;
    requireHistory(card.color === colors[Math.floor(number / 8)] && card.value === values[number % 8], "inconsistent card identity");
    return number;
}
const suit = card => Math.floor(card / 8);
const rank = card => card % 8;
const trump = (card, game) => game.type !== "Null" && (rank(card) === 4 || game.type === "Color" && colors[suit(card)] === game.color);
export const category = (card, game) => trump(card, game) ? -1 : suit(card);
function strength(card, game) {
    if (trump(card, game)) return rank(card) === 4 ? 100 + suit(card) : 32 + [0, 1, 2, 6, 0, 3, 4, 7][rank(card)];
    return game.type === "Null" ? rank(card) : [0, 1, 2, 6, 0, 3, 4, 7][rank(card)];
}
function trickWinner(trick, game) {
    const led = category(trick[0].card, game);
    let best = trick[0];
    for (const play of trick.slice(1)) {
        const current = category(play.card, game), previous = category(best.card, game);
        if (current === -1 && previous !== -1 || current === previous && (current === led || current === -1) && strength(play.card, game) > strength(best.card, game)) best = play;
    }
    return best.player;
}

export function validateHistory(history) {
    try {
        requireHistory(history && typeof history === "object" && !Array.isArray(history), "invalid history");
        const game = parseContract(history);
        requireHistory(Array.isArray(history.playerCards) && history.playerCards.length === 3 && Array.isArray(history.skat) && history.skat.length === 2 && Array.isArray(history.back) && Array.isArray(history.played), "invalid history shape");
        const hands = new Map();
        for (const hand of history.playerCards) {
            requireHistory(hand && typeof hand.playerName === "string" && hand.playerName.length > 0 && !hands.has(hand.playerName) && Array.isArray(hand.cards) && hand.cards.length === 10, "invalid initial hands");
            hands.set(hand.playerName, hand.cards.map(cardNumber));
        }
        const skat = history.skat.map(cardNumber), back = history.back.map(cardNumber);
        const deal = [...hands.values()].flat().concat(skat);
        requireHistory(new Set(deal).size === 32, "duplicate dealt cards");
        requireHistory(history.played.length <= 30, "too many plays");
        requireHistory(Number.isInteger(history.gamePlayerScore) && Number.isInteger(history.gameValue), "invalid recorded score");
        if (!game) {
            requireHistory(history.played.length === 0 && back.length === 0 && !history.gamePlayerName, "plays without a contract");
            return { status: "no-contract" };
        }
        requireHistory(hands.has(history.gamePlayerName), "unknown declarer");
        requireHistory(back.length === (game.hand ? 0 : 2), "invalid discard count");
        const finalSkat = game.hand ? skat : back;
        if (!game.hand) {
            const declarer = hands.get(history.gamePlayerName);
            declarer.push(...skat);
            for (const card of back) {
                const index = declarer.indexOf(card);
                requireHistory(index >= 0, "discard not held by declarer");
                declarer.splice(index, 1);
            }
        }
        const order = [...hands.keys()];
        let expected = null, trick = [], declarerPoints = 0, declarerTricks = 0;
        for (const entry of history.played) {
            requireHistory(game.type !== "Null" || declarerTricks === 0, "play continued after null loss");
            requireHistory(entry && hands.has(entry.player), "unknown player in play");
            const card = cardNumber(entry.card), hand = hands.get(entry.player);
            requireHistory(expected === null || expected === entry.player, "incorrect player turn");
            const index = hand.indexOf(card);
            requireHistory(index >= 0, "played card not held");
            if (trick.length) {
                const led = category(trick[0].card, game);
                requireHistory(category(card, game) === led || !hand.some(held => category(held, game) === led), "failed to follow suit");
            }
            hand.splice(index, 1);
            trick.push({ player: entry.player, card });
            expected = order[(order.indexOf(entry.player) + 1) % 3];
            if (trick.length === 3) {
                expected = trickWinner(trick, game);
                if (expected === history.gamePlayerName) {
                    declarerTricks++;
                    declarerPoints += trick.reduce((total, play) => total + points[rank(play.card)], 0);
                }
                trick = [];
            }
        }
        if (history.played.length !== 30) return { status: "incomplete" };
        const score = declarerPoints + (game.type === "Null" ? 0 : finalSkat.reduce((total, card) => total + points[rank(card)], 0));
        requireHistory(score === history.gamePlayerScore, "recorded card score mismatch");
        if (game.type === "Null" && declarerTricks > 0) requireHistory(declarerTricks === 1 && expected === history.gamePlayerName, "play continued after null loss");
        return { status: "complete" };
    } catch (error) {
        if (error instanceof InvalidHistory) return { status: "invalid", reason: error.message };
        throw error;
    }
}

export function summarizeHistories(histories) {
    if (!Array.isArray(histories)) throw new Error("Expected a JSON array of histories.");
    const summary = { total: histories.length, complete: 0, incomplete: 0, noContract: 0, invalid: 0, invalidReasons: {} };
    for (const history of histories) {
        const result = validateHistory(history);
        if (result.status === "no-contract") summary.noContract++;
        else summary[result.status]++;
        if (result.status === "invalid") summary.invalidReasons[result.reason] = (summary.invalidReasons[result.reason] ?? 0) + 1;
    }
    return summary;
}
