import { _T } from './Platform';

export const skatengine = (() => {

    "use strict";

    let computerPlayedCards;
    let computerStitches;
    let computerDiscardedCards;
    let computerMemoryWarningShown;

    const getRandom = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

    const isTrump = (game, card) => {
        return game.type != "Null" &&
            (card.value == "Jack" ||
                (game.type != "Grand" && card.color == game.color));
    };

    const getJackSequence = (cards) => {
        const withJacks = cards.some(c => c.color == "Clubs" && c.value == "Jack");
        let count = 1;
        for (const color of ["Spades", "Hearts", "Diamonds"]) {
            const hasJack = cards.some(c => c.color == color && c.value == "Jack");
            if (withJacks && !hasJack || !withJacks && hasJack) {
                break;
            }
            count++;
        }
        return count;
    };

    const getMinimumJackSequence = (cards) => {
        const missingJacks = ["Clubs", "Spades", "Hearts", "Diamonds"]
            .filter(color => !cards.some(card => card.color == color && card.value == "Jack"))
            .map(color => ({ color, value: "Jack" }));
        let minimum = getJackSequence(cards);
        for (let first = 0; first < missingJacks.length; first++) {
            minimum = Math.min(minimum, getJackSequence([...cards, missingJacks[first]]));
            for (let second = first + 1; second < missingJacks.length; second++) {
                minimum = Math.min(minimum, getJackSequence([...cards, missingJacks[first], missingJacks[second]]));
            }
        }
        return minimum;
    };

    const getContractAssessment = (cards, type, color) => {
        if (type == "Null") {
            let risk = 0;
            for (const suit of getAllColors()) {
                const suitCards = cards.filter(card => card.color == suit)
                    .sort((a, b) => getCardOrderNull(a) - getCardOrderNull(b));
                suitCards.forEach((card, index) => {
                    const gaps = getCardOrderNull(card) - index;
                    risk += gaps * (suitCards.length == 1 ? 1.5 : 1);
                });
            }
            return { type, color: undefined, maxBid: risk <= 6 ? 23 : 0, score: 70 - risk * 5 };
        }
        const game = { type, color };
        const trumps = cards.filter(card => isTrump(game, card));
        const jacks = trumps.filter(card => card.value == "Jack");
        const hasTopJack = jacks.some(card => card.color == "Clubs" || card.color == "Spades");
        const jackPoints = { "Clubs": 11, "Spades": 9, "Hearts": 6, "Diamonds": 4 };
        const trumpPoints = { "Ace": 8, "Digit10": 6, "King": 3, "Queen": 2, "Digit9": 1, "Digit8": 1, "Digit7": 1 };
        // Heuristic point potential, not a prediction of the final score.
        let estimatedPoints = 10;
        for (const trump of trumps) {
            estimatedPoints += trump.value == "Jack" ? jackPoints[trump.color] : trumpPoints[trump.value];
        }
        for (const suit of getAllColors()) {
            const sideCards = cards.filter(card => card.color == suit && !isTrump(game, card));
            if (sideCards.some(card => card.value == "Ace")) {
                estimatedPoints += 18;
                if (sideCards.some(card => card.value == "Digit10")) estimatedPoints += 4;
            }
            else if (sideCards.length == 0 && type == "Color" && suit != color && trumps.length >= 5) {
                estimatedPoints += 3;
            }
        }
        const hasTrumpAce = trumps.some(card => card.value == "Ace");
        const enoughControl = type == "Grand" ? jacks.length >= 2 && hasTopJack :
            trumps.length >= 5 && (jacks.length > 0 || hasTrumpAce || trumps.length >= 6) ||
            trumps.length >= 4 && jacks.length >= 2 && hasTopJack;
        const baseValue = type == "Grand" ? 24 : ({ "Clubs": 12, "Spades": 11, "Hearts": 10, "Diamonds": 9 }[color]);
        const minPotential = type == "Grand" ? 65 : 50;
        const maxBid = enoughControl && estimatedPoints >= minPotential ? (getMinimumJackSequence(cards) + 1) * baseValue : 0;
        return { type, color, maxBid, score: estimatedPoints - (enoughControl ? 0 : 20) };
    };

    const getComputerBidValues = () => {
        const values = new Set([23, 35, 46, 59]);
        for (let multiplier = 2; multiplier <= 17; multiplier++) {
            for (const baseValue of [12, 11, 10, 9]) {
                values.add(multiplier * baseValue);
            }
        }
        for (let multiplier = 2; multiplier <= 11; multiplier++) {
            values.add(multiplier * 24);
        }
        return [...values].sort((a, b) => a - b);
    };

    const chooseComputerBidAction = (m) => {
        const table = m?.skatTable;
        if (!table || !Array.isArray(table.cards) || !Array.isArray(table.actions)) return undefined;
        const maxBid = [
            getContractAssessment(table.cards, "Grand"),
            ...["Clubs", "Spades", "Hearts", "Diamonds"].map(color => getContractAssessment(table.cards, "Color", color)),
            getContractAssessment(table.cards, "Null")
        ].reduce((max, contract) => Math.max(max, contract.maxBid), 0);
        const currentBid = table.currentBidValue || 0;
        const nextBid = getComputerBidValues().find(value => value > currentBid) || 0;
        const actionNames = table.actions.map(action => action.name);
        if (actionNames.includes("Bid")) {
            return nextBid > 0 && nextBid <= maxBid ? "Bid" : "PassBid";
        }
        if (actionNames.includes("HoldBid")) {
            return currentBid <= maxBid ? "HoldBid" : "PassHold";
        }
        return undefined;
    };

    const estimateGrandDefense = (cards) => {
        const jacks = cards.filter(card => card.value == "Jack");
        const jackColors = ["Clubs", "Spades", "Hearts", "Diamonds"];
        let winningJacks = 0;
        for (const jack of jacks) {
            const missingHigher = jackColors.slice(0, jackColors.indexOf(jack.color))
                .filter(color => !jacks.some(other => other.color == color)).length;
            winningJacks += 1 / (missingHigher + 1);
        }
        let expectedWinners = winningJacks;
        let exposedPoints = 0;
        for (const suit of getAllColors()) {
            const side = cards.filter(card => card.color == suit && card.value != "Jack");
            const hasAce = side.some(card => card.value == "Ace");
            const hasTen = side.some(card => card.value == "Digit10");
            for (const card of side) {
                const chance = card.value == "Ace" ? 0.9 : card.value == "Digit10" ? (hasAce ? 0.7 : 0.2) :
                    card.value == "King" ? (hasAce && hasTen ? 0.4 : 0.1) : 0;
                expectedWinners += chance;
                exposedPoints += getCardScore(card) * (1 - chance);
            }
        }
        const tricks = Math.max(0, cards.length - expectedWinners - winningJacks * 0.4);
        return { tricks, points: Math.min(120, tricks * 10 + exposedPoints * 0.5) };
    };

    const chooseComputerGame = (m) => {
        const cards = m?.skatTable?.cards;
        if (!Array.isArray(cards) || cards.length == 0) return { type: "Grand" };
        const games = [{ type: "Grand" },
            ...["Clubs", "Spades", "Hearts", "Diamonds"].map(color => ({ type: "Color", color })),
            { type: "Null" }];
        const contracts = games.map(game => {
            const hand = [...cards];
            while (hand.length > 10) {
                const discard = getPreferredDiscard(game, hand, hand);
                hand.splice(hand.indexOf(discard), 1);
            }
            const assessment = getContractAssessment(hand, game.type, game.color);
            const baseValue = game.type == "Grand" ? 24 : ({ "Clubs": 12, "Spades": 11, "Hearts": 10, "Diamonds": 9 }[game.color]);
            const safeValue = game.type == "Null" ? 23 :
                ((cards.length > 10 ? getJackSequence(cards) : getMinimumJackSequence(cards)) + 1) * baseValue;
            let score = assessment.score;
            if (game.type == "Color") score += hand.filter(card => isTrump(game, card)).length * 7;
            if (game.type == "Grand") {
                const defense = estimateGrandDefense(hand);
                score += (59 - defense.points) * 2 - (defense.points >= 60 ? 40 : 0);
            }
            return { ...game, score, safeValue, playable: assessment.maxBid > 0 };
        });
        const currentBid = m.skatTable.currentBidValue || 0;
        const withinBid = contracts.filter(contract => contract.safeValue >= currentBid);
        const eligible = withinBid.filter(contract => contract.playable);
        const choices = eligible.length > 0 ? eligible : withinBid.length > 0 ? withinBid : contracts;
        const best = choices.reduce((first, contract) => contract.score > first.score ? contract : first);
        return { type: best.type, color: best.color };
    };

    const chooseComputerPickupCard = (m) => m?.skatTable?.skat?.[0];

    const getDiscardValue = (game, card, cards) => {
        if (game.type == "Null") {
            return (7 - getCardOrderNull(card)) * 10;
        }
        if (card.value == "Jack") {
            return 100 + ({ "Diamonds": 7, "Hearts": 8, "Spades": 9, "Clubs": 10 }[card.color]);
        }
        if (isTrump(game, card)) {
            return 70 + getCardOrder(card);
        }
        if (card.value == "Ace") return 30;
        const suitCards = cards.filter(other => other.color == card.color && !isTrump(game, other));
        const hasAce = suitCards.some(other => other.value == "Ace");
        if (card.value == "Digit10") {
            return hasAce ? 25 : suitCards.length == 1 ? -10 : -8;
        }
        if (card.value == "King") return hasAce ? 6 : -2;
        if (card.value == "Queen") return hasAce ? 4 : -1;
        return getCardOrder(card);
    };

    const getPreferredDiscard = (game, cards, playableCards) => playableCards.reduce((best, card) =>
        getDiscardValue(game, card, cards) < getDiscardValue(game, best, cards) ? card : best);

    const chooseComputerDiscardCard = (m) => {
        const table = m?.skatTable;
        if (!table || !Array.isArray(table.playableCards) || table.playableCards.length == 0) return undefined;
        const game = table.gamePlayer?.game || { type: "Grand" };
        return getPreferredDiscard(game, table.cards, table.playableCards);
    };

    const getNextPlayer = (m, player) => {
        if (player) {
            for (let idx = 0; idx < m.skatTable.players.length; idx++) {
                if (player.name == m.skatTable.players[idx].name) {
                    player = m.skatTable.players[(idx + 1) % m.skatTable.players.length];
                    if (m.skatTable.inactivePlayer && player.name == m.skatTable.inactivePlayer.name) {
                        player = m.skatTable.players[(idx + 2) % m.skatTable.players.length];
                    }
                    return player;
                }
            }
        }
        return undefined;
    };

    const initComputerPlayModel = (currentUsername) => {
        computerPlayedCards = [];
        computerStitches = new Map();
        computerDiscardedCards = new Map();
        computerMemoryWarningShown = false;
        computerStitches.set(currentUsername, []);
        computerStitches.set(_T("TEXT_COMPUTER_1"), []);
        computerStitches.set(_T("TEXT_COMPUTER_2"), []);
    };

    const collectComputerPlayStitch = (playerName) => {
        const stitches = computerStitches.get(playerName);
        const n = computerPlayedCards.length;
        stitches.push(computerPlayedCards[n - 3]);
        stitches.push(computerPlayedCards[n - 2]);
        stitches.push(computerPlayedCards[n - 1]);
    };

    const storeComputerPlayCard = (m, playerName, card) => {
        if (m && m.skatTable && m.skatTable.gameStarted) {
            if (m.skatTable.stitch.length === 3) {
                collectComputerPlayStitch(playerName);
            }
            computerPlayedCards.push({ player: playerName, card: card });
        }
    };

    const storeComputerDiscard = (playerName, card) => {
        const cards = computerDiscardedCards.get(playerName) || [];
        cards.push(card);
        computerDiscardedCards.set(playerName, cards);
    };

    const chooseComputerPlayCard = (m) => {
        if (m.skatTable.gamePlayer.name == m.skatTable.currentPlayer.name) {
            return chooseDeclarerCard(m);
        }
        const analysisModel = m.skatTable.stitch.length == 3 ?
            { ...m, skatTable: { ...m.skatTable, stitch: [] } } : m;
        const am = analyseMyCards(analysisModel);
        const risks = am.game.type == "Null" ? undefined : estimateComputerPlayRisks(m);
        let bestCards;
        if (am.gamePlayerName != am.myPlayerName) {
            let bestScore = -Infinity;
            m.skatTable.playableCards.forEach(c => {
                const risk = risks?.get(c);
                const score = getComputerPlayScore(am, c) + (risk == undefined ? 0 : (1 - risk) * 20);
                if (score >= bestScore) {
                    if (score > bestScore) {
                        bestCards = [];
                    }
                    bestCards.push(c);
                    bestScore = score;
                }
            });
        }
        if (!bestCards) {
            bestCards = m.skatTable.playableCards;
        }
        return bestCards[getRandom(0, bestCards.length - 1)];
    };

    const beatsCard = (game, first, card, winner) => {
        const cardTrump = isTrump(game, card);
        const winnerTrump = isTrump(game, winner);
        if (cardTrump != winnerTrump) return cardTrump;
        if (!cardTrump && card.color != first.color) return false;
        if (!winnerTrump && winner.color != first.color) return true;
        return game.type == "Null" ? getCardOrderNull(card) > getCardOrderNull(winner) :
            getCardOrder(card) > getCardOrder(winner);
    };

    const chooseDeclarerCard = (m) => {
        const table = m.skatTable;
        const game = table.gamePlayer.game;
        // A complete trick remains visible until the next card is played.
        const stitch = table.stitch.length == 3 ? [] : table.stitch;
        const assessment = game.type == "Null" ? undefined : estimateComputerPlayAssessment(m);
        const risks = assessment?.risks;
        const ownSkat = computerDiscardedCards.get(table.gamePlayer.name) || [];
        const knownCards = [...table.cards, ...table.stitch, ...ownSkat, ...computerPlayedCards.map(play => play.card)];
        const unknownCards = getAllCards().filter(card => !containsCard(knownCards, card));
        const unknownTrumps = unknownCards.filter(card => isTrump(game, card));
        const ownTrumps = table.cards.filter(card => isTrump(game, card));
        let winner = stitch[0];
        for (const card of stitch.slice(1)) {
            if (beatsCard(game, stitch[0], card, winner)) winner = card;
        }
        const score = card => {
            const trump = isTrump(game, card);
            const rank = game.type == "Null" ? getCardOrderNull(card) : getCardOrder(card);
            const suitCards = table.cards.filter(c => c.color == card.color && (game.type == "Null" || !isTrump(game, c)));
            if (game.type == "Null") {
                if (stitch.length == 0) {
                    const higher = unknownCards.filter(c => c.color == card.color && getCardOrderNull(c) > rank).length;
                    return higher * 30 - rank * 12 - (higher == 0 ? 200 : 0);
                }
                if (card.color != stitch[0].color) {
                    return 200 + rank * 20 - suitCards.length * 3;
                }
                return beatsCard(game, stitch[0], card, winner) ? -200 - rank : 100 + rank * 10;
            }
            if (stitch.length == 0) {
                const remaining = trump ? unknownTrumps : unknownCards.filter(c => !isTrump(game, c) && c.color == card.color);
                const unbeatable = remaining.every(c => getCardOrder(c) < rank);
                const risk = risks?.get(card);
                const riskPenalty = risk == undefined ? 0 : risk * (20 + getCardScore(card) * 3);
                if (trump) {
                    const opponentsHaveNoTrumps = assessment ? assessment.trumpPresenceProbability == 0 : remaining.length == 0;
                    if (opponentsHaveNoTrumps) {
                        return 100 + getCardScore(card) * 2 + rank / 10 - riskPenalty;
                    }
                    if (unbeatable) {
                        return 160 + getCardScore(card) * 2 + rank / 10 - riskPenalty;
                    }
                    const drawBonus = assessment ? 160 * assessment.trumpDrawProbability :
                        ownTrumps.length >= 2 && ownTrumps.length > remaining.length ? 115 : 0;
                    return 20 + drawBonus - rank / 10 - getCardScore(card) * 2 - riskPenalty;
                }
                return (unbeatable ? 120 + getCardScore(card) : 10 - getCardScore(card)) - riskPenalty;
            }
            if (beatsCard(game, stitch[0], card, winner)) {
                const risk = risks?.get(card) ?? (stitch.length == 1 && unknownCards.some(c => beatsCard(game, stitch[0], c, card)) ? 1 : 0);
                return 200 + stitch.reduce((sum, c) => sum + getCardScore(c), 0) - rank - (trump ? 12 : 0) +
                    getCardScore(card) * 2 - risk * (60 + getCardScore(card) * 4);
            }
            return 50 - getCardScore(card) * 3 - (trump ? 30 + rank : 0);
        };
        let bestScore = -Infinity;
        let bestCards = [];
        for (const card of table.playableCards) {
            const value = score(card);
            if (value > bestScore) {
                bestScore = value;
                bestCards = [card];
            } else if (value == bestScore) {
                bestCards.push(card);
            }
        }
        return bestCards[getRandom(0, bestCards.length - 1)];
    };

    const unavailableComputerRisks = () => {
        if (!computerMemoryWarningShown) {
            console.warn("Computer card history is incomplete or inconsistent; using play heuristics without risk estimates.");
            computerMemoryWarningShown = true;
        }
        return undefined;
    };

    const estimateComputerPlayRisks = (m) => estimateComputerPlayAssessment(m)?.risks;

    // Uniformly sample deals consistent with hand sizes and observed failures to follow suit.
    const estimateComputerPlayAssessment = (m) => {
        const table = m.skatTable;
        const game = table.gamePlayer.game;
        const stitch = table.stitch.length == 3 ? [] : table.stitch;
        const current = table.currentPlayer;
        const next = getNextPlayer(m, current);
        const last = next && getNextPlayer(m, next);
        if (!next || !last || next.name == current.name || last.name == current.name || next.name == last.name) return unavailableComputerRisks();
        const opponents = [next, last];
        const ownSkat = computerDiscardedCards.get(current.name) || [];
        const known = [...table.cards, ...table.stitch, ...ownSkat, ...computerPlayedCards.map(play => play.card)];
        const unknown = getAllCards().filter(card => !containsCard(known, card));
        const capacities = opponents.map(player => 10 - computerPlayedCards.filter(play => play.player == player.name).length);
        const skatSize = ownSkat.length == 2 ? 0 : 2;
        if (capacities.some(n => n < 0) || capacities[0] + capacities[1] + skatSize != unknown.length) return unavailableComputerRisks();
        const allowed = unknown.map(card => opponents.map(player =>
            !hasPlayerNoTrumpOrNoColor(m, player.name, isTrump(game, card) ? undefined : card.color)));
        const memo = new Map();
        const countDeals = (index, first, second) => {
            const skat = unknown.length - index - first - second;
            if (first < 0 || second < 0 || skat < 0 || skat > skatSize) return 0;
            if (index == unknown.length) return first == 0 && second == 0 ? 1 : 0;
            const key = `${index},${first},${second}`;
            if (memo.has(key)) return memo.get(key);
            let count = skat > 0 ? countDeals(index + 1, first, second) : 0;
            if (allowed[index][0] && first > 0) count += countDeals(index + 1, first - 1, second);
            if (allowed[index][1] && second > 0) count += countDeals(index + 1, first, second - 1);
            memo.set(key, count);
            return count;
        };
        if (!countDeals(0, capacities[0], capacities[1])) return unavailableComputerRisks();
        let seed = 2166136261;
        for (const card of known) {
            for (const char of card.color + card.value) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
        }
        const random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        const threats = new Map(table.playableCards.map(card => [card, 0]));
        const samples = 128;
        const ownTrumpCount = table.cards.filter(card => isTrump(game, card)).length;
        let trumpPresent = 0, trumpDrawing = 0;
        for (let sample = 0; sample < samples; sample++) {
            const hands = [[], []];
            let first = capacities[0], second = capacities[1];
            for (let index = 0; index < unknown.length; index++) {
                const skat = unknown.length - index - first - second;
                const weights = [allowed[index][0] && first > 0 ? countDeals(index + 1, first - 1, second) : 0,
                    allowed[index][1] && second > 0 ? countDeals(index + 1, first, second - 1) : 0,
                    skat > 0 ? countDeals(index + 1, first, second) : 0];
                const choice = random() * (weights[0] + weights[1] + weights[2]);
                if (choice < weights[0]) { hands[0].push(unknown[index]); first--; }
                else if (choice < weights[0] + weights[1]) { hands[1].push(unknown[index]); second--; }
            }
            const trumpCounts = hands.map(hand => hand.filter(card => isTrump(game, card)).length);
            if (trumpCounts.some(count => count > 0)) {
                trumpPresent++;
                if (ownTrumpCount >= 2 && trumpCounts.every(count => ownTrumpCount > count)) trumpDrawing++;
            }
            for (const card of table.playableCards) {
                const trick = [...stitch, card];
                const owners = stitch.length == 0 ? [current.name] : stitch.length == 1 ?
                    [last.name, current.name] : [next.name, last.name, current.name];
                let winner = trick[0], winnerName = owners[0];
                for (let index = 1; index < trick.length; index++) {
                    if (beatsCard(game, trick[0], trick[index], winner)) {
                        winner = trick[index];
                        winnerName = owners[index];
                    }
                }
                if (current.name != table.gamePlayer.name && winnerName == table.gamePlayer.name) {
                    threats.set(card, threats.get(card) + 1);
                    continue;
                }
                const remainingPlayers = stitch.length == 0 ? [0, 1] : stitch.length == 1 ? [0] : [];
                const threatening = remainingPlayers.filter(index =>
                    current.name == table.gamePlayer.name || opponents[index].name == table.gamePlayer.name);
                const canBeat = threatening.some(index => {
                    const forced = hands[index].filter(c => isForcedCard(game, trick[0], c));
                    return (forced.length ? forced : hands[index]).some(c => beatsCard(game, trick[0], c, winner));
                });
                if (canBeat) threats.set(card, threats.get(card) + 1);
            }
        }
        for (const card of table.playableCards) threats.set(card, threats.get(card) / samples);
        return { risks: threats, trumpPresenceProbability: trumpPresent / samples, trumpDrawProbability: trumpDrawing / samples };
    };

    const getComputerPlayScore = (am, card) => {
        if (am.game.type == 'Null') {
            return getComputerPlayScoreNull(am, card);
        }
        switch (am.myPosition) {
            case 0:
                return getComputerPlayScoreVorhand(am, card);
            case 1:
                return getComputerPlayScoreMittelhand(am, card);
            case 2:
                return getComputerPlayScoreHinterhand(am, card);
            default:
                break;
        }
        return -2;
    };

    // --- null game

    const getComputerPlayScoreNull = (am, card) => {
        const myCardOrder = getCardOrderNull(card);
        const myCardColor = card.color;
        const myColorCards = am.cardInfo[myCardColor].myCards;
        const remaingColorCards = addCards(am.cardInfo[myCardColor].remainingCards, myColorCards);
        const playerDoesNotHaveColor = am.cardInfo[card.color].playerNamesWithoutCards.includes(am.gamePlayerName);
        const partnerDoesNotHaveColor = am.cardInfo[card.color].playerNamesWithoutCards.includes(am.partnerPlayerName);
        const forced = am.myPosition > 0 && card.color == am.firstCard.color;
        let score = 0;
        // vorhand
        if (am.myPosition == 0) {
            // prefer lowest card to start with
            score += (7 - myCardOrder) * 10;
            // prefer card where most higher cards still exist
            let higherCards = 0;
            remaingColorCards.forEach(c => {
                if (!myColorCards.includes(c) && getCardOrderNull(c) > myCardOrder) {
                    higherCards++;
                }
            });
            score += 10 * higherCards;
            // prefer color that the player still have
            if (!playerDoesNotHaveColor) {
                score += 200;
            }
            // prefer color that my partner does not have
            if (partnerDoesNotHaveColor) {
                score += 20;
            }
        }
        // mittelhand
        else if (am.myPosition == 1) {
            // same color as first card
            if (forced) {
                // prefer lowest card if game player is behind or if card is lower than game player card
                if (am.gamePlayerPosition == 2 || myCardOrder < getCardOrderNull(am.firstCard)) {
                    score += (7 - myCardOrder) * 10;
                }
                // prefer highest card, keep lower cards
                else {
                    score += myCardOrder * 20;
                }
                // prefer color that the player still have
                if (!playerDoesNotHaveColor) {
                    score += 200;
                }
                // prefer color that my partner does not have
                if (partnerDoesNotHaveColor) {
                    score += 20;
                }
            }
            // different color, through away a card
            else {
                // prefer to have a clean color
                score += (10 - myColorCards.length) * 20;
                // prefer highest card, keep lower cards
                score += myCardOrder * 20;
                // prefer color where must cards still exists
                score += am.cardInfo[myCardColor].remainingCards.length * 2;
                // prefer color that the player still have
                if (!playerDoesNotHaveColor) {
                    score += 100;
                }
                // prefer color that my partner does not have
                if (partnerDoesNotHaveColor) {
                    score += 20;
                }
            }
        }
        // hinterhand
        else {
            const firstCard = am.firstCard;
            const secondCard = am.secondCard;
            const gamePlayerCard = am.gamePlayerPosition == 0 ? firstCard : secondCard;
            const gamePlayerOrder = getCardOrderNull(gamePlayerCard);
            const partnerPlayerCard = am.gamePlayerPosition == 0 ? secondCard : firstCard;
            const partnerPlayerOrder = getCardOrderNull(partnerPlayerCard);
            // same color as first card
            if (forced) {
                // lower card than game player win
                if (myCardOrder < gamePlayerOrder && partnerPlayerOrder < gamePlayerOrder) {
                    score += 1000;
                } else {
                    // prefer highest card to take the stitch
                    score += myCardOrder * 20;
                }
            }
            // different color, through away a card
            else {
                // prefer to have a clean color
                score += (10 - myColorCards.length) * 20;
                // prefer highest card order, keep lower cards
                score += myCardOrder * 20;
                // prefer color where must cards still exists
                score += am.cardInfo[myCardColor].remainingCards.length * 2;
                // prefer card that the player still have
                if (!playerDoesNotHaveColor) {
                    score += 100;
                }
                // prefer color that my partner does not have
                if (partnerDoesNotHaveColor) {
                    score += 20;
                }
            }
        }
        return score;
    };

    // --- trump game

    const getComputerPlayScoreVorhand = (am, card) => {
        let score = 0;
        const cardScore = getCardScore(card);
        const game = am.game;
        const noTrumps = am.cardInfo.Trump.playerNamesWithoutCards.includes(am.gamePlayerName);
        if (!isTrump(game, card)) {
            const hit = am.cardInfo[card.color].playerNamesWithoutCards.includes(am.gamePlayerName);
            score += 50;
            const remaingColorCards = addCards(am.cardInfo[card.color].remainingCards, am.cardInfo[card.color].myCards);
            const highestColorCard = getHighestCard(remaingColorCards);
            if (isSameCard(highestColorCard, card)) {
                score += 20;
                if (!hit) {
                    score += 20;
                }
                score += cardScore;
                score += remaingColorCards.length;
            }
            else {
                if (noTrumps) {
                    score += 20 + cardScore;
                }
                else {
                    if (hit) {
                        score += 5;
                    }
                    score += 10 + (11 - cardScore);
                    score -= remaingColorCards.length;
                }
            }
        }
        else {
            const remainingOtherTrumpCards = am.cardInfo.Trump.remainingCards;
            const myTrumpCards = am.cardInfo.Trump.myCards;
            const remainingTrumpCards = addCards(remainingOtherTrumpCards, myTrumpCards);
            if (!noTrumps && myTrumpCards.length > remainingOtherTrumpCards.length) {
                score += 70;
            }
            const highestTrumpCard = getHighestCard(remainingTrumpCards);
            if (isSameCard(highestTrumpCard, card)) {
                score += 20;
                score += cardScore;
            }
            else {
                score = 11 - cardScore;
            }
        }
        return score;
    };

    const getComputerPlayScoreMittelhand = (am, card) => {
        const game = am.game;
        const firstCard = am.firstCard;
        const firstCardOrder = getCardOrder(firstCard);
        const key = isTrump(game, firstCard) ? "Trump" : firstCard.color;
        const forced = isForcedCard(game, firstCard, card);
        const gamePlayerHitColor = !isTrump(game, firstCard) && am.cardInfo[key].playerNamesWithoutCards.includes(am.gamePlayerName);
        const trump = isTrump(game, card);
        const cardOrder = getCardOrder(card);
        const cardScore = getCardScore(card);
        const canTakeOver = forced && cardOrder > firstCardOrder || !forced && trump;
        const highestCardOrder = getHighestCardOrder(am.cardInfo[key].remainingCards);
        let score = 0;
        if (am.gamePlayerPosition == 0) {
            if (canTakeOver) {
                score += 50;
                if (card.value != "Jack") {
                    score += cardScore + 1;
                }
            }
            else if (!forced || card.value != "Jack") {
                score += 12 - cardScore;
            }
        }
        else {
            if (canTakeOver) {
                if (forced) {
                    if (!gamePlayerHitColor && cardOrder > highestCardOrder) {
                        score += 50 + cardScore;
                    }
                    else if (cardScore < 10) {
                        score += 30 + cardScore;
                    }
                }
                else if (trump) {
                    if (!gamePlayerHitColor) {
                        score += 20 + cardScore;
                    }
                    else if (cardScore < 10) {
                        score += 10 + cardOrder;
                    }
                }
                else {
                    score += 11 - cardScore;
                }
            }
            else {
                if (!trump) {
                    if (!gamePlayerHitColor) {
                        const remaingCards = addCards(am.cardInfo[key].remainingCards, [firstCard]);
                        const highestCard = getHighestCard(remaingCards);
                        if (isSameCard(firstCard, highestCard)) {
                            score += 41 + (cardScore != 10 ? cardScore : -1);
                        }
                        else {
                            score += 11 - cardScore;
                        }
                    }
                    else {
                        score += 11 - cardScore;
                    }
                }
                else if (!forced || card.value != "Jack") {
                    score += 12 - cardScore;
                }
            }
        }
        return score;
    };

    const getComputerPlayScoreHinterhand = (am, card) => {
        const game = am.game;
        const forced = isForcedCard(game, am.firstCard, card);
        const cardOrder = getCardOrder(card);
        const cardScore = getCardScore(card);
        const trump = isTrump(game, card);
        const highestCardOrder = getHighestCardOrder([am.firstCard, am.secondCard]);
        const canTakeOver = forced && cardOrder > highestCardOrder && (isTrump(game, am.firstCard) || !isTrump(game, am.secondCard)) ||
            !forced && trump && (!isTrump(game, am.secondCard) || cardOrder > getCardOrder(am.secondCard));
        let score = 0;
        if (am.stitchOwnerPosition != am.gamePlayerPosition) {
            score += (trump && !forced) ? 20 : 50;
            if (card.value != "Jack") {
                score += cardScore + 1;
            }
        }
        else if (canTakeOver) {
            score += 30;
            if (card.value != "Jack") {
                score += cardScore + 1;
            }
        }
        else if (!forced || card.value != "Jack") {
            score += 12 - cardScore;
        }
        return score;
    };

    const analyseMyCards = (m) => {
        const ret = {
            game: undefined,
            myPlayerName: undefined,
            gamePlayerName: undefined,
            partnerPlayerName: undefined,
            myPosition: undefined,
            gamePlayerPosition: undefined,
            stitchOwnerPosition: undefined,
            myCards: [],
            firstCard: undefined,
            secondCard: undefined,
            cardInfo: {
                "Trump": {
                    remainingCards: [],
                    myCards: [],
                    playerNamesWithoutCards: []
                },
                "Diamonds": {
                    remainingCards: [],
                    myCards: [],
                    playerNamesWithoutCards: []
                },
                "Hearts": {
                    remainingCards: [],
                    myCards: [],
                    playerNamesWithoutCards: []
                },
                "Spades": {
                    remainingCards: [],
                    myCards: [],
                    playerNamesWithoutCards: []
                },
                "Clubs": {
                    remainingCards: [],
                    myCards: [],
                    playerNamesWithoutCards: []
                }
            }
        };
        ret.game = m.skatTable.gamePlayer.game;
        let colors = getAllColors();
        if (ret.game.type != "Grand") {
            colors = colors.filter(color => color != ret.game.color);
        }
        ret.myCards = m.skatTable.cards;
        ret.myPosition = getCurrentPlayerPosition(m);
        ret.gamePlayerPosition = getGamePlayerPosition(m);
        ret.stitchOwnerPosition = getStitchOwnerPosition(m);
        const cards = [];
        ret.myCards.forEach(c => cards.push(c));
        if (m.skatTable.stitch.length > 0) {
            ret.firstCard = m.skatTable.stitch[0];
            cards.push(ret.firstCard);
            if (m.skatTable.stitch.length > 1) {
                ret.secondCard = m.skatTable.stitch[1];
                cards.push(ret.secondCard);
            }
        }
        ret.gamePlayerName = m.skatTable.gamePlayer.name;
        ret.myPlayerName = m.skatTable.currentPlayer.name;
        m.skatTable.players.forEach(playerInfo => {
            if (playerInfo.name != ret.gamePlayerName && playerInfo.name != ret.myPlayerName &&
                playerInfo.name != m.skatTable.inactivePlayer?.name) {
                ret.partnerPlayerName = playerInfo.name;
            }
        });
        const cardInfoKeys = ["Trump"];
        const cardInfoPlayerNames = m.skatTable.players.map(playerInfo => playerInfo.name);
        colors.forEach(color => cardInfoKeys.push(color));
        cardInfoKeys.forEach(key => {
            if (key == "Trump") {
                ret.cardInfo[key].myCards = ret.myCards.filter(c => isTrump(ret.game, c));
                ret.cardInfo[key].remainingCards = getRemainingCards(ret.game, true, undefined, cards);
                cardInfoPlayerNames.forEach(playerName => {
                    if (hasPlayerNoTrumpOrNoColor(m, playerName)) {
                        ret.cardInfo[key].playerNamesWithoutCards.push(playerName);
                    }
                });
            }
            else {
                ret.cardInfo[key].myCards = ret.myCards.filter(c => c.color == key && !isTrump(ret.game, c));
                ret.cardInfo[key].remainingCards = getRemainingCards(ret.game, false, key, cards);
                cardInfoPlayerNames.forEach(playerName => {
                    if (hasPlayerNoTrumpOrNoColor(m, playerName, key)) {
                        ret.cardInfo[key].playerNamesWithoutCards.push(playerName);
                    }
                });
            }
        });
        return ret;
    };

    const isForcedCard = (game, first, c) => {
        return isTrump(game, first) && isTrump(game, c) ||
            !isTrump(game, first) && !isTrump(game, c) && first.color == c.color;
    };

    const getCurrentPlayerPosition = m => m.skatTable.stitch.length;

    const getGamePlayerPosition = (m) => {
        let pos = (m.skatTable.stitch.length + 1) % 3;
        if (m.skatTable.gamePlayer.name != getNextPlayer(m, m.skatTable.currentPlayer).name) {
            pos = (pos + 1) % 3;
        }
        return pos;
    };

    const getStitchOwnerPosition = (m) => {
        if (m.skatTable.stitch.length == 1) {
            return 0;
        }
        if (m.skatTable.stitch.length == 2) {
            const game = m.skatTable.gamePlayer.game;
            const firstCard = m.skatTable.stitch[0];
            const secondCard = m.skatTable.stitch[1];
            const forced = isForcedCard(game, firstCard, secondCard);
            if (forced && getCardOrder(secondCard) > getCardOrder(firstCard) || !forced && isTrump(game, secondCard)) {
                return 1;
            }
            return 0;
        }
        return undefined;
    };

    const hasPlayerNoTrumpOrNoColor = (m, player, color) => {
        const game = m.skatTable.gamePlayer.game;
        for (let idx = 0; idx < computerPlayedCards.length; idx += 3) {
            const pc = computerPlayedCards[idx];
            if (pc && pc.player != player && (color && !isTrump(game, pc.card) && pc.card.color == color || !color && isTrump(game, pc.card))) {
                for (let j = 1; j <= 2; j++) {
                    const next = computerPlayedCards[idx + j];
                    if (next && next.player == player && (color && (isTrump(game, next.card) || next.card.color != color) || !color && !isTrump(game, next.card))) {
                        return true;
                    }
                }
            }
        }
        return false;
    };

    const getHighestCard = (cards) => {
        return getHighestCardDetails(cards).card;
    };

    const getHighestCardOrder = (cards) => {
        return getHighestCardDetails(cards).order;
    };

    const getHighestCardDetails = (cards) => {
        let highestCard;
        let highestCardOrder = -1;
        cards.forEach(c => {
            const cardOrder = getCardOrder(c);
            if (cardOrder > highestCardOrder) {
                highestCard = c;
                highestCardOrder = cardOrder;
            }
        });
        return { card: highestCard, order: highestCardOrder };
    };

    const addCards = (set1, set2) => {
        const cards = [];
        set1.forEach(c => cards.push(c));
        set2.forEach(c => cards.push(c));
        return cards;
    };

    const isSameCard = (c1, c2) => c1 != undefined && c2 != undefined && c1.value == c2.value && c1.color == c2.color;

    const getAllColors = () => ["Diamonds", "Hearts", "Spades", "Clubs"];

    const getAllValues = () => ["Digit7", "Digit8", "Digit9", "Digit10", "Jack", "Queen", "King", "Ace"];

    const getAllCards = () => {
        const cards = [];
        getAllColors().forEach(color => getAllValues().forEach(value => cards.push({ color: color, value: value })));
        return cards;
    };

    const containsCard = (cards, card) => cards.some(c => c.value == card.value && c.color == card.color);

    const getRemainingCards = (game, trump, color, myCards) => {
        const knownCards = [];
        if (myCards) {
            myCards.forEach(c => knownCards.push(c));
        }
        computerPlayedCards.forEach(pc => knownCards.push(pc.card));
        let cards;
        if (trump) {
            cards = getAllCards().filter(c => isTrump(game, c));
        }
        else if (color == undefined) {
            cards = getAllCards().filter(c => !isTrump(game, c));
        }
        else {
            cards = getAllCards().filter(c => c.color == color && !isTrump(game, c));
        }
        return cards.filter(c => !containsCard(knownCards, c));
    };

    const getCardOrder = (card) => {
        if (card.value == "Jack") {
            const cardOrderJack = { "Diamonds": 7, "Hearts": 8, "Spades": 9, "Clubs": 10 };
            return cardOrderJack[card.color];
        }
        const cardOrder = { "Digit7": 0, "Digit8": 1, "Digit9": 2, "Queen": 3, "King": 4, "Digit10": 5, "Ace": 6 };
        return cardOrder[card.value];
    };

    const getCardOrderNull = (card) => {
        const cardOrder = { "Digit7": 0, "Digit8": 1, "Digit9": 2, "Digit10": 3, "Jack": 4, "Queen": 5, "King": 6, "Ace": 7 };
        return cardOrder[card.value];
    };

    const getCardScore = (card) => {
        const scoreMap = { "Digit7": 0, "Digit8": 0, "Digit9": 0, "Jack": 2, "Queen": 3, "King": 4, "Digit10": 10, "Ace": 11 };
        return scoreMap[card.value];
    };

    // --- public API

    return {
        initComputerPlayModel: initComputerPlayModel,
        estimateComputerPlayRisks: estimateComputerPlayRisks,
        chooseComputerPlayCard: chooseComputerPlayCard,
        chooseComputerBidAction: chooseComputerBidAction,
        chooseComputerGame: chooseComputerGame,
        chooseComputerPickupCard: chooseComputerPickupCard,
        chooseComputerDiscardCard: chooseComputerDiscardCard,
        collectComputerPlayStitch: collectComputerPlayStitch,
        storeComputerPlayCard: storeComputerPlayCard,
        storeComputerDiscard: storeComputerDiscard,
        getRandom: getRandom,
        getNextPlayer: getNextPlayer,
        isTrump: isTrump
    };
})();