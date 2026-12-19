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
    constructor(tag) { this.tag = tag; }
    appendChild(child) { this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
    setAttribute() {}
    addEventListener(type, handler) { this.listeners[type] = handler; }
    focus() {}
}

const find = (element, predicate) =>
    predicate(element) ? element : element.children.map(child => find(child, predicate)).find(Boolean);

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
    assert.equal(find(document.body, element => element.className === "app-version").textContent, `HEADER_SKAT ${version}`);
    find(document.body, element => element.id === "username-id").value = ` ${requestedName} `;
    find(document.body, element => element.textContent === "BUTTON_LOGIN").listeners.click();
    assert.equal(window.location.pathname, "/desktop/");
    const params = new URLSearchParams(window.location.search);
    assert.equal(params.get("return"), "skat");
    assert.equal(params.get("username"), requestedName);
    assert.equal(window.sessionStorage.getItem("skat-portal-login-name"), requestedName);

    window.sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "token" }));
    user = { name: requestedName.toLowerCase(), roles: [] };
    loginResult = { ticket: "game-ticket" };
    window.location.href = "http://localhost:8080/skat/?portal-login=1";
    skat.renderInit();
    const lastLogin = requests.filter(request => request.url === "/api/skat/login").at(-1);
    assert.equal(JSON.parse(lastLogin.init.body), requestedName);
    assert.equal(lastLogin.init.headers.token, "token");
    assert.equal(window.sessionStorage.getItem("skatticket"), "game-ticket");
    assert.equal(window.sessionStorage.getItem("skat-portal-login-name"), null);
    assert.equal(window.location.search, "");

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
