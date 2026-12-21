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
players instead try to avoid tricks. A defender playing third compares possible
captures against the card actually winning the trick, ignoring off-suit discards.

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

### Offline history validation

Run `npm run validate:histories -- "C:\\path\\to\\skat-game-histories.json"` on a
local MynaAPIServer history export. Keep the export outside the repository: even
without names, games may allow players to be identified. The command does not
write or transmit the data and prints aggregate counts only. It exits with 0 if
all records validate, 1 if any records are invalid, and 2 for input errors.

The validator supports legacy contract text and current contract labels. It checks
the deal, declarer and discards, card identities, legal following, player order,
trick winners, Null early termination, and the declarer's card-point total for
30-play games. `complete` means 30 recorded plays passed those checks;
`incomplete` means a recorded prefix passed, not that its outcome was verified.
`noContract` covers passed-out histories with no plays. The first leader's seat,
bids, game value, and outcomes of shortened games cannot be fully verified from
these records. Validation alone does not prove a move is optimal or make the
full hidden deal appropriate input to the live computer player.

### Offline development baseline

Run `npm run evaluate:histories -- "C:\\path\\to\\skat-game-histories.json"`.
The command validates every record and assigns complete games to development or
holdout by a versioned hash of the deal (nominally 80/20). Duplicate deals stay
in the same split even if names, hand order or export order change. The holdout
is counted but never evaluated by this command. Short, passed-out and invalid
histories are counted separately; invalid records give exit code 1. Input or
engine failures give exit code 2.

Only development games are replayed. At each decision the engine receives the
acting player's current hand, legal cards, contract, public previous plays and
current trick. A declarer who picked up the skat also knows their discards; a
defender or Hand declarer does not. Tie-breaking uses a reproducible seed from
player-visible information only; the engine's own sampling remains unchanged.
The command outputs aggregate decisions, forced choices, matches and unforced
matches overall and by role, contract and trick position, plus risk-estimation
fallback warnings. `unforcedMatches / (decisions - forced)` is agreement on
choices with alternatives, not win rate or a measure of optimality. No simulated
outcomes, calibrated risk accuracy or holdout performance are reported. This
is offline historical move agreement, not a head-to-head strength benchmark.

### Next steps for computer-play evaluation

1. Test the current defender change in actual games before making further
   strategy changes.
2. Build an offline matched-deal simulator using validated development games.
   Start from the recorded deal, contract and, where applicable, the declarer's
   recorded discards. Simulate legal play to a valid conclusion, including Null
   termination. The simulator may use the full deal to enforce rules and score
   games, but each player must receive only information available to that player.
   Bidding and skat selection are outside this first evaluation.
3. Test legality, scoring, reproducibility and hidden-information boundaries.
   Keep the input export local and outside source control.
4. Compare a fixed baseline engine with a candidate on the same deals and in the
   same roles, separately testing declarer and defender changes while holding
   the other players' strategies fixed. Record engine versions, deal selection
   and random seeds so comparisons can be reproduced.
5. Report paired outcome differences, including declarer wins and card points,
   with sample sizes and uncertainty. Historical move agreement is diagnostic,
   not a substitute for simulated outcomes or proof of playing strength.
6. Use development games to investigate and tune improvements. Freeze the
   candidate and evaluation protocol before evaluating the reserved holdout;
   avoid tuning on holdout results.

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
