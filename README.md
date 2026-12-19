# TsSkat

TsSkat is a browser-based Skat client migrated from MynaAPIServer. It supports
playing at a multiplayer table or against two computer players. The client
version is displayed at the bottom of the screen and comes from `package.json`.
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
Registered names require an authenticated MynaAPIServer session. When sign-in
is needed, Skat opens TsMynaPortal at `/desktop/` in the same tab and returns
to `/skat/` after authentication. Both applications must be deployed on the
same origin. The signed-in account must match the requested name; otherwise
Skat reports the mismatch without joining the table. The standalone client
does not provide account sign-in.

Run `npm test` for the tests, `npm run typecheck` to type-check the source and
`npm run build` to generate the static site in `dist`.

The **Build TsSkat** GitHub Actions workflow can be run manually to build the application and download the `dist` artifact.

## License and third-party notices

Copyright (c) 2026 Niels Stockfleth. Licensed under GPL-3.0-only; see [`LICENSE`](LICENSE) and [third-party notices](docs/third-party-notices.md) for the principal software libraries and build tools used by the project.
