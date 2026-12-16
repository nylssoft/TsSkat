# TsSkat

TsSkat is a browser-based Skat client migrated from MynaAPIServer. It supports
playing at a multiplayer table or against two computer players.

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
