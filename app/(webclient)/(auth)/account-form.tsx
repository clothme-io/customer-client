"use client";
import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { safeInternalPath } from "../lib/size-contract";
import styles from "../webclient.module.css";

type Mode = "register" | "forgot-password" | "reset-password";
export function AccountForm({ mode }: { mode: Mode }) {
  const register = mode === "register",
    reset = mode === "reset-password";
  const params = useSearchParams();
  const router = useRouter();
  const [token] = useState(() => params?.get("token") || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const invalid = reset && !/^[\w-]{43}$/.test(token);
  useEffect(() => {
    if (reset && window.location.search)
      window.history.replaceState(null, "", "/reset-password");
  }, [reset]);
  const action = register
    ? "Create account"
    : reset
      ? "Reset password"
      : "Send reset link";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || invalid) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") || "").trim();
    const password = String(fields.get("password") || "");
    if (reset && fields.get("confirm") !== password) {
      setError("Passwords do not match.");
      return;
    }
    const body = register
      ? {
          action: "signup",
          firstName: fields.get("firstName"),
          email,
          password,
        }
      : reset
        ? { token, newPassword: password }
        : { email };
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        register ? "/api/webclient/session" : "/api/webclient/password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          referrerPolicy: "no-referrer",
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.message || "Please try again.");
        return;
      }
      if (register) {
        router.replace(safeInternalPath(params?.get("next") || "/shop"));
        router.refresh();
      } else setDone(true);
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className={styles.authCard} method="post">
      <h1>{register ? action : "Reset your password"}</h1>
      {done ? (
        <p role="status">
          {reset
            ? "Your password has been updated. Log in with your new password."
            : "If the email matches an account, you’ll receive a reset link."}
        </p>
      ) : invalid ? (
        <p role="alert">This link is incomplete or invalid.</p>
      ) : (
        <>
          {register && (
            <label className={styles.field}>
              First name
              <input
                name="firstName"
                autoComplete="given-name"
                required
                maxLength={100}
              />
            </label>
          )}
          {!reset && (
            <label className={styles.field}>
              Email
              <input name="email" type="email" autoComplete="email" required />
            </label>
          )}
          {(register || reset) && (
            <label className={styles.field}>
              {reset ? "New password" : "Password"}
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
          )}
          {reset && (
            <label className={styles.field}>
              Confirm password
              <input
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
              />
            </label>
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <button
            className={styles.button}
            style={{ width: "100%" }}
            disabled={busy}
          >
            {busy ? "Please wait…" : action}
          </button>
        </>
      )}
      {reset && !done && (
        <p>
          <a href="/forgot-password">Request a new link</a>
        </p>
      )}
      <p style={{ textAlign: "center", marginTop: 16 }}>
        <a href="/login">Log in</a>
      </p>
    </form>
  );
}
