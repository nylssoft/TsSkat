const messages = {
    en: {
        missingSession: "Portal sign-in was not completed. Please try again.",
        wrongAccount: "You signed in with a different account. Sign out in the portal and sign in with the requested Skat name.",
        noTicket: "Could not join the Skat table after signing in. Please try again.",
    },
    de: {
        missingSession: "Die Anmeldung im Portal wurde nicht abgeschlossen. Bitte versuche es erneut.",
        wrongAccount: "Du hast dich mit einem anderen Konto angemeldet. Melde dich im Portal ab und mit dem gewünschten Skat-Namen an.",
        noTicket: "Der Skat-Tisch konnte nach der Anmeldung nicht betreten werden. Bitte versuche es erneut.",
    },
};

export function portalLoginMessage(key: keyof typeof messages.en, locale: string): string {
    return messages[locale.toLowerCase().startsWith("de") ? "de" : "en"][key];
}

export function matchesPortalUsername(requested: string, authenticated: string): boolean {
    return requested.toLowerCase() === authenticated.toLowerCase();
}
