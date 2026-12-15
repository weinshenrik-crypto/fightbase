import { supabase } from "./supabaseClient";

// "Erinnere mich"-Klick eines Besuchers ohne Konto.
//
// Der Klick passiert vor der Anmeldung, die Erinnerung kann erst danach
// gespeichert werden — dazwischen liegt ein Google-Login oder eine
// Bestaetigungsmail, also ein Seitenwechsel. Der Wunsch wartet so lange im
// localStorage. Eingeloest wird er dort, wo der Besucher nach der Anmeldung
// landet: auf der Event-Seite (RemindMeButton) oder, wenn Supabase die
// Rueckleitung dorthin nicht erlaubt und auf die Site-URL ausweicht, auf der
// Startseite (HomeClient).

const KEY = "fightbase:pending_remind";

export function setPendingReminder(eventId: string): void {
  try {
    localStorage.setItem(KEY, eventId);
  } catch {
    // Privater Modus o.ae.: Dann bleibt nur der Klick nach der Anmeldung.
  }
}

export function pendingReminder(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/**
 * Speichert die Erinnerung fuer ein Event: Favorit vom Typ "event" plus
 * E-Mail-Zustimmung. Der Klick auf "Per E-Mail erinnern" ist die Zustimmung —
 * deshalb gilt auch die Nachfrage nach dem Login (notif_prompt_seen) als
 * beantwortet.
 */
export async function saveReminder(userId: string, eventId: string): Promise<boolean> {
  const fav = await supabase
    .from("favorites")
    .upsert({ user_id: userId, type: "event", value: eventId }, { ignoreDuplicates: true });
  if (fav.error) return false;
  const prof = await supabase
    .from("profiles")
    .update({ email_notifications: true, notif_prompt_seen: true })
    .eq("id", userId);
  return !prof.error;
}

/** Loest einen wartenden Wunsch ein. Gibt die Event-ID zurueck, wenn es einen gab. */
export async function applyPendingReminder(userId: string): Promise<string | null> {
  const eventId = pendingReminder();
  if (!eventId) return null;
  const ok = await saveReminder(userId, eventId);
  if (!ok) return null; // Liegen lassen, der naechste Seitenaufruf versucht es wieder.
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  return eventId;
}
