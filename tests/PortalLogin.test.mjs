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
    listeners = {};
    style = {};
    textContent = "";
    value = "";
    attributes = {};
    constructor(tag) { this.tag = tag; }
    appendChild(child) { child.parent = this; this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
    setAttribute(name, value) { this.attributes[name] = value; }
    addEventListener(type, handler) { this.listeners[type] = handler; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
    focus() {}
}

const find = (element, predicate) =>
    predicate(element) ? element : element.children.map(child => find(child, predicate)).find(Boolean);
const findAll = (element, predicate) =>
    [...(predicate(element) ? [element] : []), ...element.children.flatMap(child => findAll(child, predicate))];

let server, skat, utils;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom", optimizeDeps: { noDiscovery: true } });
    ({ utils } = await server.ssrLoadModule("/Platform.ts"));
    ({ skat } = await server.ssrLoadModule("/Game.js"));
    let url = new URL("http://localhost:8080/skat/");
    const location = {
        get href() { return url.href; },
        set href(value) { url = new URL(value, url); },
        get pathname() { return url.pathname; },
        get search() { return url.search; },
    };
    globalThis.window = {
        location, sessionStorage: new Storage(), localStorage: new Storage(),
        history: { replaceState: (_state, _title, url) => { location.href = url; } },
        requestAnimationFrame() {}, matchMedia: () => ({ matches: false }),
    };
    globalThis.document = {
        body: new Element("body"), createElement: tag => new Element(tag),
        getElementById: id => find(document.body, element => element.id === id),
    };
});

after(async () => {
    await server.close();
    delete globalThis.window;
    delete globalThis.document;
});

test("registered name redirects, resumes only for the matching account, and reports failures", () => {
    const requestedName = "Alice &+?#";
    let user;
    let loginResult = { isAuthenticationRequired: true };
    let loginError;
    let tableFull = false;
    const requests = [];
    utils.fetch_api_call = (url, init, resolve, reject) => {
        requests.push({ url, init });
        if (url === "/api/pwdman/user") resolve(user);
        else if (url === "/api/skat/login") {
            if (loginError) reject(loginError);
            else resolve(loginResult);
        } else if (url === "/api/skat/model") {
            const joined = init.headers.ticket;
            const allUsers = tableFull ? [{ name: "Bob" }, { name: "C" }, { name: "D" }, { name: "E" }] :
                joined ? [{ name: "Alice" }] : [];
            resolve({ state: 1, allUsers, isTableFull: tableFull, currentUser: joined ? { name: "Alice" } : null });
        }
    };
    utils.fetch_photo = () => {};
    window.localStorage.setItem("locale", "en");
    skat.renderInit();
    const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
    assert.equal(find(document.body, element => element.tag === "small" && element.className === "text-body-secondary").textContent,
        `HEADER_SKAT v${version}`);
    assert.equal(find(document.body, element => element.textContent === "TEXT_COPYRIGHT_YEAR COPYRIGHT"), undefined);
    assert.equal(document.getElementById("username-id"), undefined);
    assert.ok(document.getElementById("skat-mode-computer"));
    assert.equal(find(document.body, element => element.textContent === "BUTTON_RESERVATIONS"), undefined);
    document.getElementById("skat-mode-multiplayer").listeners.click();
    assert.ok(document.getElementById("username-id"));
    find(document.body, element => element.textContent === "BUTTON_BACK").listeners.click();
    assert.equal(document.getElementById("username-id"), undefined);
    document.getElementById("skat-mode-multiplayer").listeners.click();
    find(document.body, element => element.id === "username-id").value = ` ${requestedName} `;
    find(document.body, element => element.textContent === "BUTTON_LOGIN").listeners.click();
    assert.equal(window.location.pathname, "/desktop/");
    const params = new URLSearchParams(window.location.search);
    assert.equal(params.get("return"), "skat");
    assert.equal(params.get("username"), requestedName);
    assert.equal(window.sessionStorage.getItem("skat-portal-login-name"), requestedName);

    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "token" }));
    user = { name: requestedName.toLowerCase(), roles: [], photo: "avatar.png" };
    loginResult = { ticket: "game-ticket" };
    window.location.href = "http://localhost:8080/skat/";
    skat.renderInit();
    assert.equal(find(document.body, element => element.tag === "h1").textContent, "HEADER_SKAT");
    assert.equal(find(document.body, element => element.title === "BUTTON_PROFILE"), undefined);
    window.location.href = "http://localhost:8080/skat/?portal-login=1";
    skat.renderInit();
    const lastLogin = requests.filter(request => request.url === "/api/skat/login").at(-1);
    assert.equal(JSON.parse(lastLogin.init.body), requestedName);
    assert.equal(lastLogin.init.headers.token, "token");
    assert.equal(window.sessionStorage.getItem("skatticket"), "game-ticket");
    assert.equal(window.sessionStorage.getItem("skat-portal-login-name"), null);
    assert.equal(window.location.search, "");
    assert.equal(find(document.body, element => element.tag === "h1").textContent, "HEADER_SKAT");
    assert.ok(find(document.body, element => element.textContent === "Alice"));
    assert.equal(document.getElementById("skat-mode-multiplayer"), undefined);
    assert.equal(requests.filter(request => request.url === "/api/skat/model").at(-1).init.headers.ticket, "game-ticket");
    skat.renderInit();
    assert.equal(document.getElementById("skat-mode-computer"), undefined);
    assert.equal(requests.filter(request => request.url === "/api/skat/model").at(-1).init.headers.ticket, "game-ticket");

    window.sessionStorage.removeItem("skatticket");
    window.localStorage.removeItem("skatticket");
    window.localStorage.setItem("skatticket", "other-ticket");
    window.sessionStorage.setItem("skat-portal-login-name", "Alice");
    user = { name: "Bob", roles: [] };
    tableFull = true;
    const count = requests.filter(request => request.url === "/api/skat/login").length;
    window.location.href = "http://localhost:8080/skat/?portal-login=1";
    skat.renderInit();
    assert.equal(requests.filter(request => request.url === "/api/skat/login").length, count);
    assert.match(document.getElementById("login-error-id").textContent, /different account/);
    assert.equal(requests.filter(request => request.url === "/api/skat/model").at(-1).init.headers.ticket, undefined);
    assert.equal(window.location.pathname, "/skat/");
    assert.equal(window.location.search, "");
    assert.equal(window.sessionStorage.getItem("skat-portal-login-name"), null);
    assert.equal(find(document.body, element => element.textContent === "BUTTON_LOGIN"), undefined);
    find(document.body, element => element.textContent === "BUTTON_BACK").listeners.click();
    assert.ok(document.getElementById("skat-mode-computer"));
    assert.equal(document.getElementById("login-error-id").textContent, "");

    tableFull = false;
    window.localStorage.removeItem("skatticket");
    user = { name: "Alice", roles: [] };
    window.sessionStorage.setItem("skat-portal-login-name", "Alice");
    loginError = "Table unavailable";
    window.location.href = "http://localhost:8080/skat/?portal-login=1";
    skat.renderInit();
    assert.equal(document.getElementById("login-error-id").textContent, "Table unavailable");

    loginError = undefined;
    loginResult = {};
    window.sessionStorage.setItem("skat-portal-login-name", "Alice");
    window.location.href = "http://localhost:8080/skat/?portal-login=1";
    skat.renderInit();
    assert.match(document.getElementById("login-error-id").textContent, /Could not join/);

    window.sessionStorage.removeItem("pwdman-state");
    window.sessionStorage.setItem("skat-portal-login-name", "Alice");
    window.location.href = "http://localhost:8080/skat/?portal-login=1";
    skat.renderInit();
    assert.match(document.getElementById("login-error-id").textContent, /not completed/);
});

