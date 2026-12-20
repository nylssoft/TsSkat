import { utils, _T } from './Platform';
import { controls } from './Controls';
import { skatengine } from './SkatEngine.js';
import { matchesPortalUsername, portalLoginMessage } from './PortalLogin';
import { gameModeMessage } from './GameMode';
import 'bootstrap/dist/css/bootstrap.min.css';
import './Game.css';

const assets = import.meta.glob('./assets/**/*.{gif,png}', { eager: true, query: '?url', import: 'default' });
const asset = (path) => assets[`./assets/${path}`];
const gameUrl = (parameters = {}) => {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams(parameters).toString();
    url.hash = '';
    return url.pathname + url.search;
};

export const skat = (() => {

    "use strict";

    // UI elements

    let inputUsername;
    let divMain;
    let checkBoxOuvert;
    let checkBoxHand;
    let checkBoxSchneider;
    let checkBoxSchwarz;
    let divLayoutLeft;

    // state

    let embedded;

    let ticket;
    let model;
    let pollStateEnabled = false;
    let showLastStitch = false;
    let giveUpClicked = false;
    let speedUpClicked = false;
    let logoutClicked = false;
    let letsStartClicked = false;
    let specialSortOption = true;
    let multiplayerSelected = false;
    let optionsOpen;
    let optionsRound;
    let optionsPlaying;
    let showReservations = false;
    let showResultInWindow = false;
    let currentSkatResultId;

    let imgHeight = 140;
    let imgWidth = 90;

    let currentUser;
    let loginError;
    let suppressSavedTicket = false;
    let photos = {};
    let guestMode = false;
    let reservations;

    let helpDiv;

    let computerGame = false;
    let computerInternalState;
    let computerActionCount = 0;
    let computerContractPlayer;
    let computerSkatPickedUp = false;
    let computerContractFinalized = false;

    // helper

    const handleError = (errMsg) => {
        console.error(_T(errMsg));
        let error = document.getElementById("skat-api-error");
        if (!error) {
            error = controls.create(document.body, "p", "text-warning mt-3");
            error.id = "skat-api-error";
            error.setAttribute("role", "alert");
        }
        error.textContent = _T(errMsg);
        utils.remove_session_storage("skatstate");
        enablePollState();
    };

    const clearTicket = () => {
        ticket = undefined;
        utils.remove_session_storage("skatticket");
        utils.remove_local_storage("skatticket");
    };

    const setTicket = (t) => {
        ticket = t;
        utils.set_session_storage("skatticket", t);
        utils.set_local_storage("skatticket", t);
    };

    const getTicket = () => {
        let t = utils.get_session_storage("skatticket");
        if (!t) {
            t = utils.get_local_storage("skatticket");
        }
        return t;
    };

    const getState = () => {
        return utils.get_session_storage("skatstate");
    };

    const setState = (state) => {
        utils.set_session_storage("skatstate", state);
    };

    const enablePollState = () => {
        if (!pollStateEnabled && !computerGame) {
            if (utils.is_debug()) utils.debug("POLL STATE ENABLED.");
            pollStateEnabled = true;
        }
    };

    const disablePollState = () => {
        if (pollStateEnabled) {
            if (utils.is_debug()) utils.debug("POLL STATE DISABLED.");
            pollStateEnabled = false;
        }
    };

    const translateLabels = (labels) => {
        let txt = "";
        if (labels && labels.length > 0) {
            labels.forEach((label) => {
                if (txt.length > 0) {
                    txt += " ";
                }
                txt += _T(label);
            });
        }
        return txt;
    };

    const getCardImage = (card) => {
        let str = card.orderNumber.toString();
        if (str.length == 1) {
            str = "0" + str;
        }
        return asset(`skat/${str}.gif`);
    };

    const getCardDescription = (card) => {
        return _T(`TEXT_${card.color.toUpperCase()}`) + " " + _T(`TEXT_${card.value.toUpperCase()}`);
    };

    const isOuvert = () => {
        return model &&
            model.skatTable &&
            model.skatTable.gameStarted &&
            !model.skatTable.gameEnded &&
            model.skatTable.gamePlayer &&
            (!model.skatTable.player || model.skatTable.player && model.skatTable.gamePlayer.name != model.skatTable.player.name) &&
            (model.skatTable.gamePlayer.game.option.ouvert || model.skatTable.isSpeedUp);
    };

    const getColors = (cards) => {
        let ret = [];
        cards.forEach(c => {
            if (!ret.includes(c.color)) {
                ret.push(c.color);
            }
        });
        return ret;
    };

    const getColorType = (color) => {
        if (color == "Hearts" || color == "Diamonds") return "Red";
        return "Black";
    };

    const getColoredCards = (color, cards) => {
        let ret = [];
        cards.forEach((card) => {
            if (card.color == color) {
                ret.push(card);
            }
        });
        return ret;
    };

    const sortColors = (guess, colors, trumpColor) => {
        let idx = 0;
        if (colors.length == 0) return guess;
        while (idx < colors.length) {
            let c = colors[idx];
            if (!guess.includes(c) &&
                (guess.length == 0 && (!trumpColor || getColorType(trumpColor) != getColorType(c)) ||
                    guess.length > 0 && getColorType(guess[guess.length - 1]) != getColorType(c))) {
                let newguess = guess.slice();
                newguess.push(c);
                let restcolors = colors.slice(0, idx);
                restcolors = restcolors.concat(colors.slice(idx + 1));
                let ret = sortColors(newguess, restcolors);
                if (ret) return ret;
            }
            idx++;
        }
        return undefined;
    };

    const findFirstNonTrump = (game, cards) => {
        for (let idx = 0; idx < cards.length; idx++) {
            if (!skatengine.isTrump(game, cards[idx])) {
                return idx;
            }
        }
        return -1;
    };

    const sortCards = (game, cards) => {
        if (cards.length <= 2) return cards;
        let idx = findFirstNonTrump(game, cards);
        if (idx < 0) return cards;
        let trumpCards = cards.slice(0, idx);
        let nonTrumpCards = cards.slice(idx);
        let colors = getColors(nonTrumpCards);
        let trumpColor;
        if (game.type == "Color" &&
            trumpCards.length > 0 &&
            trumpCards[trumpCards.length - 1].value != "Jack") {
            trumpColor = game.color;
        }
        let sortedColors = sortColors([], colors, trumpColor);
        if (sortedColors) {
            let sortedCards = [];
            if (trumpCards && trumpCards.length > 0) {
                sortedCards = trumpCards;
            }
            sortedColors.forEach((color) => {
                let coloredCards = getColoredCards(color, nonTrumpCards);
                sortedCards = sortedCards.concat(coloredCards);
            });
            return sortedCards;
        }
        return cards;
    };

    const getPlayerName = () => {
        if (model && model.skatTable) {
            if (model.skatTable.player) {
                return model.skatTable.player.name;
            }
            if (model.skatTable.inactivePlayer) {
                return model.skatTable.inactivePlayer.name;
            }
        }
        return "";
    };

    const isPlaying = (user) => {
        if (model && model.skatTable) {
            if (!model.skatTable.inactivePlayer || user.name != model.skatTable.inactivePlayer.name) {
                return true;
            }
        }
        return false;
    };

    const getFreeReservationTimes = (d) => {
        let today = new Date();
        let freeTimes = {};
        let availableHours = new Set([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
        let is_today = today.getFullYear() == d.getFullYear() &&
            today.getMonth() == d.getMonth() &&
            today.getDate() == d.getDate();
        if (is_today) {
            availableHours.forEach(h => {
                if (h < today.getHours()) {
                    availableHours.delete(h);
                }
            });
        }
        reservations.forEach(r => {
            const rd = new Date(r.reservedUtc);
            if (rd.getFullYear() == d.getFullYear() &&
                rd.getMonth() == d.getMonth() &&
                rd.getDate() == d.getDate()) {
                let hour = rd.getHours();
                let duration = (r.duration / 60) - 1;
                while (duration >= 0) {
                    availableHours.delete(hour + duration);
                    duration--;
                }
            }
        });
        availableHours.forEach(h => {
            for (let d = 0; d <= 3; d++) {
                if (availableHours.has(h + d)) {
                    let l = freeTimes[h];
                    if (!l) {
                        l = [];
                    }
                    l.push(d + 1);
                    freeTimes[h] = l;
                }
                else {
                    break;
                }
            }
        });
        return freeTimes;
    };

    const getCurrentUsername = () => currentUser ? currentUser.name : _T("TEXT_YOU");

    // rendering

    const createTable = (parent) => {
        const container = controls.createDiv(parent, "table-responsive");
        return controls.create(container, "table", "table table-striped table-bordered align-middle caption-top");
    };

    const createDialog = (title, onClose) => {
        const dialog = controls.create(document.body, "dialog", "col-11 col-md-8 col-lg-6 border-0 rounded p-3 bg-body text-body");
        dialog.setAttribute("aria-label", title);
        dialog.addEventListener("cancel", event => {
            event.preventDefault();
            onClose();
        });
        dialog.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            }
        });
        const header = controls.createDiv(dialog, "d-flex align-items-center justify-content-between gap-2 mb-3");
        controls.create(header, "h2", "h5 mb-0", title);
        const close = controls.createButton(header, _T("BUTTON_BACK"), onClose, undefined, "btn btn-outline-secondary");
        close.setAttribute("aria-label", _T("BUTTON_BACK"));
        dialog.showModal();
        return dialog;
    };

    const draw = () => {
        window.requestAnimationFrame(draw);
        if (computerGame && computerActionCount > 0) {
            computerActionCount -= 1;
            if (computerActionCount == 0) {
                onComputerAction();
            }
        }
    };

    const renderTableFull = (parent, ignoreToken) => {
        if (ignoreToken || !currentUser || loginError) {
            controls.create(parent, "p", undefined, _T("INFO_TABLE_FULL"));
            controls.createButton(parent, _T("BUTTON_GUEST_VIEW"), () => window.open(gameUrl({ guest: "" }), "_blank"));
            setActive(false);
        }
        else {
            let divParent = controls.createDiv(parent);
            model.allUsers.forEach((skatuser) => {
                if (skatuser.name == currentUser.name) {
                    utils.set_window_location(gameUrl({ login: currentUser.name }));
                    return;
                }
            });
            renderTableFull(divParent, true);
        }
    };

    const renderUserList = (parent, showPlayers = true) => {
        if (!embedded) {
            let title = currentUser ? `${currentUser.name} - ${_T("HEADER_SKAT")}` : _T("HEADER_SKAT");
            const header = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2 mb-3");
            controls.create(header, "h1", "h4 mb-0 me-auto text-break", title);
            controls.createImageButton(header, _T("BUTTON_HELP"), () => onUpdateHelp(true), asset("buttons/help.png"), 24);
            const token = utils.get_authentication_token();
            if (token) {
                controls.createImageButton(header, _T("BUTTON_GAME_RESULTS"), () => dispatchShowResults(), asset("buttons/games-card_game.png"), 32);
            }
            if (currentUser && currentUser.photo) {
                controls.createImg(header, "rounded-circle", 32, 32, currentUser.photo, _T("BUTTON_PROFILE"));
            }
        }
        let divInfoImages = controls.createDiv(parent, "d-flex flex-wrap gap-1 mb-3");
        controls.createImg(divInfoImages, "playing-card", imgWidth, imgHeight, asset("skat/28.gif"), `${_T("TEXT_CLUBS")} ${_T("TEXT_JACK")}`);
        controls.createImg(divInfoImages, "playing-card", imgWidth, imgHeight, asset("skat/20.gif"), `${_T("TEXT_SPADES")} ${_T("TEXT_JACK")}`);
        controls.createImg(divInfoImages, "playing-card", imgWidth, imgHeight, asset("skat/12.gif"), `${_T("TEXT_HEARTS")} ${_T("TEXT_JACK")}`);
        controls.createImg(divInfoImages, "playing-card", imgWidth, imgHeight, asset("skat/04.gif"), `${_T("TEXT_DIAMONDS")} ${_T("TEXT_JACK")}`);
        if (showPlayers && model.allUsers.length > 0) {
            controls.create(parent, "p", undefined, _T("INFO_PLAYERS_AT_TABLE"));
            let ul = controls.create(parent, "ul", "list-unstyled");
            let idx = 1;
            model.allUsers.forEach((user) => {
                let li = controls.create(ul, "li", "d-flex align-items-center gap-2 mb-2 text-break");
                let img = controls.createImg(li, "rounded-circle", 45, 45, undefined, user.name);
                let photo = photos[user.name.toLowerCase()];
                if (!photo) {
                    photo = asset(`skat/profiles/default${idx}.png`) || asset("skat/profiles/default1.png");
                    photos[user.name.toLowerCase()] = photo;
                    img.src = photo;
                    utils.fetch_photo(user.name,
                        (p) => {
                            if (utils.is_debug()) utils.debug(`PHOTO RETRIEVED: ${p}.`);
                            if (p) {
                                photos[user.name.toLowerCase()] = p;
                                img.src = p;
                            }
                        },
                        (errMsg) => console.error(_T(errMsg)));
                }
                else {
                    img.src = photo;
                }
                controls.create(li, "span", undefined, user.name);
                idx++;
            });
        }
    };

    const renderReservations = (parent) => {
        if (!showReservations || !reservations) return;
        let divReservations = createDialog(_T("INFO_TABLE_RESERVATIONS"), () => {
            showReservations = false;
            render();
        });
        let divPage = controls.createDiv(divReservations);
        let divHeader = controls.createDiv(divPage, "d-flex flex-wrap align-items-center gap-2 mb-3");
        divHeader.textContent = _T("INFO_TABLE_RESERVATIONS");
        if (currentUser) {
            controls.createImageButton(divHeader, _T("BUTTON_ADD_RESERVATION"), () => btnReserve_click(divPage), asset("buttons/list-add-4.png"), 32);
        }
        reservations.forEach(r => {
            let dd = new Date(r.reservedUtc);
            let daystr = utils.format_date(dd, { "month": "numeric", "day": "numeric" });
            let h = dd.getHours() + r.duration / 60;
            let txt = `${daystr} ${dd.getHours()}-${h} ${r.players.join(", ")}`;
            let divReservation = controls.create(divPage, "p", undefined, txt);
            if (currentUser && (currentUser.name == r.reservedBy || currentUser.roles.includes("skatadmin"))) {
                controls.createImageButton(divReservation, _T("BUTTON_CANCEL_RESERVATION"), () => {
                    const reservationId = r.id;
                    let token = utils.get_authentication_token();
                    disablePollState();
                    utils.fetch_api_call("/api/skat/reservation",
                        {
                            method: "DELETE",
                            headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                            body: JSON.stringify(reservationId)
                        },
                        () => {
                            if (utils.is_debug()) utils.debug("RESERVATION DELETED.");
                            btnShowReservations_click();
                        },
                        handleError);
                }, asset("buttons/list-remove-4.png"), 32);
            }
        });
        controls.createButton(divPage, _T("BUTTON_OK"), () => {
            showReservations = false;
            render();
        });
    };

    const renderCalendar = (parent, month, year) => {
        controls.removeAllChildren(parent);
        let today = new Date();
        let date = new Date(year, month);
        let firstDay = (date.getDay() + 6) % 7;
        let daysInMonth = 32 - new Date(year, month, 32).getDate();
        let table = createTable(parent);
        let caption = controls.create(table, "caption");
        controls.createSpan(caption, undefined, utils.format_date(date, { year: "numeric", month: "long" }));
        if (today.getMonth() < month) {
            controls.createImageButton(caption, _T("BUTTON_PREV_MONTH"),
                () => btnPreviousMonth_click(parent, year, month),
                asset("buttons/arrow-left-2.png"), 16);
        }
        if (today.getMonth() == month) {
            controls.createImageButton(caption, _T("BUTTON_NEXT_MONTH"),
                () => btnNextMonth_click(parent, year, month),
                asset("buttons/arrow-right-2.png"), 16);
        }
        let theader = controls.create(table, "thead");
        let tr = controls.create(theader, "tr");
        let th = controls.create(tr, "th", undefined, _T("COLUMN_MON"));
        th.title = _T("TEXT_MONDAY");
        th = controls.create(tr, "th", undefined, _T("COLUMN_TUE"));
        th.title = _T("TEXT_TUESDAY");
        th = controls.create(tr, "th", undefined, _T("COLUMN_WED"));
        th.title = _T("TEXT_WEDNESDAY");
        th = controls.create(tr, "th", undefined, _T("COLUMN_THU"));
        th.title = _T("TEXT_THURSDAY");
        th = controls.create(tr, "th", undefined, _T("COLUMN_FRI"));
        th.title = _T("TEXT_FRIDAY");
        th = controls.create(tr, "th", undefined, _T("COLUMN_SAT"));
        th.title = _T("TEXT_SATURDAY");
        th = controls.create(tr, "th", undefined, _T("COLUMN_SON"));
        th.title = _T("TEXT_SUNDAY");
        let tbody = controls.create(table, "tbody");
        let day = 1;
        for (let i = 0; i < 6; i++) {
            let tr = controls.create(tbody, "tr");
            for (let j = 0; j < 7; j++) {
                if (i === 0 && j < firstDay) {
                    controls.create(tr, "td");
                }
                else if (day > daysInMonth) {
                    controls.create(tr, "td", undefined, "\u00A0");
                }
                else {
                    let isToday = day == today.getDate() && year == today.getFullYear() && month == today.getMonth();
                    let td = controls.create(tr, "td");
                    let msg = `${day}`;
                    if (isToday) {
                        msg += "*";
                    }
                    if (month == today.getMonth() && day < today.getDate()) {
                        controls.createSpan(td, undefined, msg);
                    }
                    else {
                        let d = day;
                        /* jshint -W083 */
                        controls.createA(td, undefined, "#open", msg, () => renderAddReservation(parent, d, month, year));
                        /* jshint +W083 */
                    }
                    day++;
                }
            }
        }
        controls.createButton(parent, _T("BUTTON_BACK"), () => render());
    };

    const renderAddReservation = (parent, day, month, year) => {
        controls.removeAllChildren(parent);
        let dd = new Date(Date.UTC(year, month, day));
        let dt = utils.format_date(dd, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
        let captionDiv = controls.createDiv(parent, "mb-3 fw-semibold");
        captionDiv.textContent = `${dt}`;
        let freeTimes = getFreeReservationTimes(dd);
        let options = [];
        Object.keys(freeTimes).forEach(h => {
            options.push({ name: _T("OPTION_TIME_1", h), value: `${h}` });
        });
        let timeDiv = controls.createDiv(parent);
        let timeLabel = controls.createLabel(timeDiv, "form-label", _T("LABEL_TIME"));
        timeLabel.htmlFor = "reservation-hour-id";
        let selectHour = controls.createSelect(timeDiv, "reservation-hour-id", "form-select mb-3", options);
        selectHour.value = undefined;
        let durationDiv = controls.createDiv(parent);
        let durationLabel = controls.createLabel(durationDiv, "form-label", _T("LABEL_DURATION"));
        durationLabel.htmlFor = "reservation-duration-id";
        let selectDuration = controls.createSelect(durationDiv, "reservation-duration-id", "form-select mb-3", []);
        selectHour.addEventListener("change", (elem) => {
            controls.removeAllChildren(selectDuration);
            let durations = freeTimes[elem.target.value];
            if (durations) {
                let option;
                durations.forEach(duration => {
                    let txt = duration > 1 ? _T("OPTION_HOURS_1", duration) : _T("OPTION_HOUR_1", duration);
                    option = controls.create(selectDuration, "option", undefined, txt);
                    option.setAttribute("value", `${duration}`);
                });
                if (option) {
                    option.setAttribute("selected", "true");
                }
            }
        });
        for (let playerIdx = 1; playerIdx <= 4; playerIdx++) {
            let playerDiv = controls.createDiv(parent);
            let playerLabel = controls.createLabel(playerDiv, "form-label", _T("LABEL_PLAYER_1", playerIdx));
            playerLabel.htmlFor = `reservation-player${playerIdx}-id`;
            let playerInput = controls.createInputField(playerDiv, _T("TEXT_PLAYER_1", playerIdx), undefined, "form-control mb-3", 20, 32);
            playerInput.id = `reservation-player${playerIdx}-id`;
            if (playerIdx == 1) {
                playerInput.value = currentUser.name;
                playerInput.disabled = true;
            }
        }
        controls.createButton(parent, _T("BUTTON_RESERVE"), () => {
            let token = utils.get_authentication_token();
            let r = {};
            let hour = document.getElementById("reservation-hour-id").value;
            let reservedUtc = new Date(year, month, day, hour);
            r.reservedUtc = reservedUtc;
            r.duration = document.getElementById("reservation-duration-id").value * 60;
            r.players = [];
            for (let idx = 1; idx <= 4; idx++) {
                let val = document.getElementById(`reservation-player${idx}-id`).value;
                if (val && val.length > 0) {
                    r.players.push(val);
                }
            }
            disablePollState();
            utils.fetch_api_call("/api/skat/reservation",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                    body: JSON.stringify(r)
                },
                () => {
                    if (utils.is_debug()) utils.debug("RESERVATION ADDED.");
                    btnShowReservations_click();
                },
                (errMsg) => {
                    document.getElementById("reserve-error-id").textContent = _T(errMsg);
                    enablePollState();
                });
        });
        controls.createButton(parent, _T("BUTTON_BACK"), () => renderCalendar(parent, month, year));
        const error = controls.createDiv(parent, "text-warning mt-3");
        error.id = "reserve-error-id";
        error.setAttribute("role", "alert");
    };

    const setActive = (isActive) => {
        if (embedded) return;
        document.body.className = `bg-success ${isActive ? "bg-opacity-75" : "bg-opacity-25"} text-body p-2 p-md-3`;
    };

    const renderLogin = (parent) => {
        setActive(true);
        if (!currentUser) {
            controls.create(parent, "p", undefined, _T("INFO_YOU_CAN_PLAY"));
            const login = controls.createDiv(parent, "row g-2 align-items-end mb-3");
            const field = controls.createDiv(login, "col-12 col-sm-6 col-lg-4");
            let label = controls.createLabel(field, "form-label", _T("LABEL_NAME"));
            label.htmlFor = "username-id";
            inputUsername = controls.createInputField(field, _T("TEXT_NAME"), btnLogin_click, "form-control", 20, 32);
            inputUsername.placeholder = _T("TEXT_NAME");
            inputUsername.id = "username-id";
            if (!utils.is_mobile()) {
                inputUsername.focus();
            }
            controls.createButton(controls.createDiv(login, "col-12 col-sm-auto"), _T("BUTTON_LOGIN"), btnLogin_click);
        }
        else {
            let parentdiv = controls.createDiv(parent);
            controls.create(parentdiv, "p", undefined, _T("INFO_YOU_CAN_PLAY_1", currentUser.name));
            inputUsername = controls.createInputField(parentdiv, _T("TEXT_NAME"), btnLogin_click, "d-none", 20, 32);
            inputUsername.value = currentUser.name;
            controls.createButton(parentdiv, _T("BUTTON_PLAY_WITH"), btnLogin_click);
        }
    };

    const renderGameModes = (parent) => {
        setActive(true);
        controls.create(parent, "h2", "h5 mb-3", gameModeMessage("choose", utils.get_locale()));
        const row = controls.createDiv(parent, "row g-3 mb-3");
        for (const mode of ["computer", "multiplayer"]) {
            const column = controls.createDiv(row, "col-12 col-md-6");
            const card = controls.createDiv(column, "card h-100");
            const body = controls.createDiv(card, "card-body d-flex flex-column");
            const title = mode === "computer" ? _T("BUTTON_COMPUTER_GAME") : gameModeMessage("multiplayer", utils.get_locale());
            controls.create(body, "h3", "card-title h5", title);
            controls.create(body, "p", "card-text", gameModeMessage(
                mode === "computer" ? "computerDescription" : "multiplayerDescription", utils.get_locale()));
            const button = controls.createButton(body, title, () => {
                loginError = undefined;
                if (mode === "computer") onStartComputerGame();
                else {
                    multiplayerSelected = true;
                    render();
                }
            }, undefined, "btn btn-primary mt-auto align-self-start");
            button.id = `skat-mode-${mode}`;
        }
    };

    const renderWaitForUsers = (parent) => {
        controls.create(parent, "p", "text-body-secondary", _T("INFO_WAIT_FOR_ALL"));
        setActive(false);
    };

    const renderStartGame = (parent) => {
        if (model.allUsers.length < 4) {
            controls.create(parent, "p", undefined, _T("INFO_WAIT_FOR_4_PLAYERS"));
        }
        else {
            controls.create(parent, "p", undefined, _T("INFO_ALL_LOGGED_IN_START_GAME"));
        }
        controls.createButton(parent, _T("BUTTON_START_GAME"), btnStartGame_click);
        setActive(true);
    };

    const renderCards = (parent, cards, show, action, addspace) => {
        let cnt = 0;
        const row = controls.createDiv(parent, "d-flex flex-wrap align-items-start gap-1");
        let container = row;
        cards.forEach(card => {
            if (addspace && (cnt % 3 == 0)) {
                container = controls.createDiv(row, "d-flex gap-1 me-2 mb-2");
            }
            let gif = show ? getCardImage(card) : asset("skat/back.gif");
            let cardParent = container;
            if (show && action) {
                cardParent = controls.createButton(container, "", () => action(card), undefined, "btn p-0 border-0 bg-transparent");
                cardParent.title = getCardDescription(card);
                cardParent.setAttribute("aria-label", getCardDescription(card));
            }
            let img = controls.createImg(cardParent, "playing-card", imgWidth, imgHeight, `${gif}`);
            if (show) {
                img.title = getCardDescription(card);
                img.alt = img.title;
            }
            else {
                img.title = _T("TEXT_SKAT");
                img.alt = img.title;
            }
            cnt++;
        });
    };

    const renderStitch = (parent) => {
        if (!model.skatTable.gameStarted) {
            renderSkat(parent);
        }
        else {
            if (showLastStitch) {
                renderLastStitch(parent);
            }
            else {
                if (model.skatTable.stitch.length == 0) {
                    if (!model.skatTable.gameEnded) {
                        controls.createImg(parent, "playing-card", imgWidth, imgHeight, asset("skat/empty.png"), undefined, _T("TEXT_PLACEHOLDER"));
                    }
                }
                else {
                    renderCards(parent, model.skatTable.stitch, true, btnStitchCard_click);
                }
            }
        }
    };

    const renderLastStitch = (parent) => {
        if (!model.skatTable.gameStarted || !model.skatTable.lastStitch || !showLastStitch) return;
        if (model.skatTable.lastStitch.length > 0) {
            renderCards(parent, model.skatTable.lastStitch, true, btnLastStitchCard_click);
        }
    };

    const renderSkat = (parent) => {
        if (model.skatTable.gameStarted) return;
        if (!model.skatTable.canPickupSkat) {
            renderCards(parent, [1, 1], false);
        }
        else {
            if (model.skatTable.skat.length == 0) {
                if (!model.skatTable.gameEnded) {
                    controls.createImg(parent, "playing-card", imgWidth, imgHeight, asset("skat/empty.png"), undefined, _T("TEXT_PLACEHOLDER"));
                }
            }
            else {
                renderCards(parent, model.skatTable.skat, true, btnSkatCard_click);
            }
        }
    };

    const renderOuvertOrScoreCards = (parent) => {
        if (isOuvert()) {
            renderCards(parent, model.skatTable.ouvert, true);
        }
        else if (model.skatTable.gameEnded) {
            renderCards(parent, model.skatTable.stitches, true, undefined, true);
        }
    };

    const renderViewCards = (parent) => {
        let viewCards;
        if (specialSortOption && model.skatTable.player && model.skatTable.player.game) {
            viewCards = sortCards(model.skatTable.player.game, model.skatTable.cards);
        }
        else {
            viewCards = model.skatTable.cards;
        }
        renderCards(parent, viewCards, true, btnPlayerCard_click);
    };

    const renderActions = (parent) => {
        const actionsParent = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2");
        let active = false;
        if (showLastStitch) {
            controls.createButton(actionsParent, _T("BUTTON_BACK_LAST_STITCH"), btnLastStitchCard_click, "StopViewLastStitch");
        }
        else if (giveUpClicked) {
            controls.create(actionsParent, "span", "w-100", _T("INFO_REALLY_GIVE_UP"));
            const yesNoParent = actionsParent;
            controls.createButton(yesNoParent, _T("BUTTON_YES"), btnGiveUp_click, "GiveUpYes");
            controls.createButton(yesNoParent, _T("BUTTON_NO"), btnGiveUp_click, "GiveUpNo");
            active = true;
        }
        else if (speedUpClicked) {
            controls.create(actionsParent, "span", "w-100", _T("INFO_REALLY_SPEED_UP"));
            const speedUpParent = actionsParent;
            controls.createButton(speedUpParent, _T("BUTTON_YES"), btnSpeedUp_click, "SpeedUpYes");
            controls.createButton(speedUpParent, _T("BUTTON_NO"), btnSpeedUp_click, "SpeedUpNo");
            active = true;
        }
        else if (logoutClicked) {
            controls.create(actionsParent, "span", "w-100", _T("INFO_REALLY_LEAVE_TABLE"));
            const logoutParent = actionsParent;
            controls.createButton(logoutParent, _T("BUTTON_YES"), btnLogout_click, "LogoutYes");
            controls.createButton(logoutParent, _T("BUTTON_NO"), btnLogout_click, "LogoutNo");
            active = true;
        }
        else if (letsStartClicked && model.skatTable.player) {
            const txt = translateLabels(model.skatTable.player.game.descriptionLabels);
            controls.create(actionsParent, "span", "w-100", _T("INFO_REALLY_PLAY_1", txt));
            const confirmParent = actionsParent;
            controls.createButton(confirmParent, _T("BUTTON_YES"), btnLetsStart_click, "LetsStartYes");
            controls.createButton(confirmParent, _T("BUTTON_NO"), btnLetsStart_click, "LetsStartNo");
            active = true;
        }
        else {
            if (model.skatTable.canStartNewGame && model.currentUser) {
                if (!model.currentUser.startGameConfirmed || computerGame) {
                    if (computerGame) {
                        controls.createButton(actionsParent, _T("BUTTON_NEW_GAME"), btnStartGame_click, "StartGame");
                    }
                    else if (model.skatTable.player) {
                        controls.createButton(actionsParent, _T("BUTTON_OK"), btnConfirmStartGame_click, "ConfirmStartGame");
                    }
                    controls.createButton(actionsParent, _T("BUTTON_GAME_HISTORY"), () => onShowGameHistory());
                    controls.createButton(actionsParent, _T("BUTTON_RESULT_TABLE"), () => dispatchShowResult());
                    active = true;
                }
                else if (model.skatTable.player) {
                    let wait = false;
                    model.allUsers.forEach((user) => {
                        if (isPlaying(user) && !user.startGameConfirmed) {
                            wait = true;
                        }
                    });
                    if (!wait) {
                        controls.createButton(actionsParent, _T("BUTTON_NEW_GAME"), btnStartGame_click, "StartGame");
                        active = true;
                    }
                    else {
                        controls.create(actionsParent, "p", undefined, _T("INFO_WAIT_CONFIRMATION_OTHER"));
                        controls.createButton(actionsParent, _T("BUTTON_CANCEL"), btnCancelConfirmStartGame_click, "CancelConfirmStartGame");
                        setActive(false);
                    }
                }
            }
            if (!model.skatTable.isSpeedUp) {
                if (model.skatTable.canCollectStitch) {
                    controls.createButton(actionsParent, _T("BUTTON_COLLECT_STITCH"), btnStitchCard_click, "CollectStitch");
                    active = true;
                }
                if (model.skatTable.canViewLastStitch) {
                    controls.createButton(actionsParent, _T("BUTTON_VIEW_LAST_STITCH"), btnLastStitchCard_click, "ViewLastStitch");
                }
                if (model.skatTable.canGiveUp && !computerGame) {
                    controls.createButton(actionsParent, _T("BUTTON_GIVE_UP"), btnGiveUp_click, "GiveUpQuestion");
                }
                if (model.skatTable.canSpeedUp && !computerGame) {
                    controls.createButton(actionsParent, _T("BUTTON_SPEED_UP"), btnSpeedUp_click, "SpeedUp");
                }
            }
            else {
                if (model.skatTable.canConfirmSpeedUp) {
                    controls.createButton(actionsParent, _T("BUTTON_CONFIRM_SPEED_UP"), btnSpeedUpConfirm_click, "ConfirmSpeedUp");
                    controls.createButton(actionsParent, _T("BUTTON_CONTINUE_PLAY"), btnContinuePlay_click, "ContinuePlay");
                    active = true;
                }
                else {
                    controls.create(actionsParent, "p", undefined, _T("INFO_WAIT_CONFIRM_SPEED_UP"));
                    controls.createButton(actionsParent, _T("BUTTON_CANCEL"), btnCancelSpeedUpConfirm_click, "CancelConfirmSpeedup");
                }
            }
            model.skatTable.actions.forEach((action) => {
                controls.createButton(actionsParent, _T(action.descriptionLabel), btnAction_click, action.name);
                active = true;
            });
        }
        if (active) {
            setActive(true);
        }
    };

    const renderSpecialSort = (parent) => {
        if (model.skatTable.player && model.skatTable.cards.length > 2) {
            controls.createCheckbox(parent, "sortoption", "Sort", _T("OPTION_SORT_ALTERNATING_COLORS"), specialSortOption, btnSpecialSortOption_click, false);
        }
    };

    const renderGame = (parent) => {
        if (!model.skatTable.player || !model.skatTable.player.game) return;
        let game = model.skatTable.player.game;
        let gameStarted = model.skatTable.gameStarted;
        const gridClass = "row row-cols-2 row-cols-sm-3 row-cols-lg-6 g-2";
        const divGameType = controls.createDiv(parent, `${gridClass} mb-2`);
        ["Grand", "Null", "Clubs", "Spades", "Hearts", "Diamonds"].forEach((value, index) => {
            const column = controls.createDiv(divGameType, "col");
            const checked = game.type == value || game.type == "Color" && game.color == value;
            controls.createRadiobutton(column, `r${index + 1}`, "gametype", value, _T(`TEXT_${value.toUpperCase()}`),
                checked, btnGameType_click, gameStarted, "form-check mb-0");
        });
        const divGameOption = controls.createDiv(parent, gridClass);
        const optionColumn = () => controls.createDiv(divGameOption, "col");
        checkBoxOuvert = controls.createCheckbox(optionColumn(), "c1", "Ouvert", _T("TEXT_OUVERT"), game.option.ouvert, btnGameOption_click, !model.skatTable.canSetOuvert, "form-check mb-0");
        checkBoxHand = controls.createCheckbox(optionColumn(), "c2", "Hand", _T("TEXT_HAND"), game.option.hand, btnGameOption_click, !model.skatTable.canSetHand, "form-check mb-0");
        checkBoxSchneider = controls.createCheckbox(optionColumn(), "c3", "Schneider", _T("TEXT_SCHNEIDER"), game.option.schneider, btnGameOption_click, !model.skatTable.canSetSchneider, "form-check mb-0");
        checkBoxSchwarz = controls.createCheckbox(optionColumn(), "c4", "Schwarz", _T("TEXT_SCHWARZ"), game.option.schwarz, btnGameOption_click, !model.skatTable.canSetSchwarz, "form-check mb-0");
    };

    const renderOptions = (parent) => {
        const table = model.skatTable;
        if (!table.player || (!table.player.game && table.cards.length <= 2)) return;
        const playing = !!table.gameStarted;
        if (optionsOpen === undefined || optionsRound !== table.gameCounter) {
            optionsOpen = !playing;
        }
        else if (playing && !optionsPlaying) {
            optionsOpen = false;
        }
        optionsRound = table.gameCounter;
        optionsPlaying = playing;

        const accordion = controls.createDiv(parent, "accordion mb-2 mb-md-3");
        const item = controls.createDiv(accordion, "accordion-item");
        const header = controls.create(item, "h2", "accordion-header");
        const game = table.gameStarted ? table.gamePlayer?.game : table.player.game;
        const labels = [_T("LABEL_OPTIONS").replace(/:\s*$/, "")];
        if (game) {
            labels.push(_T(`TEXT_${(game.type === "Color" ? game.color : game.type).toUpperCase()}`));
            for (const option of ["hand", "ouvert", "schneider", "schwarz"]) {
                if (game.option[option]) labels.push(_T(`TEXT_${option.toUpperCase()}`));
            }
        }
        const toggle = controls.createButton(header, labels.join(" · "), undefined, undefined,
            `accordion-button py-2 text-break${optionsOpen ? "" : " collapsed"}`);
        toggle.id = "skat-options-toggle";
        toggle.setAttribute("data-bs-toggle", "collapse");
        toggle.setAttribute("data-bs-target", "#skat-options");
        toggle.setAttribute("aria-controls", "skat-options");
        toggle.setAttribute("aria-expanded", String(optionsOpen));
        const panel = controls.createDiv(item, `accordion-collapse collapse${optionsOpen ? " show" : ""}`);
        panel.id = "skat-options";
        panel.setAttribute("aria-labelledby", toggle.id);
        panel.addEventListener("show.bs.collapse", () => { optionsOpen = true; });
        panel.addEventListener("hide.bs.collapse", () => { optionsOpen = false; });
        const body = controls.createDiv(panel, "accordion-body p-2");
        if (!playing && table.player.tooltipLabels?.length > 0) {
            controls.create(body, "p", "text-body-secondary mb-2", translateLabels(table.player.tooltipLabels));
        }
        renderGame(body);
        const sort = controls.createDiv(body, table.player.game ? "mt-2" : undefined);
        renderSpecialSort(sort);
    };

    const renderHeader = (parent) => {
        controls.create(parent, "p", "mb-1 mb-md-2", translateLabels(model.skatTable.messageLabels));
    };

    const renderSummaryPlayer = (elem, player) => {
        elem.textContent = player.name;
        if (model.skatTable.currentPlayer &&
            model.skatTable.currentPlayer.name == player.name) {
            elem.className += " border border-warning text-warning";
            elem.setAttribute("aria-current", "true");
        }
        {
            let img = controls.createImg(elem, "rounded-circle d-none d-sm-inline", 45, 45, undefined, player.name);
            let photo = photos[player.name.toLowerCase()];
            if (!photo) {
                for (let idx = 0; idx < model.allUsers.length; idx++) {
                    if (model.allUsers[idx].name == player.name) {
                        photo = asset(`skat/profiles/default${idx + 1}.png`) || asset("skat/profiles/default1.png");
                        photos[player.name.toLowerCase()] = photo;
                        img.src = photo;
                        break;
                    }
                }
                utils.fetch_photo(player.name,
                    (p) => {
                        if (utils.is_debug()) utils.debug(`PHOTO RETRIEVED (render summary): ${p}.`);
                        if (p) {
                            photos[player.name.toLowerCase()] = p;
                            img.src = p;
                        }
                    },
                    (errMsg) => console.error(_T(errMsg)));
            }
            else {
                img.src = photo;
            }
        }
        if (!model.skatTable.gamePlayer) {
            if (model.skatTable.bidSaid && player.bidStatus == 0 && model.skatTable.currentBidValue > 0) {
                controls.createSpan(elem, undefined, `${model.skatTable.currentBidValue}?`);
            }
            else if (!model.skatTable.bidSaid && player.bidStatus == 0 && model.skatTable.currentBidValue > 0) {
                controls.createSpan(elem, undefined, `${model.skatTable.currentBidValue}`);
            }
            else if (!model.skatTable.bidSaid && player.bidStatus == 1 && model.skatTable.currentBidValue > 0) {
                controls.createSpan(elem, undefined, _T("TEXT_ACCEPT_BID"));
            }
            else if (player.bidStatus == 2) {
                controls.createSpan(elem, undefined, _T("TEXT_DECLINE_BID"));
            }
        }
    };

    const getSummary = (player) => {
        return _T(player.summaryLabel);
    };

    const renderSummary = (parent, left, right, bottom) => {
        controls.create(parent, "div", "text-warning", _T("INFO_PLAY_1", model.skatTable.gameCounter));
        model.skatTable.players.forEach((p) => {
            let classname = p.name == getPlayerName() ? "text-warning text-break" : "text-break";
            controls.create(parent, "div", classname, getSummary(p));
        });
        if (!model.skatTable.gameEnded) {
            let leftPlayer;
            let middlePlayer;
            let rightPlayer;
            if (!model.skatTable.player) {
                if (model.skatTable.inactivePlayer) {
                    middlePlayer = skatengine.getNextPlayer(model, model.skatTable.inactivePlayer);
                    leftPlayer = skatengine.getNextPlayer(model, middlePlayer);
                }
                else {
                    middlePlayer = model.skatTable.players[0];
                    leftPlayer = model.skatTable.players[1];
                }
            }
            else {
                leftPlayer = skatengine.getNextPlayer(model, model.skatTable.player);
                middlePlayer = model.skatTable.player;
            }
            rightPlayer = skatengine.getNextPlayer(model, leftPlayer);
            renderSummaryPlayer(left, leftPlayer);
            renderSummaryPlayer(right, rightPlayer);
            renderSummaryPlayer(bottom, middlePlayer);
        }
    };

    const renderLogoutAlert = (parent) => {
        if (model && model.currentUser && model.nextReservation && model.nextReservation.players) {
            let nowUtc = new Date();
            let reservedUtc = new Date(model.nextReservation.reservedUtc);
            let elapsed = reservedUtc - nowUtc;
            if (elapsed < 10 * 60 * 1000 &&
                !model.nextReservation.players.includes(model.currentUser.name)) {
                let sec = Math.ceil(elapsed / 1000);
                let names = model.nextReservation.players.join(", ");
                let txt;
                if (sec <= 0) {
                    txt = _T("INFO_TABLE_RESERVED_FOR_1", names);
                }
                else {
                    let val;
                    let unit;
                    if (sec > 60) {
                        val = Math.ceil(sec / 60);
                        unit = (val <= 1) ? _T("TEXT_MINUTE") : _T("TEXT_MINUTES");
                    }
                    else {
                        val = sec;
                        unit = sec <= 1 ? _T("TEXT_SECOND"): _T("TEXT_SECONDS");
                    }
                    txt = _T("INFO_TABLE_RESERVED_IN_1_2_3", val, unit, names);
                }
                controls.createDiv(parent, "alert alert-warning mt-3").textContent = txt;
            }
        }
    };

    const renderFooter = (parent) => {
        let div = controls.createDiv(parent, "d-flex flex-wrap align-items-center gap-2 mt-3");
        controls.create(div, "small", "text-body-secondary", `${_T("HEADER_SKAT")} v${APP_VERSION}`);
        if (embedded) return;
        if (ticket || computerGame) {
            controls.createButton(div, _T("BUTTON_LEAVE_TABLE"), btnLogout_click, "Logout", "btn btn-outline-light btn-sm");
        }
        renderLogoutAlert(parent);
    };

    const renderMainPage = (parent) => {
        let divSummary = controls.createDiv(parent, "d-flex flex-wrap gap-1 gap-md-2 small mb-1 mb-md-2");
        let divHeader = controls.createDiv(parent, "mb-2 text-break");
        let divOuvert = controls.createDiv(parent);
        const table = controls.createDiv(parent, "row g-2 align-items-center mb-2 mb-md-3");
        const playerClass = "d-flex flex-wrap align-items-center justify-content-center gap-2 p-2 rounded text-break";
        let divLeft = controls.createDiv(controls.createDiv(table, "col-6 col-md-3"), playerClass);
        let divRight = controls.createDiv(controls.createDiv(table, "col-6 col-md-3 order-md-2"), playerClass);
        let divCenter = controls.createDiv(table, "col-12 col-md-6 order-md-1");
        let divStitch = controls.createDiv(divCenter, "d-flex flex-wrap justify-content-center mb-2");
        let divBottom = controls.createDiv(divCenter, playerClass);
        let divCards = controls.createDiv(parent, "mb-2 mb-md-3");
        let divActions = controls.createDiv(parent, "mb-2 mb-md-3");
        let divOptions = controls.createDiv(parent);
        let divCopyright = controls.createDiv(parent);
        if (model.skatTable.player) {
            if (model.skatTable.currentPlayer &&
                model.skatTable.player.name == model.skatTable.currentPlayer.name ||
                !model.skatTable.gameStarted &&
                model.skatTable.gamePlayer &&
                model.skatTable.gamePlayer.name == model.skatTable.player.name) {
                setActive(true);
            }
        }
        renderSummary(divSummary, divLeft, divRight, divBottom);
        renderHeader(divHeader);
        renderOuvertOrScoreCards(divOuvert);
        renderStitch(divStitch);
        renderViewCards(divCards);
        renderActions(divActions);
        renderOptions(divOptions);
        renderFooter(divCopyright);
    };

    const renderUsername = (parent) => {
        if (!model.currentUser) {
            clearTicket();
            render();
            return;
        }
        document.title = `${_T("HEADER_SKAT")} - ${model.currentUser.name}`;
        if (model.skatTable) {
            renderMainPage(parent);
        }
        else {
            renderUserList(parent);
            if (model.allUsers.length < 3) {
                renderWaitForUsers(parent);
            }
            else {
                renderStartGame(parent);
            }
            renderFooter(parent);
        }
    };

    const onStatistics = (parent, playerNames) => {
        const startYearElem = document.getElementById("result-statistics-startyear-id");
        if (!startYearElem || startYearElem.selectedOptions.length == 0) return;
        const startYear = startYearElem.selectedOptions[0].value;
        const token = utils.get_authentication_token();
        utils.fetch_api_call(`/api/skat/statistics/${startYear}`,
            {
                method: "POST",
                headers: { "token": token, "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify(playerNames)
            },
            r => {
                if (utils.is_debug()) {
                    utils.debug("STATISTICS RETRIEVED.");
                    utils.debug(r);
                }
                const acc = { tournamentCount: r.tournaments, players: [] };
                r.statistics.forEach(m => acc.players[m.playerName] = m);
                renderStatistics(parent, acc, playerNames, startYear);
            },
            handleError);
    };

    const renderStatistics = (parent, acc, playerNames, startYear) => {
        controls.removeAllChildren(parent);
        const table = createTable(parent);
        controls.create(table, "caption", undefined, `${_T("INFO_TOURNAMENT_STATISTIC")} ${_T("TEXT_FROM")} ${startYear}`);
        const theader = controls.create(table, "thead");
        const tr = controls.create(theader, "tr");
        controls.create(tr, "th", undefined, _T("COLUMN_PLAYER"));
        controls.create(tr, "th", undefined, _T("COLUMN_TOURNAMENTS_WON"));
        controls.create(tr, "th", undefined, _T("COLUMN_GAMES_PLAYED"));
        controls.create(tr, "th", undefined, _T("COLUMN_GAMES_WON"));
        controls.create(tr, "th", undefined, _T("COLUMN_GAMES_LOST"));
        controls.create(tr, "th", undefined, _T("COLUMN_AVG_GAME_VALUE"));
        const tbody = controls.create(table, "tbody");
        let totalWon = 0;
        let totalLost = 0;
        let totalSumGameValue = 0;
        playerNames.sort((p1, p2) => {
            const data1 = acc.players[p1];
            const data2 = acc.players[p2];
            return data2.tournamentsWon - data1.tournamentsWon;
        });
        let pos = 1;
        let prevData;
        playerNames.forEach(playerName => {
            const data = acc.players[playerName];
            const gamesTotal = data.gamesWon + data.gamesLost;
            const gameAvgValue = gamesTotal > 0 ? data.sumGameValue / gamesTotal : 0;
            if (prevData && data.tournamentsWon < prevData.tournamentsWon) {
                pos++;
            }
            const tr = controls.create(tbody, "tr");
            controls.create(tr, "td", undefined, `${pos}. ${playerName}`);
            controls.create(tr, "td", undefined, `${data.tournamentsWon}`);
            controls.create(tr, "td", undefined, `${data.gamesWon + data.gamesLost}`);
            controls.create(tr, "td", undefined, `${data.gamesWon}`);
            controls.create(tr, "td", undefined, `${data.gamesLost}`);
            controls.create(tr, "td", undefined, `${gameAvgValue.toFixed(1)}`);
            totalWon += data.gamesWon;
            totalLost += data.gamesLost;
            totalSumGameValue += data.sumGameValue;
            prevData = data;
        });
        const total = totalWon + totalLost;
        const totalAvgGameValue = total > 0 ? totalSumGameValue / total : 0;
        const tfooter = controls.create(table, "tfoot");
        const trfoot = controls.create(tfooter, "tr");
        controls.create(trfoot, "td", undefined, _T("COLUMN_TOTAL"));
        controls.create(trfoot, "td", undefined, `${acc.tournamentCount}`);
        controls.create(trfoot, "td", undefined, `${total}`);
        controls.create(trfoot, "td", undefined, `${totalWon}`);
        controls.create(trfoot, "td", undefined, `${totalLost}`);
        controls.create(trfoot, "td", undefined, `${totalAvgGameValue.toFixed(1)}`);
        const p = controls.create(parent, "p");
        controls.createButton(p, _T("BUTTON_BACK"), () => onShowResults());
    };


    const renderResults = (results, skatadmin) => {
        disablePollState();
        controls.removeAllChildren(document.body);
        if (!showResultInWindow) {
            const backButtonDiv = controls.createDiv(document.body);
            controls.createButton(backButtonDiv, _T("BUTTON_BACK"), () => render());
        }
        let parent = document.body;
        if (results.length == 0) {
            controls.createLabel(parent, undefined, _T("INFO_MISSING_GAME_RESULTS"));            
            return;
        }
        const p = controls.createDiv(parent, "mb-3");
        p.id = "results-overview-id";
        const div = controls.createDiv(parent);
        const options = [];
        const fullYears = [];
        results.forEach((result,index) => {
            const started = new Date(result.startedUtc);
            if (!fullYears.includes(started.getFullYear())) {
                fullYears.unshift(started.getFullYear());
            }
            options.push({ name: utils.format_date(started), value: `${result.id}` });
            if (index === 0) {
                let token = utils.get_authentication_token();
                utils.fetch_api_call(`/api/skat/resultbyid?id=${result.id}`, { headers: { "token": token } },
                    (result) => {
                        if (utils.is_debug()) {
                            utils.debug("RESULT RETRIEVED.");
                            utils.debug(result);
                        }
                        renderResultTable(div, result, true, fullYears);
                    },
                    handleError);                    
            }
        });
        const label = controls.createLabel(p, undefined, _T("INFO_GAMES_AT") + " ");
        label.htmlFor = "result-select-id";
        const select = controls.createSelect(p, "result-select-id", "form-select mb-2", options);
        const span = controls.createSpan(p);
        span.id = "result-caption-id";
        select.addEventListener("change", (elem) => {
            if (skatadmin) {
                const padmin = document.querySelector("#result-admin-id");
                controls.removeAllChildren(padmin);
                controls.createButton(padmin, _T("BUTTON_DELETE"), () => onDeleteSkatResult(true));
            }
            let token = utils.get_authentication_token();
            utils.fetch_api_call(`/api/skat/resultbyid?id=${elem.target.value}`, { headers: { "token": token } },
                (result) => {
                    if (utils.is_debug()) {
                        utils.debug("RESULT RETRIEVED.");
                        utils.debug(result);
                    }
                    renderResultTable(div, result, true, fullYears);
                },
                handleError);                    
        });
        if (skatadmin) {
            const padmin = controls.createDiv(p);
            padmin.id = "result-admin-id";
            controls.createButton(padmin, _T("BUTTON_DELETE"), () => onDeleteSkatResult(true));
        }
    };

    const renderResult = (result) => {
        disablePollState();
        renderResultTable(document.body, result);
    };

    const renderResultTable = (parent, result, hideBackButton, fullYears) => {
        controls.removeAllChildren(parent);
        if (!hideBackButton && !showResultInWindow) {
            const backButtonDiv = controls.createDiv(parent);
            controls.createButton(backButtonDiv, _T("BUTTON_BACK"), () => render());
        }
        currentSkatResultId = result ? result.id : undefined;
        if (!result || !result.endedUtc) {
            controls.createLabel(parent, undefined, _T("INFO_TABLE_NOT_AVAILABLE"));
            return;
        }
        let started = new Date(result.startedUtc);
        let ended = new Date(result.endedUtc);
        let topt = { "hour": "numeric", "minute": "numeric" };
        let cnt = 1;
        let table = createTable(parent);
        const resultCaption = document.querySelector("#result-caption-id");
        if (resultCaption) {
            resultCaption.textContent = " " + _T("INFO_FROM_TO_1_2", utils.format_time(started, topt), utils.format_time(ended, topt));
        }
        else {
            const caption = _T("INFO_GAMES_AT_FROM_TO_1_2_3",
                utils.format_date(started), utils.format_time(started, topt), utils.format_time(ended, topt));
            controls.create(table, "caption", undefined, caption);
        }
        let theader = controls.create(table, "thead");
        let tr = controls.create(theader, "tr");
        controls.create(tr, "th", undefined, " ");
        controls.create(tr, "th", undefined, `${result.playerNames[0]}`);
        controls.create(tr, "th", undefined, `${result.playerNames[1]}`);
        controls.create(tr, "th", undefined, `${result.playerNames[2]}`);
        if (result.playerNames.length > 3) {
            controls.create(tr, "th", undefined, `${result.playerNames[3]}`);
        }
        controls.create(tr, "th", undefined, _T("TEXT_GAME"));
        let tbody = controls.create(table, "tbody");
        let scores = [0, 0, 0, 0];
        let playerWins = [0, 0, 0, 0];
        let playerLoss = [0, 0, 0, 0];
        let otherWins = [0, 0, 0, 0];
        result.history.forEach((h) => {
            let trClassName = (cnt > 1 && ((cnt - 1) % result.playerNames.length) == 0) ? "border-top border-2" : undefined;
            tr = controls.create(tbody, "tr", trClassName);
            controls.create(tr, "td", undefined, `${cnt}`);
            let idx = result.playerNames.findIndex((e) => e == h.gamePlayerName);
            scores[idx] += h.gameValue;
            let opponentPlayerNames = [];
            let opponentPlayerIndex = [];
            h.playerCards.forEach((pc) => {
                if (pc.playerName != h.gamePlayerName) {
                    opponentPlayerNames.push(pc.playerName);
                }
            });
            for (let col = 0; col < result.playerNames.length; col++) {
                let td = controls.create(tr, "td");
                if (col == idx) {
                    td.textContent = `${scores[idx]}`;
                }
                else {
                    if (opponentPlayerNames.includes(result.playerNames[col])) {
                        opponentPlayerIndex.push(col);
                        td.textContent = "-";
                    }
                    else {
                        td.textContent = " ";
                    }
                }
            }
            if (h.gameValue > 0) {
                playerWins[idx] += 1;
            }
            else if (h.gameValue < 0) {
                playerLoss[idx] += 1;
                otherWins[opponentPlayerIndex[0]] += 1;
                otherWins[opponentPlayerIndex[1]] += 1;
            }
            let tddetails = controls.create(tr, "td");
            controls.createA(tddetails, undefined, "#open", `${h.gameValue}`, () => renderGameHistory(parent, result, h));
            cnt++;
        });
        table = createTable(parent);
        controls.create(table, "caption", undefined, _T("TEXT_TOURNAMENT_SCORE"));
        theader = controls.create(table, "thead");
        tr = controls.create(theader, "tr");
        for (let idx = 0; idx < result.playerNames.length; idx++) {
            controls.create(tr, "th", undefined, `${result.playerNames[idx]}`);
        }
        tbody = controls.create(table, "tbody");
        tr = controls.create(tbody, "tr");
        let otherScore = result.playerNames.length == 4 ? 30 : 40;
        for (let idx = 0; idx < result.playerNames.length; idx++) {
            let points = scores[idx] + playerWins[idx] * 50 - playerLoss[idx] * 50 + otherWins[idx] * otherScore;
            let td = controls.create(tr, "td");
            controls.create(td, "div", undefined, `${scores[idx]}`);
            controls.create(td, "div", undefined, `+ ${playerWins[idx]} * 50`);
            controls.create(td, "div", undefined, `- ${playerLoss[idx]} * 50`);
            controls.create(td, "div", undefined, `+ ${otherWins[idx]} * ${otherScore}`);
            controls.create(td, "div", undefined, `= ${points}`);
        }
        if (!computerGame && currentUser && fullYears) {
            const statisticsDiv = controls.createDiv(parent);
            controls.createButton(statisticsDiv, _T("BUTTON_STATISTICS"), () => onStatistics(document.body, result.playerNames));
            const startYearOptions = fullYears.map(fullYear => { return { name: fullYear, value: fullYear }; });
            const startYearlabel = controls.createLabel(statisticsDiv, undefined, `${_T("TEXT_FROM")} `);
            startYearlabel.htmlFor = "result-statistics-startyear-id";
            const startYearSelect = controls.createSelect(statisticsDiv, "result-statistics-startyear-id", "form-select mb-2", startYearOptions);
            startYearSelect.addEventListener("change", () => onStatistics(document.body, result.playerNames));
        }
    };

    const renderGameHistory = (parent, result, gameHistory) => {
        disablePollState();
        const p = document.getElementById("results-overview-id");
        if (p) {
            p.style.display = "none";
        }
        controls.removeAllChildren(parent);
        if (!result) {
            const backButtonDiv = controls.createDiv(parent);
            controls.createButton(backButtonDiv, _T("BUTTON_BACK"), () => render());
        }
        if (!gameHistory) {
            controls.create(parent, "p", undefined, _T("INFO_GAME_HISTORY_NOT_AVAILABLE"));
            return;
        }
        let gameP = controls.create(parent, "p");
        if (gameHistory.gameValue == 0) {
            gameP.textContent = _T("INFO_ALL_PLAYER_PASS");
        }
        else {
            let txt = translateLabels(gameHistory.gameTextLabels);
            if (txt.length === 0) {
                txt = gameHistory.gameText;
            }
            gameP.textContent = fixTranslation(_T("INFO_GAME_PLAYED_1_2_3_4", gameHistory.gamePlayerName, txt, gameHistory.gamePlayerScore, gameHistory.gameValue));
        }
        if (result) {
            let buttonDiv = controls.createDiv(parent);
            controls.createButton(buttonDiv, _T("BUTTON_BACK"), () => {
                if (p) {
                    p.style.display = "block";
                }
                renderResultTable(parent, result);
            });
        }
        controls.create(parent, "p", undefined, _T("LABEL_SKAT"));
        let divSkat = controls.createDiv(parent);
        renderCards(divSkat, gameHistory.skat, true, undefined, true);
        gameHistory.playerCards.forEach((pc) => {
            const labelCardsOf = pc.playerName == _T("TEXT_YOU") ? _T("LABEL_YOUR_CARDS") : _T("LABEL_CARDS_OF_1", pc.playerName);
            controls.create(parent, "p", undefined, labelCardsOf);
            let d = controls.createDiv(parent);
            renderCards(d, pc.cards, true);
        });
        controls.create(parent, "p", undefined, _T("LABEL_PUT_BACK"));
        let divBack = controls.createDiv(parent);
        renderCards(divBack, gameHistory.back, true, undefined, true);
        let cnt = 1;
        for (let idx = 0; idx <= gameHistory.played.length - 3; idx += 3) {
            let p1 = gameHistory.played[idx];
            let p2 = gameHistory.played[idx+1];
            let p3 = gameHistory.played[idx+2];
            controls.create(parent, "p", undefined, _T("LABEL_STITCH_1_2_3_4", cnt, p1.player, p2.player, p3.player));
            let divStitch = controls.createDiv(parent);
            renderCards(divStitch, [p1.card, p2.card, p3.card], true, undefined, true);
            cnt++;
        }
    };

    const renderModel = (m) => {
        model = m;
        if (!model.skatTable) {
            optionsOpen = undefined;
            optionsRound = undefined;
            optionsPlaying = undefined;
        }
        if (computerGame && model) {
            computerInternalState = model.internalState;
            computerActionCount = model.skatTable?.currentPlayer && model.skatTable.currentPlayer.name != getCurrentUsername() ? 100 : 0;
        }
        setState(model.state);
        controls.removeAllChildren(document.body);
        setActive(false);
        if (model.allUsers.length == 0) {
            clearTicket();
        }
        divLayoutLeft = controls.createDiv(document.body, "container-fluid px-0");
        divMain = controls.createDiv(divLayoutLeft);
        if (!ticket && !computerGame) {
            if (guestMode) {
                document.title = `${_T("HEADER_SKAT")} - ${_T("INFO_GUEST_VIEW")}`;
                if (model.skatTable) {
                    renderMainPage(divMain);
                }
                else {
                    controls.create(divMain, "p", undefined, _T("INFO_NO_RUNNING_GAME"));
                    renderFooter(divMain);
                }
            }
            else {
                renderUserList(divMain, multiplayerSelected);
                if (!multiplayerSelected) {
                    renderGameModes(divMain);
                }
                else {
                    controls.createButton(divMain, _T("BUTTON_BACK"), () => {
                        multiplayerSelected = false;
                        loginError = undefined;
                        showReservations = false;
                        render();
                    }, undefined, "btn btn-outline-light mb-3");
                    if (model.allUsers.length > 3 || model.isTableFull) {
                        renderTableFull(divMain);
                    }
                    else {
                        renderLogin(divMain);
                    }
                    if (!showReservations) {
                        controls.createButton(divMain, _T("BUTTON_RESERVATIONS"), () => btnShowReservations_click());
                    }
                }
                const error = controls.createDiv(divMain, "text-warning mt-3");
                error.id = "login-error-id";
                error.setAttribute("role", "alert");
                if (loginError) error.textContent = loginError;
                renderFooter(divMain);
                renderReservations(document.body);
            }
        }
        else {
            renderUsername(divMain);
        }
        if (showReservations) disablePollState();
        else enablePollState();
    };

    const fetchModel = (ticket) => {
        disablePollState();
        if (computerGame) {
            utils.fetch_api_call("/api/skat/computer/model",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ CurrentPlayerName: getCurrentUsername(), InternalState: computerInternalState })
                },
                m => {
                    if (utils.is_debug()) {
                        utils.debug(`COMPUTER MODEL RETRIEVED (fetchModel).`);
                    }
                    renderModel(m);
                },
                handleError);
            return;
        }
        utils.fetch_api_call("/api/skat/model", { headers: { "ticket": ticket } },
            (m) => {
                if (utils.is_debug()) {
                    utils.debug(`MODEL RETRIEVED (fetchModel). New state is ${m.state}`);
                    utils.debug(m);
                }
                renderModel(m);
            },
            handleError);
    };

    const login = (name, fromPortal = false) => {
        let token = utils.get_authentication_token();
        if (!name || name.length == 0 || !token) {
            if (fromPortal) {
                loginError = portalLoginMessage("missingSession", utils.get_locale());
                render();
                return;
            }
            utils.replace_window_location(gameUrl());
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/skat/login",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                body: JSON.stringify(name)
            },
            (loginModel) => {
                if (utils.is_debug()) {
                    utils.debug("LOGGED IN (login).");
                    utils.debug(loginModel);
                }
                if (loginModel && loginModel.ticket && loginModel.ticket.length > 0) {
                    setTicket(loginModel.ticket);
                    if (fromPortal) suppressSavedTicket = false;
                }
                else if (fromPortal) {
                    loginError = portalLoginMessage("noTicket", utils.get_locale());
                    render();
                    return;
                }
                if (fromPortal) {
                    render();
                    return;
                }
                utils.replace_window_location(gameUrl());
            },
            (errMsg) => {
                if (fromPortal) {
                    loginError = _T(errMsg);
                    render();
                    return;
                }
                handleError(errMsg);
            });
    };

    const render = () => {
        let params = new URLSearchParams(window.location.search);
        if (params.has("debug")) {
            utils.enable_debug(true);
            utils.debug("DEBUG enabled.");
        }
        embedded = params.has("embedded");
        if (params.has("portal-login")) {
            multiplayerSelected = true;
            window.history.replaceState(null, "", gameUrl());
            suppressSavedTicket = true;
            const name = utils.get_session_storage("skat-portal-login-name");
            utils.remove_session_storage("skat-portal-login-name");
            if (!name || !currentUser || !utils.get_authentication_token()) {
                loginError = portalLoginMessage("missingSession", utils.get_locale());
            }
            else if (!matchesPortalUsername(name, currentUser.name)) {
                loginError = portalLoginMessage("wrongAccount", utils.get_locale());
            }
            else {
                login(name, true);
                return;
            }
        }
        if (params.has("login")) {
            multiplayerSelected = true;
            login(params.get("login"));
            return;
        }
        ticket = !computerGame && !suppressSavedTicket ? getTicket() : undefined;
        if (params.has("result") || params.has("results")) {
            showResultInWindow = true;
            const parent = document.body;
            setActive(false);
            if (params.has("results")) {
                onShowResults();
            }
            else if (ticket) {
                onShowResult();
            }
            return;
        }
        if (params.has("admin")) {
            if (currentUser && currentUser.roles.includes("skatadmin")) {
                let parent = document.body;
                setActive(false);
                controls.removeAllChildren(parent);
                controls.create(parent, "p", undefined, _T("INFO_SKAT_ADMINISTRATION"));
                let p = controls.create(parent, "p");
                controls.createButton(p, _T("BUTTON_RESET"), () => onReset(p, true));
                controls.createButton(p, _T("BUTTON_TICKETS"), () => onShowTickets(p));
                controls.createButton(p, _T("BUTTON_GAME_RESULTS"), () => onShowResults());
            }
            else {
                utils.replace_window_location(gameUrl());
            }
            return;
        }
        if (params.has("guest")) {
            guestMode = true;
        }
        disablePollState();
        if (embedded && !computerGame) {
            onStartComputerGame();
            return;
        }
        fetchModel(ticket);
    };

    const renderInit = () => {
        window.requestAnimationFrame(draw);
        currentUser = undefined;
        multiplayerSelected = false;
        loginError = undefined;
        let token = utils.get_authentication_token();
        if (!token) {
            render();
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/pwdman/user", { headers: { "token": token } },
            (user) => {
                if (utils.is_debug()) {
                    utils.debug("USER RETRIEVED (renderInit).");
                    utils.debug(user);
                }
                currentUser = user;
                render();
            },
            (errmsg) => {
                console.error(_T(errmsg));
                utils.logout();
                render();
            });
    };

    // callbacks

    const onStartComputerGame = () => {
        computerGame = true;
        optionsOpen = undefined;
        optionsRound = undefined;
        optionsPlaying = undefined;
        computerActionCount = 0;
        computerContractPlayer = undefined;
        computerSkatPickedUp = false;
        computerContractFinalized = false;
        computerInternalState = undefined;
        skatengine.initComputerPlayModel(getCurrentUsername());
        disablePollState();
        utils.fetch_api_call("/api/skat/computer/model",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: getCurrentUsername(), ComputerPlayerName1: _T("TEXT_COMPUTER_1"), ComputerPlayerName2: _T("TEXT_COMPUTER_2") })
            },
            m => {
                if (utils.is_debug()) {
                    utils.debug("COMPUTER MODEL RETRIEVED (onStartComputerGame).");
                }
                renderModel(m);
            },
            handleError);
    };

    const onComputerAction = () => {
        if (!computerGame || !computerInternalState || !model || !model.skatTable || !model.skatTable.currentPlayer || model.skatTable.currentPlayer.name == getCurrentUsername()) return;
        utils.fetch_api_call("/api/skat/computer/model",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify({ CurrentPlayerName: model.skatTable.currentPlayer.name, InternalState: computerInternalState })
            },
            m => {
                if (utils.is_debug()) {
                    utils.debug("COMPUTER MODEL RETRIEVED (onComputerAction).");
                }
                if (!m.skatTable?.currentPlayer || m.skatTable.currentPlayer.name == getCurrentUsername()) return;
                if (!m.skatTable.gameStarted) {
                    if (!m.skatTable.gameEnded) {
                        const currentPlayerName = m.skatTable.currentPlayer.name;
                        const submitAction = action => {
                            utils.fetch_api_call("/api/skat/computer/bid",
                                {
                                    method: "POST",
                                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                    body: JSON.stringify({ Action: action, CurrentPlayerName: currentPlayerName, InternalState: m.internalState })
                                },
                                (internalState) => {
                                    computerInternalState = internalState;
                                    render();
                                },
                                handleError);
                        };
                        const gamePlayer = m.skatTable.gamePlayer;
                        if (!gamePlayer) {
                            const action = skatengine.chooseComputerBidAction(m);
                            if (action) submitAction(action);
                        }
                        else if (gamePlayer.name == currentPlayerName) {
                            if (computerContractPlayer != gamePlayer.name) {
                                const game = skatengine.chooseComputerGame(m);
                                utils.fetch_api_call("/api/skat/computer/game",
                                    {
                                        method: "POST",
                                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                        body: JSON.stringify({ GameModel: game, CurrentPlayerName: currentPlayerName, InternalState: m.internalState })
                                    },
                                    (internalState) => {
                                        computerContractPlayer = gamePlayer.name;
                                        computerInternalState = internalState;
                                        render();
                                    },
                                    handleError);
                            }
                            else if (!m.skatTable.skatTaken && m.skatTable.actions.some(action => action.name == "TakeSkat")) {
                                submitAction("TakeSkat");
                            }
                            else if (m.skatTable.skatTaken && !computerSkatPickedUp && m.skatTable.skat.length > 0) {
                                const card = skatengine.chooseComputerPickupCard(m);
                                utils.fetch_api_call("/api/skat/computer/pickupskat",
                                    {
                                        method: "POST",
                                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                        body: JSON.stringify({ Card: card.orderNumber, CurrentPlayerName: currentPlayerName, InternalState: m.internalState })
                                    },
                                    (internalState) => {
                                        computerSkatPickedUp = m.skatTable.skat.length == 1;
                                        computerInternalState = internalState;
                                        render();
                                    },
                                    handleError);
                            }
                            else if (m.skatTable.skatTaken && computerSkatPickedUp && !computerContractFinalized) {
                                const game = skatengine.chooseComputerGame(m);
                                utils.fetch_api_call("/api/skat/computer/game",
                                    {
                                        method: "POST",
                                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                        body: JSON.stringify({ GameModel: game, CurrentPlayerName: currentPlayerName, InternalState: m.internalState })
                                    },
                                    (internalState) => {
                                        computerContractFinalized = true;
                                        computerInternalState = internalState;
                                        render();
                                    },
                                    handleError);
                            }
                            else if (m.skatTable.skatTaken && computerSkatPickedUp && m.skatTable.playableCards.length > 0) {
                                const card = skatengine.chooseComputerDiscardCard(m);
                                utils.fetch_api_call("/api/skat/computer/playcard",
                                    {
                                        method: "POST",
                                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                        body: JSON.stringify({ Card: card.orderNumber, CurrentPlayerName: currentPlayerName, InternalState: m.internalState })
                                    },
                                    (internalState) => {
                                        skatengine.storeComputerDiscard(currentPlayerName, card);
                                        computerInternalState = internalState;
                                        render();
                                    },
                                    handleError);
                            }
                            else if (m.skatTable.actions.some(action => action.name == "StartGame")) {
                                submitAction("StartGame");
                            }
                            else {
                                handleError("Unexpected computer declarer state");
                            }
                        }
                        else if (m.skatTable.actions.length > 0) {
                            const action = skatengine.chooseComputerBidAction(m);
                            if (action) submitAction(action);
                        }
                    }
                }
                else if (!m.skatTable.gameEnded) {
                    if (m.skatTable.canCollectStitch) {
                        utils.fetch_api_call("/api/skat/computer/collectstitch",
                            {
                                method: "POST",
                                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                body: JSON.stringify({ CurrentPlayerName: m.skatTable.currentPlayer.name, InternalState: m.internalState })
                            },
                            (internalState) => {
                                if (utils.is_debug()) utils.debug("COMPUTER COLLECT STITCH.");
                                skatengine.collectComputerPlayStitch(m.skatTable.currentPlayer.name);
                                computerInternalState = internalState;
                                render();
                            },
                            (errMsg) => handleError(errMsg));
                        return;
                    }
                    if (m.skatTable.playableCards.length > 0) {
                        const card = skatengine.chooseComputerPlayCard(m, m.skatTable.currentPlayer.name);
                        utils.fetch_api_call("/api/skat/computer/playcard",
                            {
                                method: "POST",
                                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                                body: JSON.stringify({ Card: card.orderNumber, CurrentPlayerName: m.skatTable.currentPlayer.name, InternalState: m.internalState })
                            },
                            (internalState) => {
                                if (utils.is_debug()) utils.debug("COMPUTER PLAY CARD.");
                                skatengine.storeComputerPlayCard(m, m.skatTable.currentPlayer.name, card);
                                computerInternalState = internalState;
                                render();
                            },
                            (errMsg) => handleError(errMsg));
                    }
                }
            },
            handleError);
    };

    const onShowGameHistory = () => {
        if (!ticket) {
            if (computerInternalState) {
                utils.fetch_api_call("/api/skat/computer/gamehistory",
                    {
                        method: "POST",
                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                        body: JSON.stringify({ InternalState: computerInternalState })
                    },
                    (gamehistory) => {
                        if (utils.is_debug()) {
                            utils.debug("COMPUTER GAME HISTORY RETRIEVED.");
                            utils.debug(gamehistory);
                        }
                        renderGameHistory(document.body, undefined, gamehistory);
                    },
                    handleError);
                return;
            }
        }
        else {
            utils.fetch_api_call("/api/skat/gamehistory", { headers: { "ticket": ticket } },
                (gamehistory) => {
                    if (utils.is_debug()) {
                        utils.debug("GAME HISTORY RETRIEVED.");
                        utils.debug(gamehistory);
                    }
                    renderGameHistory(document.body, undefined, gamehistory);
                },
                handleError);
            return;
        }
    };

    const dispatchShowResult = () => {
        if (computerGame || utils.is_mobile()) {
            onShowResult();
        }
        else {
            window.open(gameUrl({ result: "" }), "_blank");
        }
    };

    const onShowResult = () => {
        if (!ticket) {
            if (computerInternalState) {
                utils.fetch_api_call("/api/skat/computer/result",
                    {
                        method: "POST",
                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                        body: JSON.stringify({ InternalState: computerInternalState })
                    },
                    (result) => {
                        if (utils.is_debug()) {
                            utils.debug("COMPUTER RESULT RETRIEVED (render).");
                            utils.debug(result);
                        }
                        renderResult(result);
                    },
                    handleError);
                return;
            }
        }
        else {
            utils.fetch_api_call("/api/skat/result", { headers: { "ticket": ticket } },
                (result) => {
                    if (utils.is_debug()) {
                        utils.debug("RESULT RETRIEVED (render).");
                        utils.debug(result);
                    }
                    renderResult(result);
                },
                handleError);
            return;
        }
    };

    const dispatchShowResults = () => {
        if (computerGame || utils.is_mobile()) {
            onShowResults();
        }
        else {
            window.open(gameUrl({ results: "" }), "_blank");
        }
    };
    
    const onShowResults = () => {
        if (currentUser) {
            let token = utils.get_authentication_token();
            utils.fetch_api_call("/api/skat/results", { headers: { "token": token } },
                (results) => {
                    if (utils.is_debug()) {
                        utils.debug("RESULTS RETRIEVED (render).");
                        utils.debug(results);
                    }
                    renderResults(results, currentUser.roles.includes("skatadmin"));
                },
                handleError);
            return;
        }
    };

    const onUpdateHelp = (show) => {
        if (!show) {
            if (helpDiv) {
                helpDiv.close();
                helpDiv.remove();
                helpDiv = undefined;
            }
            enablePollState();
        }
        else if (!helpDiv) {
            disablePollState();
            helpDiv = createDialog(_T("BUTTON_HELP"), () => onUpdateHelp(false));
            let contentDiv = controls.createDiv(helpDiv);
            let mdDiv = controls.createDiv(contentDiv, "text-break");
            controls.create(contentDiv, "p", "small text-body-secondary mt-3 mb-2",
                `${_T("TEXT_COPYRIGHT_YEAR")} ${_T("COPYRIGHT")}`);
            utils.fetch_api_call(`/api/pwdman/markdown/help-skat?locale=${utils.get_locale()}`, undefined,
                (html) => {
                    if (utils.is_debug()) utils.debug("HELP RETRIEVED");
                    mdDiv.innerHTML = html;
                },
                errMsg => {
                    console.error(_T(errMsg));
                    mdDiv.textContent = _T(errMsg);
                    mdDiv.className = "alert alert-danger";
                    mdDiv.setAttribute("role", "alert");
                }
            );
            controls.createButton(contentDiv, _T("BUTTON_OK"), () => onUpdateHelp(false)).focus();
        }
    };

    const btnShowReservations_click = () => {
        disablePollState();
        utils.fetch_api_call("/api/skat/reservation", undefined,
            (r) => {
                if (utils.is_debug()) {
                    utils.debug("RESERVATIONS RETRIEVED.");
                    utils.debug(r);
                }
                showReservations = true;
                reservations = r;
                render();
            },
            handleError);
    };

    const btnPreviousMonth_click = (calendarDiv, year, month) => {
        month -= 1;
        if (month < 0) {
            year -= 1;
            month = 11;
        }
        renderCalendar(calendarDiv, month, year);
    };

    const btnNextMonth_click = (calendarDiv, year, month) => {
        month += 1;
        if (month >= 12) {
            month = 0;
            year += 1;
        }
        renderCalendar(calendarDiv, month, year);
    };

    const btnReserve_click = (parent) => {
        disablePollState();
        controls.removeAllChildren(parent);
        let today = new Date();
        let div = controls.createDiv(parent);
        renderCalendar(div, today.getMonth(), today.getFullYear());
    };

    const btnLogin_click = () => {
        const name = inputUsername.value.trim();
        if (name.length > 0) {
            loginError = undefined;
            let token = utils.get_authentication_token();
            if (!token) {
                token = "";
            }
            disablePollState();
            utils.fetch_api_call("/api/skat/login",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                    body: JSON.stringify(name)
                },
                (loginModel) => {
                    if (utils.is_debug()) {
                        utils.debug("LOGGED IN (button).");
                        utils.debug(loginModel);
                    }
                    if (loginModel) {
                        if (loginModel.isAuthenticationRequired) {
                            utils.set_session_storage("skat-portal-login-name", name);
                            utils.set_window_location(`/desktop/?return=skat&username=${encodeURIComponent(name)}`);
                            return;
                        }
                        else if (loginModel.ticket && loginModel.ticket.length > 0) {
                            setTicket(loginModel.ticket);
                            suppressSavedTicket = false;
                        }
                    }
                    render();
                },
                (errMsg) => {
                    loginError = _T(errMsg);
                    document.getElementById("login-error-id").textContent = loginError;
                    enablePollState();
                });
        }
    };

    const btnStartGame_click = () => {
        if (computerGame) {
            utils.fetch_api_call("/api/skat/computer/newgame",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ CurrentPlayerName: getCurrentUsername(), InternalState: computerInternalState })
                },
                (internalState) => {
                    if (utils.is_debug()) utils.debug("COMPUTER NEW GAME.");
                    computerContractPlayer = undefined;
                    computerSkatPickedUp = false;
                    computerContractFinalized = false;
                    skatengine.initComputerPlayModel(getCurrentUsername());
                    computerInternalState = internalState;
                    render();
                },
                handleError);
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/skat/newgame", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("NEW GAME.");
                render();
            },
            handleError);
    };

    const btnConfirmStartGame_click = () => {
        if (computerGame) return;
        disablePollState();
        utils.fetch_api_call("/api/skat/confirmstartgame", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("CONFIRM START GAME.");
                render();
            },
            handleError);
    };

    const btnCancelConfirmStartGame_click = () => {
        if (computerGame) return;
        disablePollState();
        utils.fetch_api_call("/api/skat/cancelconfirmstartgame", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("CANCEL CONFIRM START GAME.");
                render();
            },
            handleError);
    };

    const btnGiveUp_click = (elem) => {
        if (computerGame) return;
        if (elem.value == "GiveUpYes") {
            disablePollState();
            utils.fetch_api_call("/api/skat/giveup", { method: "POST", headers: { "ticket": ticket } },
                () => {
                    if (utils.is_debug()) utils.debug("GAVE UP.");
                    giveUpClicked = false;
                    render();
                },
                handleError);
        }
        else if (elem.value == "GiveUpNo") {
            giveUpClicked = false;
            render();
        }
        else {
            giveUpClicked = true;
            render();
        }
    };

    const btnSpeedUp_click = (elem) => {
        if (computerGame) return;
        if (elem.value == "SpeedUpYes") {
            disablePollState();
            utils.fetch_api_call("/api/skat/speedup", { method: "POST", headers: { "ticket": ticket } },
                () => {
                    if (utils.is_debug()) utils.debug("SPEED UP.");
                    speedUpClicked = false;
                    render();
                },
                handleError);
        }
        else if (elem.value == "SpeedUpNo") {
            speedUpClicked = false;
            render();
        }
        else {
            speedUpClicked = true;
            render();
        }
    };

    const btnSpeedUpConfirm_click = () => {
        if (computerGame) return;
        disablePollState();
        utils.fetch_api_call("/api/skat/confirmspeedup", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("SPEED UP CONFIRMED.");
                render();
            },
            handleError);
    };

    const btnCancelSpeedUpConfirm_click = () => {
        if (computerGame) return;
        disablePollState();
        utils.fetch_api_call("/api/skat/cancelconfirmspeedup", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("CANCELED CONFIRM SPEED UP.");
                render();
            },
            handleError);
    };

    const btnContinuePlay_click = () => {
        if (computerGame) return;
        disablePollState();
        utils.fetch_api_call("/api/skat/continueplay", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("CONTINUE PLAY.");
                render();
            },
            handleError);
    };

    const btnGameType_click = (elem) => {
        let gamecolor;
        let gametype = "Color";
        if (elem.value == "Grand") {
            gametype = "Grand";
        }
        else if (elem.value == "Null") {
            gametype = "Null";
        }
        else {
            gamecolor = elem.value;
        }
        if (computerGame) {
            utils.fetch_api_call("/api/skat/computer/game",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ GameModel: { Type: gametype, Color: gamecolor }, CurrentPlayerName: getCurrentUsername(), InternalState: computerInternalState })
                },
                (internalState) => {
                    if (utils.is_debug()) utils.debug("COMPUTER CHANGED GAME.");
                    computerInternalState = internalState;
                    render();
                },
                handleError);
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/skat/game",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                body: JSON.stringify({ "Type": gametype, "Color": gamecolor })
            },
            () => {
                if (utils.is_debug()) utils.debug("CHANGED GAME.");
                render();
            },
            handleError);
    };

    const btnGameOption_click = () => {
        if (computerGame) {
            utils.fetch_api_call("/api/skat/computer/gameoption",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json" },
                body: JSON.stringify(
                {
                    GameOptionModel:
                    {
                        ouvert: checkBoxOuvert.checked,
                        hand: checkBoxHand.checked,
                        schneider: checkBoxSchneider.checked,
                        schwarz: checkBoxSchwarz.checked
                    },
                    CurrentPlayerName: getCurrentUsername(),
                    InternalState: computerInternalState
                })
            },
            (internalState) => {
                if (utils.is_debug()) utils.debug("COMPUTER CHANGED GAME OPTION.");
                computerInternalState = internalState;
                render();
            },
            handleError);
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/skat/gameoption",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                body: JSON.stringify({
                    "ouvert": checkBoxOuvert.checked,
                    "hand": checkBoxHand.checked,
                    "schneider": checkBoxSchneider.checked,
                    "schwarz": checkBoxSchwarz.checked
                })
            },
            () => {
                if (utils.is_debug()) utils.debug("CHANGED GAME OPTION.");
                render();
            },
            handleError);
    };

    const btnAction_click = (elem) => {
        let action = elem.value;
        if (action == "StartGame") {
            letsStartClicked = true;
            render();
        }
        else {
            if (computerGame) {
                utils.fetch_api_call("/api/skat/computer/bid",
                    {
                        method: "POST",
                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                        body: JSON.stringify({ Action: action, CurrentPlayerName: getCurrentUsername(), InternalState: computerInternalState })
                    },
                    (internalState) => {
                        if (utils.is_debug()) utils.debug("COMPUTER BID (btnAction_click).");
                        computerInternalState = internalState;
                        render();
                    },
                    handleError);
                return;
            }
            disablePollState();
            utils.fetch_api_call("/api/skat/bid",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                    body: JSON.stringify(action)
                },
                () => {
                    if (utils.is_debug()) utils.debug("BID.");
                    render();
                },
                handleError);
        }
    };

    const btnPlayerCard_click = (card) => {
        if (!model.skatTable.player ||
            model.skatTable.currentPlayer && model.skatTable.player.name != model.skatTable.currentPlayer.name ||
            !card ||
            showLastStitch ||
            model.skatTable.isSpeedUp) return;
        let found = false;
        model.skatTable.playableCards.forEach(c => {
            if (c.orderNumber == card.orderNumber) {
                found = true;
            }
        });
        if (!found) return;
        document.body.style.cursor = "wait";
        if (computerGame) {
            const previousModel = model;
            const playerName = getCurrentUsername();
            utils.fetch_api_call("/api/skat/computer/playcard",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ Card: card.orderNumber, CurrentPlayerName: playerName, InternalState: computerInternalState })
                },
                (internalState) => {
                    if (utils.is_debug()) utils.debug("COMPUTER PLAY CARD (btnPlayerCard_click).");
                    skatengine.storeComputerPlayCard(previousModel, playerName, card);
                    computerInternalState = internalState;
                    render();
                    document.body.style.cursor = "default";
                },
                (errMsg) => {
                    handleError(errMsg);
                    document.body.style.cursor = "default";
                });
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/skat/playcard",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                body: JSON.stringify(card.orderNumber)
            },
            () => {
                if (utils.is_debug()) utils.debug("PLAY CARD.");
                render();
                document.body.style.cursor = "default";
            },
            (errMsg) => {
                handleError(errMsg);
                document.body.style.cursor = "default";
            });
    };

    const btnSkatCard_click = (card) => {
        if (!model.skatTable.player || !card || showLastStitch || !model.skatTable.canPickupSkat) return;
        if (computerGame) {
            utils.fetch_api_call("/api/skat/computer/pickupskat",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ Card: card.orderNumber, CurrentPlayerName: getCurrentUsername(), InternalState: computerInternalState })
                },
                (internalState) => {
                    if (utils.is_debug()) utils.debug("COMPUTER PICKUP SKAT (btnSkatCard_click).");
                    computerInternalState = internalState;
                    render();
                },
                handleError);
            return;
        }
        disablePollState();
        utils.fetch_api_call("/api/skat/pickupskat",
            {
                method: "POST",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                body: JSON.stringify(card.orderNumber)
            },
            () => {
                if (utils.is_debug()) utils.debug("PICKUP SKAT.");
                render();
            },
            handleError);
    };

    const btnLastStitchCard_click = () => {
        showLastStitch = !showLastStitch;
        render();
    };

    const btnStitchCard_click = () => {
        if (!model.skatTable.player ||
            showLastStitch ||
            !model.skatTable.canCollectStitch ||
            model.skatTable.isSpeedUp) return;
        disablePollState();
        document.body.style.cursor = "wait";
        if (computerGame) {
            const playerName = getCurrentUsername();
            utils.fetch_api_call("/api/skat/computer/collectstitch",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json" },
                    body: JSON.stringify({ CurrentPlayerName: playerName, InternalState: computerInternalState })
                },
                (internalState) => {
                    if (utils.is_debug()) utils.debug("COMPUTER COLLECT STITCH (btnStitchCard_click).");
                    skatengine.collectComputerPlayStitch(playerName);
                    computerInternalState = internalState;
                    render();
                    document.body.style.cursor = "default";
                },
                (errMsg) => {
                    handleError(errMsg);
                    document.body.style.cursor = "default";
                });
            return;
        }
        utils.fetch_api_call("/api/skat/collectstitch", { method: "POST", headers: { "ticket": ticket } },
            () => {
                if (utils.is_debug()) utils.debug("COLLECT STITCH.");
                render();
                document.body.style.cursor = "default";
            },
            (errMsg) => {
                handleError(errMsg);
                document.body.style.cursor = "default";
            });
    };

    const btnLogout_click = (elem) => {
        if (elem.value == "LogoutYes" || !model.skatTable) {
            if (computerGame) {
                logoutClicked = false;
                computerGame = false;
                computerInternalState = undefined;
                computerActionCount = 0;
                render();
                return;
            }
            disablePollState();
            utils.fetch_api_call("/api/skat/logout", { method: "POST", headers: { "ticket": ticket } },
                () => {
                    if (utils.is_debug()) utils.debug("LOGOUT (button).");
                    logoutClicked = false;
                    clearTicket();
                    render();
                },
                handleError);
        }
        else if (elem.value == "LogoutNo") {
            logoutClicked = false;
            render();
        }
        else {
            logoutClicked = true;
            render();
        }
    };

    const btnLetsStart_click = (elem) => {
        if (elem.value == "LetsStartYes") {
            if (computerGame) {
                utils.fetch_api_call("/api/skat/computer/bid",
                    {
                        method: "POST",
                        headers: { "Accept": "application/json", "Content-Type": "application/json" },
                        body: JSON.stringify({ Action: "StartGame", CurrentPlayerName: getCurrentUsername(), InternalState: computerInternalState })
                    },
                    (internalState) => {
                        if (utils.is_debug()) utils.debug("COMPUTER BID (start game).");
                        letsStartClicked = false;
                        computerInternalState = internalState;
                        render();
                    },
                    handleError);
                return;
            }
            disablePollState();
            utils.fetch_api_call("/api/skat/bid",
                {
                    method: "POST",
                    headers: { "Accept": "application/json", "Content-Type": "application/json", "ticket": ticket },
                    body: JSON.stringify("StartGame")
                },
                () => {
                    if (utils.is_debug()) utils.debug("BID (start game).");
                    letsStartClicked = false;
                    render();
                },
                handleError);
        }
        else if (elem.value == "LetsStartNo") {
            letsStartClicked = false;
            render();
        }
    };

    const btnSpecialSortOption_click = () => {
        specialSortOption = !specialSortOption;
        render();
    };

    const onDeleteSkatResult = (confirm) => {
        const parent = document.querySelector("#result-admin-id");
        if (!currentSkatResultId || !parent) return;
        if (confirm) {
            controls.removeAllChildren(parent);
            controls.create(parent, "p", "mb-2", _T("INFO_REALLY_DELETE_TABLE"));
            controls.createButton(parent, _T("BUTTON_YES"), () => onDeleteSkatResult(false));
            controls.createButton(parent, _T("BUTTON_NO"), () => onShowResults());
            return;
        }
        let token = utils.get_authentication_token();
        utils.fetch_api_call("/api/skat/resultbyid",
            {
                method: "DELETE",
                headers: { "Accept": "application/json", "Content-Type": "application/json", "token": token },
                body: JSON.stringify(currentSkatResultId)
            },
            () => {
                if (utils.is_debug()) utils.debug("SKAT RESULT DELETED.");
                onShowResults();
            },
            handleError);
    };

    const onReset = (parent, confirm) => {
        if (confirm) {
            controls.removeAllChildren(parent);
            controls.create(parent, "p", "mb-2", _T("INFO_REALLY_RESET"));
            controls.createButton(parent, _T("BUTTON_YES"), () => onReset(parent, false));
            controls.createButton(parent, _T("BUTTON_NO"), () => utils.replace_window_location(gameUrl({ admin: "" })));
            return;
        }
        let token = utils.get_authentication_token();
        utils.fetch_api_call("/api/skat/reset", { headers: { "token": token } },
            () => {
                if (utils.is_debug()) utils.debug("SKAT RESET.");
                utils.replace_window_location(gameUrl({ admin: "" }));
            },
            handleError);
    };

    const onShowTickets = (parent) => {
        let token = utils.get_authentication_token();
        utils.fetch_api_call("/api/skat/tickets", { headers: { "token": token } },
            (tickets) => {
                if (utils.is_debug()) {
                    utils.debug("TICKETS RETRIEVED.");
                    utils.debug(tickets);
                }
                controls.removeAllChildren(parent);
                controls.create(parent, "p", undefined, _T("LABEL_TICKETS"));
                tickets.forEach(ticket => {
                    controls.create(parent, "p", undefined, ticket);
                });
                controls.createButton(parent, "OK", () => utils.replace_window_location(gameUrl({ admin: "" })));
            },
            handleError);
    };

    const sleep = (interval) => new Promise(r => setTimeout(r, interval));

    const pollState = async () => {
        try {
            if (!pollStateEnabled || computerGame) {
                await sleep(1000);
                await pollState();
            } else {
                if (utils.is_debug()) utils.debug("Poll state (up to 1 minute).");
                let clientstate = getState();
                if (clientstate == undefined) {
                    clientstate = 0;
                }
                const response = await fetch(`/api/skat/longpollstate/${clientstate}`);
                if (response.status != 200) {
                    const jsonError = await response.json();
                    console.error(`Poll state error: ${jsonError.title} Retry in 5 seconds.`);
                    await sleep(5000);
                    await pollState();
                } else {
                    const serverState = await response.json();
                    if (utils.is_debug()) utils.debug(`Received server state ${serverState}.`);
                    if (pollStateEnabled && serverState > clientstate) {
                        if (utils.is_debug()) utils.debug("State has changed. Rerender.");
                        setState(serverState);
                        render();
                    }
                    await pollState();
                }
            }
        } catch (err) {
            console.error(`Poll state error: ${err} Retry in 10 seconds.`);
            await sleep(10000);
            await pollState();
        }
    };

    const fixTranslation = (msg) => {
        // computer game translation issues
        if (msg.includes("Du hat")) {
            msg = msg.replaceAll("Du hat", "Du hast");
        }
        if (msg.includes("You has")) {
            msg = msg.replaceAll("You has", "You have");
        }
        return msg;
    };

    // --- public API

    return {
        renderInit: renderInit,
        pollState: pollState
    };
})();
