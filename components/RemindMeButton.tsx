"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";
import { useStoredLang } from "@/lib/clientStore";
import {
  applyPendingReminder,
  pendingReminder,
  saveReminder,
  setPendingReminder,
} from "@/lib/pendingReminder";

// "Per E-Mail erinnern" auf der Event-Seite.
//
// Warum hier: Besucher kommen fast nur ueber Google direkt auf /events/<slug>
// und sehen die Startseite nie — und damit auch nie, wofuer ein Konto gut ist.
// Hier fragen wir in dem Moment, in dem jemand sich fuer genau diesen Kampf
// interessiert.
//
// Angemeldet: ein Klick speichert Favorit + E-Mail-Zustimmung.
// Abgemeldet: Der Wunsch wartet im localStorage (lib/pendingReminder.ts),
// dazu eine kleine Anmeldung direkt hier, ohne Umweg ueber die Startseite.
//
// Die Mail verschickt der taegliche Cron /api/cron/notify: drei Tage vorher,
// bei knapperen Terminen beim naechsten Lauf.

const REMINDER_DAYS = 3; // wie in app/api/cron/notify/route.ts

const STRINGS = {
  en: {
    remind: "Remind me by email",
    set: "Reminder set",
    whenFar: `We'll email you ${REMINDER_DAYS} days before.`,
    whenNear: "We'll email you before it starts.",
    undo: "Undo",
    pitch: "Free account, one email before the event. No newsletter.",
    google: "Continue with Google",
    or: "or with email",
    email: "Email",
    password: "Password (min. 6 characters)",
    signup: "Create account & remind me",
    login: "Log in & remind me",
    haveAccount: "Already have an account? Log in",
    noAccount: "No account yet? Sign up",
    checkInbox: (e: string) =>
      `Almost done — confirm the link we sent to ${e}. Your reminder is saved as soon as you're signed in.`,
    legal: "By creating an account you agree to our",
    terms: "Terms of Use",
    and: "and our",
    privacy: "Privacy Policy",
    legalEnd: ".",
    error: "That didn't work. Please try again.",
  },
  de: {
    remind: "Per E-Mail erinnern",
    set: "Erinnerung gespeichert",
    whenFar: `Wir schreiben dir ${REMINDER_DAYS} Tage vorher.`,
    whenNear: "Wir schreiben dir, bevor es losgeht.",
    undo: "Rückgängig",
    pitch: "Kostenloses Konto, eine Mail vor dem Event. Kein Newsletter.",
    google: "Weiter mit Google",
    or: "oder mit E-Mail",
    email: "E-Mail",
    password: "Passwort (mind. 6 Zeichen)",
    signup: "Konto anlegen & erinnern",
    login: "Anmelden & erinnern",
    haveAccount: "Schon ein Konto? Anmelden",
    noAccount: "Noch kein Konto? Registrieren",
    checkInbox: (e: string) =>
      `Fast fertig — bestätige den Link, den wir an ${e} geschickt haben. Die Erinnerung wird gespeichert, sobald du angemeldet bist.`,
    legal: "Mit der Registrierung stimmst du unseren",
    terms: "Nutzungsbedingungen",
    and: "und unserer",
    privacy: "Datenschutzerklärung",
    legalEnd: "zu.",
    error: "Das hat nicht geklappt. Bitte versuch es noch einmal.",
  },
};

const inputClass =
  "bg-base border border-border rounded-md px-3.5 py-2.5 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent";

