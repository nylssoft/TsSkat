const rulesUrl = "https://dskv.de/app/uploads/sites/43/2022/11/ISkO-2022.pdf";

const help = {
    de: `<h2 id="hilfe-fur-skat">Hilfe für Skat</h2>
<h3 id="skatregeln">Skatregeln</h3>
<p>Das Spiel basiert auf der internationalen Skatordnung.
Die Skatregeln können hier nachgelesen werden: <a href="${rulesUrl}" class="external" target="_blank" rel="noopener noreferrer">Skatregeln</a>.</p>
<p>Es gibt keine Bock- oder Ramschrunden, keinen Ramsch, wenn niemand 18 sagt und kein Contra und Re.</p>
<h3 id="turnierwertung">Turnierwertung</h3>
<p>In die Turnierwertung gehen zusätzlich die Anzahl der gewonnenen Spiele, die Anzahl der
verlorenen Spiele und die Anzahl der Spiele, die Du als Gegenspieler gewonnen hast, in die
Gesamtwertung ein. Die Punktzahl der einzelnen Spiele ist damit nicht mehr so dominant, wichtiger sind
die Anzahl der gewonnenen Spiele. Die genaue Berechnung findet sich in den Skatregeln, Abschnitt 6.3 Leistungsbewertung.</p>`,
    en: `<h2 id="help-for-skat">Skat help</h2>
<h3 id="skat-rules">Skat rules</h3>
<p>The game is based on the International Skat Order.
You can read the Skat rules here: <a href="${rulesUrl}" class="external" target="_blank" rel="noopener noreferrer">Skat rules</a>.</p>
<p>There are no Bock or Ramsch rounds, no Ramsch if nobody bids 18, and no Contra or Re.</p>
<h3 id="tournament-scoring">Tournament scoring</h3>
<p>The tournament ranking also takes into account the number of games won, the number of games
lost, and the number of games you won as a defender. This means the points from individual games
are less dominant; the number of games won is more important. The exact calculation is described
in the Skat rules, section 6.3, Performance Rating.</p>`,
};

export const getHelpText = (locale) => locale.toLowerCase().startsWith("de") ? help.de : help.en;
