# TsSkat

TsSkat is a browser-based Skat client migrated from MynaAPIServer. It supports
playing at a multiplayer table or against two computer players.
The client first offers Computer game (no name or login required) and Multiplayer.
Multiplayer opens the existing player-name/login flow and reservations; Back
returns to mode selection. Saved game sessions resume directly.
The compact footer displays `Skat v<version>` using the version from `package.json`,
with the game-exit button alongside it. Copyright information is shown in Help.
The computer players use hand-based bidding and can declare and play their own
contracts. Bidding accepts some riskier suit and Null hands, weighing trump control and
point-taking potential; it does not guarantee a win. The bid limit does not
assume Schneider or favorable cards in the unseen skat. Contract selection
favors long trump suits and estimates the defenders' tricks and points for Grand.
The computer re-evaluates its contract after picking up the skat, before discarding.
For suit and Grand games it favors securing vulnerable point cards, such as a
side-suit ten without its ace, while retaining protected tens and strong trumps.
Contract selection uses the same sequential discard heuristic. Null uses a
separate high-card discard strategy. These estimates are heuristics, not
guaranteed game outcomes.
Declarers use a separate trick-taking strategy for suit and Grand games.
When leading, they favor drawing trumps if their trump holding is likely longer
than either opponent's, while considering the risk to high-point cards. When
opponents have no trumps left, drawing trumps is no longer prioritized. Null
players instead try to avoid tricks.

During a computer game, the client records successful plays in order with the
player's name, and infers void suits and trumps from failures to follow suit.
For suit and Grand games it samples 128 possible unseen deals, respecting hand
sizes, observed voids and the unknown skat, to estimate the risk that an
opponent can beat the current trick. Only a computer declarer knows its own
discards. This estimate influences both sides' existing point-card and trick
heuristics; it is not a prediction of the final score or the chance of reaching
61 points. When the observed history is incomplete or inconsistent, the
client logs a warning and uses the existing heuristics without a probability
estimate. Memory is reset for each new round and is held in the running client.

## Development

Use Node.js 24. Run `npm ci` to install dependencies and `npm start` to start the Vite development server on port 8080.
The client requires a running MynaAPIServer: game state, rules, computer-game
actions, translations, and optional account features are provided by its API.
The development server proxies `/api` and `/locale` to `http://localhost:5000`; production
hosting must route `/api` and the locale URLs returned by the API to that server.
English Skat terminology is maintained in MynaAPIServer's
`APIServer/wwwroot/locale/en.json`, not bundled with this client. Deploy that
locale file with the server to publish translation changes. Card points refer
to points in the cards; game points refer to the scored contract value.
Registered names require an authenticated MynaAPIServer session. When sign-in
is needed, Skat opens TsMynaPortal at `/desktop/` in the same tab and returns
to `/skat/` after authentication. Both applications must be deployed on the
same origin. The signed-in account must match the requested name; otherwise
Skat reports the mismatch without joining the table. The standalone client
does not provide account sign-in.
On startup, Skat uses the portal's current language from the same tab and
origin; without it, the existing saved-language and browser-language fallbacks apply.

Run `npm test` for the tests, `npm run typecheck` to type-check the source and
`npm run build` to generate the static site in `dist`.

The UI uses bundled Bootstrap 5 styles, responsive grid/flex layouts, and native
dialogs styled with Bootstrap, following TsMynaPortal's standard controls.
Hands and exposed cards wrap to the available width; results tables scroll
within their own containers on small screens. Custom CSS is limited to
responsive playing-card sizing. The current player is highlighted without
blinking, and playable cards are keyboard-accessible buttons.
Game settings and sorting share a Bootstrap collapsible Options panel. It opens
for each new bidding/contract-selection phase, closes when card play begins,
and preserves manual toggles across state refreshes within the phase. The
header summarizes the selected contract; bidding and play actions remain
outside the panel. Mobile spacing and the score summary are kept compact.
The bidding-value helper appears above the settings inside the panel and is
hidden during card play. Game types and checkboxes use matching responsive
grid columns so their controls align horizontally.

The **Build TsSkat** GitHub Actions workflow can be run manually to build the application and download the `dist` artifact.

## License and third-party notices

Copyright (c) 2026 Niels Stockfleth. Licensed under GPL-3.0-only; see [`LICENSE`](LICENSE) and [third-party notices](docs/third-party-notices.md) for the principal software libraries and build tools used by the project.
