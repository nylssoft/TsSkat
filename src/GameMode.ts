const messages = {
    en: {
        choose: "Choose how to play",
        multiplayer: "Multiplayer",
        computerDescription: "Play against two computer players. No login required.",
        multiplayerDescription: "Join a table with other players. A player name is required.",
    },
    de: {
        choose: "Wähle, wie du spielen möchtest",
        multiplayer: "Mehrspieler",
        computerDescription: "Spiele gegen zwei Computer-Spieler. Keine Anmeldung erforderlich.",
        multiplayerDescription: "Spiele mit anderen Spielern an einem Tisch. Ein Spielername ist erforderlich.",
    },
};

export function gameModeMessage(key: keyof typeof messages.en, locale: string): string {
    return messages[locale.toLowerCase().startsWith("de") ? "de" : "en"][key];
}