export default function RemindMeButton({
  eventId,
  daysLeft,
}: {
  eventId: string;
  daysLeft: number;
}) {
  const L = STRINGS[useStoredLang()];
  const [session, setSession] = useState<Session | null>(null);
  const [reminded, setReminded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  // Angemeldet: erst einen wartenden Wunsch fuer dieses Event einloesen, dann
  // nachsehen, ob die Erinnerung schon steht.
  useEffect(() => {
    if (!session) return;
    const userId = session.user.id;
    let cancelled = false;
    (async () => {
      if (pendingReminder() === eventId) await applyPendingReminder(userId);
      const { data } = await supabase
        .from("favorites")
        .select("value")
        .eq("type", "event")
        .eq("value", eventId)
        .maybeSingle();
      if (!cancelled) {
        setReminded(!!data);
        if (data) setOpen(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, eventId]);

  if (daysLeft < 1) return null; // Die Mail kaeme zu spaet.

  async function remind() {
    setError(null);
    if (!session) {
      setPendingReminder(eventId);
      setOpen(true);
      return;
    }
    setBusy(true);
    const ok = await saveReminder(session.user.id, eventId);
    setBusy(false);
    if (ok) setReminded(true);
    else setError(L.error);
  }

  async function undo() {
    if (!session) return;
    setBusy(true);
    const { error: e } = await supabase
      .from("favorites")
      .delete()
      .eq("user_id", session.user.id)
      .eq("type", "event")
      .eq("value", eventId);
    setBusy(false);
    if (!e) setReminded(false);
    else setError(L.error);
  }

  async function google() {
    setPendingReminder(eventId);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.href },
    });
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setError(null);
    setBusy(true);
    setPendingReminder(eventId);
    const res =
      mode === "signup"
        ? await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.href },
          })
        : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    // Mit Bestaetigungsmail gibt es noch keine Session; ohne loest der
    // Session-Effekt oben den Wunsch sofort ein.
    if (!res.data.session) setSentTo(email);
  }

  if (reminded) {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[13px] font-medium px-3.5 py-2 rounded-md border border-borderStrong text-text">
          ✓ {L.set}
        </span>
        <span className="text-[13px] text-muted">
          {daysLeft > REMINDER_DAYS ? L.whenFar : L.whenNear}
        </span>
        <button
          type="button"
          onClick={undo}
          disabled={busy}
          className="text-[13px] text-accentText disabled:opacity-50"
        >
          {L.undo}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-3">
      {!open && (
        <button
          type="button"
          onClick={remind}
          disabled={busy}
          className="text-[13px] font-semibold px-3.5 py-2 rounded-md bg-accent text-white disabled:opacity-50"
        >
          🔔 {L.remind}
        </button>
      )}

      {open && !session && (
        <div className="max-w-sm bg-panel border border-border rounded-lg p-4">
          {sentTo ? (
            <p className="text-[13px] text-muted leading-snug">{L.checkInbox(sentTo)}</p>
          ) : (
            <>
              <p className="text-[13px] text-muted mb-3">{L.pitch}</p>
              <button
                type="button"
                onClick={google}
                className="w-full flex items-center justify-center gap-2 bg-base border border-border rounded-md py-2.5 text-[14px] font-medium text-text hover:border-accent transition-colors mb-3"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {L.google}
              </button>
              <p className="text-[12px] text-dim text-center mb-3">{L.or}</p>
              <form onSubmit={submit} className="flex flex-col gap-2.5">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={L.email}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  placeholder={L.password}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                />
                {mode === "signup" && (
                  <p className="text-[12px] text-faint leading-snug">
                    {L.legal}{" "}
                    <Link href="/terms" className="text-accentText">
                      {L.terms}
                    </Link>{" "}
                    {L.and}{" "}
                    <Link href="/datenschutz" className="text-accentText">
                      {L.privacy}
                    </Link>{" "}
                    {L.legalEnd}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="bg-accent text-white text-[14px] font-semibold rounded-md py-2.5 disabled:opacity-50"
                >
                  {mode === "signup" ? L.signup : L.login}
                </button>
                <button
                  type="button"
                  onClick={() => setMode(mode === "signup" ? "login" : "signup")}
                  className="text-[13px] text-accentText"
                >
                  {mode === "signup" ? L.haveAccount : L.noAccount}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {error && <p className="text-[13px] text-accentText mt-2">{error}</p>}
    </div>
  );
}
