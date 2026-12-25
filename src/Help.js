const rulesUrl = "https://dskv.de/app/uploads/sites/43/2022/11/ISkO-2022.pdf";

const help = {
    de: `<h2 id="hilfe-fur-skat">Hilfe für Skat</h2>
<h3 id="skatregeln">Skatregeln</h3>
<p>Das Spiel basiert auf der internationalen Skatordnung.
Die Skatregeln können hier nachgelesen werden: <a href="${rulesUrl}" class="external" target="_blank" rel="noopener noreferrer">Skatregeln</a>.</p>
<p>Es gibt keine Bock- oder Ramschrunden, keinen Ramsch, wenn niemand 18 sagt und kein Contra und Re.</p>
<h3 id="turnierwertung">Turnierwertung</h3>
<p>Für jede gespeicherte Spielrunde wird die Turnierpunktzahl je Spieler berechnet:</p>
<p><strong>Turnierpunkte = Summe der Spielpunkte + 50 × gewonnene Alleinspiele
− 50 × verlorene Alleinspiele + Bonus für gewonnene Gegenspiele.</strong></p>
<p>Ein gewonnenes Alleinspiel zählt mit seinem Spielwert, ein verlorenes mit dem negativen,
doppelten Spielwert. Wenn der Alleinspieler verliert, erhält jeder seiner beiden aktiven
Gegenspieler einen Bonus: 40 Punkte bei einer ausgewählten Gruppe von drei Spielern,
30 Punkte bei vier Spielern. Ein aussetzender vierter Spieler erhält keinen Gegenspielbonus.
Wer in der Spielrunde die meisten Turnierpunkte hat, gewinnt das Turnier.
Bei Gleichstand wird jedem der punktgleichen Sieger ein Turniersieg angerechnet.
Siehe auch die Skatregeln, Abschnitt 6.3 Leistungsbewertung.</p>
<h3 id="turnierstatistik">Turnierstatistik</h3>
<p>Die Statistik berücksichtigt gespeicherte Spielrunden ab dem 1. Januar des ausgewählten
Startjahres, deren sämtliche Teilnehmer zur ausgewählten Spielergruppe gehören.
Normalerweise werden nur die Deinem Konto zugeordneten Ergebnisse berücksichtigt;
Skat-Administratoren können alle passenden Ergebnisse auswerten.</p>
<ul>
<li><strong>Gewonnene Turniere:</strong> Anzahl der Spielrunden, in denen Du die höchste
Turnierpunktzahl erreicht hast. Danach wird die Rangliste sortiert; gleiche Anzahlen teilen sich einen Rang.</li>
<li><strong>Gespielte Spiele:</strong> Deine gewonnenen und verlorenen Alleinspiele zusammen.
Spiele als Gegenspieler zählen hier nicht mit.</li>
<li><strong>Gewonnene/verlorene Spiele:</strong> Anzahl Deiner gewonnenen beziehungsweise
verlorenen Alleinspiele. Spiele mit einem Spielwert von 0 werden nicht berücksichtigt.</li>
<li><strong>Durchschnittlicher Spielwert:</strong> Summe der einfachen, positiven Spielwerte
Deiner Alleinspiele geteilt durch deren Anzahl. Bei verlorenen Spielen wird die Verdopplung
zurückgenommen; Turnierboni und Strafpunkte gehen nicht ein.
Beispiel: Ein gewonnenes Spiel mit 48 Punkten und ein verlorenes Spiel mit −48 Punkten
(einfacher Spielwert 24) ergeben (48 + 24) / 2 = 36,0.
Ohne Alleinspiele wird 0,0 angezeigt.</li>
</ul>
<p>Die Gesamtzeile zeigt die Anzahl der berücksichtigten Spielrunden und die Summen der
Alleinspiele. Ihr durchschnittlicher Spielwert wird über alle Alleinspiele berechnet,
nicht als Mittelwert der Spielerdurchschnitte. Wegen geteilter Turniersiege kann die Summe
der individuellen Turniersiege größer als die Anzahl der Spielrunden sein.</p>`,
    en: `<h2 id="help-for-skat">Skat help</h2>
<h3 id="skat-rules">Skat rules</h3>
<p>The game is based on the International Skat Order.
You can read the Skat rules here: <a href="${rulesUrl}" class="external" target="_blank" rel="noopener noreferrer">Skat rules</a>.</p>
<p>There are no Bock or Ramsch rounds, no Ramsch if nobody bids 18, and no Contra or Re.</p>
<h3 id="tournament-scoring">Tournament scoring</h3>
<p>For each saved session, tournament points are calculated for each player:</p>
<p><strong>Tournament points = sum of game scores + 50 × declarer wins
− 50 × declarer losses + bonus for defender wins.</strong></p>
<p>A declarer win contributes the game value; a declarer loss contributes minus twice the
game value. When the declarer loses, each of the two active defenders receives a bonus:
40 points for a selected group of three players, or 30 points for four players.
A fourth player sitting out receives no defender bonus.
The player with the most tournament points in the session wins the tournament.
If players tie for first place, each receives a tournament win.
See also the Skat rules, section 6.3, Performance Rating.</p>
<h3 id="tournament-statistics">Tournament statistics</h3>
<p>Statistics include saved sessions starting on or after January 1 of the selected start year,
provided all participants belong to the selected player group.
Normally, only results associated with your account are included;
Skat administrators can evaluate all matching results.</p>
<ul>
<li><strong>Tournaments won:</strong> Number of sessions in which you had the highest
tournament score. The ranking is sorted by this count; equal counts share a rank.</li>
<li><strong>Games played:</strong> Your declarer wins and losses combined.
Games played as a defender are not included in this column.</li>
<li><strong>Games won/lost:</strong> Number of your declarer wins and losses.
Games with a game value of 0 are ignored.</li>
<li><strong>Average game value:</strong> Sum of the single, positive game values of your
declarer games divided by their count. For losses, the doubling is undone;
tournament bonuses and penalties are not included.
Example: A win worth 48 points and a loss scored as −48 points (single game value 24)
give (48 + 24) / 2 = 36.0. With no declarer games, the average is shown as 0.0.</li>
</ul>
<p>The total row shows the number of included sessions and the totals for declarer games.
Its average game value is calculated across all declarer games, not as the mean of the
players' averages. Because tied winners each receive a win, individual tournament wins
can add up to more than the number of sessions.</p>`,
};

export const getHelpText = (locale) => locale.toLowerCase().startsWith("de") ? help.de : help.en;