test("help and reservations use dismissible dialogs; card buttons retain actions and form state", () => {
    window.localStorage = new Storage();
    window.sessionStorage = new Storage();
    window.localStorage.setItem("locale", "de-DE");
    window.location.href = "http://localhost:8080/skat/";
    const game = { type: "Grand", option: { hand: true } };
    const players = ["TEXT_YOU", "Bob", "Carol"].map(name => ({
        name, game, summaryLabel: name, bidStatus: 0, tooltipLabels: ["GAME_VALUE:48"],
    }));
    const cards = Array.from({ length: 10 }, (_, orderNumber) => ({ orderNumber, color: "Hearts", value: `Digit${orderNumber}` }));
    const requests = [];
    const gameModel = {
        state: 2, internalState: "initial", allUsers: players, currentUser: players[0],
        skatTable: {
            player: players[0], players, currentPlayer: players[0], gamePlayer: players[0],
            cards, playableCards: [cards[0]], stitch: [], lastStitch: [], stitches: [], ouvert: [],
            gameStarted: true, gameEnded: false, messageLabels: [], actions: [],
            canSetHand: false, gameCounter: 1,
        },
    };
    let tableFull = false;
    let reservationRecords = [
        { id: "alice-reservation", reservedUtc: "2026-12-26T18:00:00Z", duration: 120, players: ["Alice", "Bob"], reservedBy: "Alice" },
        { id: "bob-reservation", reservedUtc: "2026-12-27T18:00:00Z", duration: 120, players: ["Bob", "Carol"], reservedBy: "Bob" },
    ];
    utils.fetch_api_call = (url, init, resolve, reject) => {
        requests.push({ url, init });
        if (url === "/api/pwdman/user") resolve({ name: "Alice", roles: [] });
        else if (url === "/api/skat/model") resolve({ state: 1, allUsers: tableFull ? [...players, { name: "Dave" }] : [], isTableFull: tableFull });
        else if (url === "/api/skat/reservation") {
            if (init?.method === "DELETE") {
                reservationRecords = reservationRecords.filter(record => record.id !== JSON.parse(init.body));
            }
            resolve(reservationRecords);
        }
        else if (url === "/api/skat/computer/model") resolve(gameModel);
        else if (url === "/api/skat/computer/playcard") resolve("after-play");
    };
    skat.renderInit();
    find(document.body, element => element.title === "BUTTON_HELP").listeners.click();
    const help = find(document.body, element => element.tag === "dialog");
    assert.equal(help.open, true);
    assert.ok(find(help, element => element.textContent === "TEXT_COPYRIGHT_YEAR COPYRIGHT"));
    const helpText = find(help, element => element.className === "text-break").innerHTML;
    assert.match(helpText, /Hilfe für Skat/);
    assert.match(helpText, /https:\/\/dskv\.de\/app\/uploads\/sites\/43\/2022\/11\/ISkO-2022\.pdf/);
    assert.equal(requests.some(request => request.url.includes("/markdown/help-skat")), false);
    let prevented = false;
    help.listeners.cancel({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(find(document.body, element => element.tag === "dialog"), undefined);
    find(document.body, element => element.title === "BUTTON_HELP").listeners.click();
    const reopenedHelp = find(document.body, element => element.tag === "dialog");
    assert.equal(findAll(reopenedHelp, element => element.tag === "button" && element.textContent === "BUTTON_CLOSE").length, 1);
    find(reopenedHelp, element => element.textContent === "BUTTON_CLOSE").listeners.click();
    assert.equal(find(document.body, element => element.tag === "dialog"), undefined);
    find(document.body, element => element.title === "BUTTON_HELP").listeners.click();
    find(document.body, element => element.tag === "dialog").listeners.keydown({ key: "Escape", preventDefault() {} });
    assert.equal(find(document.body, element => element.tag === "dialog"), undefined);

    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "reservation-token" }));
    skat.renderInit();
    document.getElementById("skat-mode-multiplayer").listeners.click();
    find(document.body, element => element.textContent === "BUTTON_RESERVATIONS").listeners.click();
    let reservations = find(document.body, element => element.tag === "dialog");
    assert.equal(reservations.open, true);
    assert.equal(findAll(reservations, element => element.tag === "button" && element.textContent === "BUTTON_CLOSE").length, 1);
    assert.equal(find(reservations, element => element.textContent === "BUTTON_OK"), undefined);
    const reservationRows = findAll(reservations, element => element.tag === "li");
    assert.equal(reservationRows.length, 2);
    assert.equal(reservationRows[0].children[0].children[1].textContent, "Alice, Bob");
    assert.match(reservationRows[0].className, /gap-3/);
    const removeReservation = find(reservationRows[0], element => element.title === "BUTTON_CANCEL_RESERVATION");
    assert.equal(removeReservation.parent.className, "flex-shrink-0");
    assert.equal(find(reservationRows[1], element => element.title === "BUTTON_CANCEL_RESERVATION"), undefined);
    removeReservation.listeners.click();
    const deletion = requests.find(request => request.init?.method === "DELETE");
    assert.equal(JSON.parse(deletion.init.body), "alice-reservation");
    assert.equal(deletion.init.headers.token, "reservation-token");
    reservations = find(document.body, element => element.tag === "dialog");
    assert.equal(findAll(reservations, element => element.tag === "li").length, 1);
    const NativeDate = globalThis.Date;
    globalThis.Date = class extends NativeDate {
        constructor(...args) { super(...(args.length ? args : [2026, 11, 25])); }
    };
    try {
        const addReservation = find(reservations, element => element.title === "BUTTON_ADD_RESERVATION");
        assert.equal(addReservation.attributes["aria-label"], "BUTTON_ADD_RESERVATION");
        assert.equal(addReservation.children[0].attributes["aria-hidden"], "true");
        addReservation.listeners.click();
        const previousMonth = () => find(reservations, element => element.title === "BUTTON_PREV_MONTH");
        const nextMonth = () => find(reservations, element => element.title === "BUTTON_NEXT_MONTH");
        assert.equal(previousMonth().attributes["aria-label"], "BUTTON_PREV_MONTH");
        assert.equal(nextMonth().attributes["aria-label"], "BUTTON_NEXT_MONTH");
        assert.equal(previousMonth().disabled, true);
        assert.equal(nextMonth().disabled, false);
        assert.match(find(reservations, element => element.tag === "span" && /2026/.test(element.textContent)).textContent, /2026/);
        nextMonth().listeners.click();
        assert.equal(previousMonth().disabled, false);
        assert.equal(nextMonth().disabled, true);
        assert.match(find(reservations, element => element.tag === "span" && /2027/.test(element.textContent)).textContent, /2027/);
        previousMonth().listeners.click();
        assert.equal(previousMonth().disabled, true);
        assert.equal(nextMonth().disabled, false);
    } finally {
        globalThis.Date = NativeDate;
    }
    find(reservations, element => element.textContent === "BUTTON_CLOSE").listeners.click();
    assert.equal(find(document.body, element => element.tag === "dialog"), undefined);
    tableFull = true;
    find(document.body, element => element.textContent === "BUTTON_BACK").listeners.click();
    assert.equal(document.getElementById("username-id"), undefined);

    window.sessionStorage.removeItem("pwdman-state");
    skat.renderInit();
    document.getElementById("skat-mode-computer").listeners.click();
    assert.equal(requests.filter(request => request.url === "/api/skat/login").length, 0);
    assert.deepEqual(JSON.parse(requests.find(request => request.url === "/api/skat/computer/model").init.body), {
        CurrentPlayerName: "TEXT_YOU", ComputerPlayerName1: "TEXT_COMPUTER_1", ComputerPlayerName2: "TEXT_COMPUTER_2",
    });
    const cardButtons = findAll(document.body, element =>
        element.tag === "button" && element.children.some(child => child.className === "playing-card"));
    assert.equal(cardButtons.length, 10);
    assert.deepEqual(cardButtons.map(button => button.children[0].alt),
        cards.map(card => `TEXT_HEARTS TEXT_${card.value.toUpperCase()}`));
    assert.ok(cardButtons.every(button => button.attributes["aria-label"] === button.children[0].alt));
    const hand = document.getElementById("c2");
    assert.equal(hand.checked, true);
    assert.equal(hand.disabled, true);
    assert.equal(find(document.body, element => element.htmlFor === hand.id).textContent, "TEXT_HAND");
    assert.equal(document.getElementById("r1").value, "Grand");
    assert.equal(document.getElementById("r1").checked, true);
    assert.equal(document.getElementById("r1").disabled, true);
    assert.equal(find(document.body, element => element.attributes["aria-current"] === "true").textContent, "TEXT_YOU");

    cardButtons[1].listeners.click();
    assert.equal(requests.filter(request => request.url === "/api/skat/computer/playcard").length, 0);
    cardButtons[0].listeners.click();
    const plays = requests.filter(request => request.url === "/api/skat/computer/playcard");
    assert.equal(plays.length, 1);
    assert.deepEqual(JSON.parse(plays[0].init.body), { Card: 0, CurrentPlayerName: "TEXT_YOU", InternalState: "initial" });

    const panel = () => document.getElementById("skat-options");
    const toggle = () => document.getElementById("skat-options-toggle");
    const refresh = () => document.getElementById("sortoption").listeners.click();
    assert.equal(toggle().attributes["aria-expanded"], "false");
    assert.equal(panel().className, "accordion-collapse collapse");
    assert.equal(toggle().textContent, "LABEL_OPTIONS · TEXT_GRAND · TEXT_HAND");
    assert.equal(find(document.body, element => element.textContent === "GAME_VALUE"), undefined);

    gameModel.skatTable.gameCounter = 2;
    gameModel.skatTable.gameStarted = false;
    gameModel.skatTable.actions = [{ name: "Say18", descriptionLabel: "BID_18" }];
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "true");
    assert.equal(panel().className, "accordion-collapse collapse show");
    const bid = find(document.body, element => element.value === "Say18");
    assert.ok(bid);
    assert.equal(find(panel(), element => element === bid), undefined);
    assert.ok(find(panel(), element => element.id === "sortoption"));
    assert.ok(find(panel(), element => element.id === "r1"));
    const valueHelper = find(panel(), element => element.textContent === "GAME_VALUE");
    assert.ok(valueHelper);
    assert.equal(valueHelper.parent.children[0], valueHelper);
    assert.equal(findAll(document.body, element => element.textContent === "GAME_VALUE").length, 1);

    panel().listeners["hide.bs.collapse"]();
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "false");
    panel().listeners["show.bs.collapse"]();
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "true");

    gameModel.skatTable.gameStarted = true;
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "false");
    assert.equal(find(document.body, element => element.textContent === "GAME_VALUE"), undefined);
    panel().listeners["show.bs.collapse"]();
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "true");
    panel().listeners["hide.bs.collapse"]();
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "false");

    gameModel.skatTable.gameCounter = 3;
    gameModel.skatTable.gameStarted = false;
    refresh();
    assert.equal(toggle().attributes["aria-expanded"], "true");
    const refreshAsSpectator = document.getElementById("sortoption").listeners.click;
    gameModel.skatTable.player = undefined;
    refreshAsSpectator();
    assert.equal(panel(), undefined);
});
