import { useState } from "react";
import { api } from "./api";
export function Recovery({
  initial,
  back,
}: {
  initial: string;
  back: () => void;
}) {
  const [kind, choose] = useState(
    initial.startsWith("#verify=") ? "verify" : "reset",
  );
  const code = initial.split("=")[1];
  const [message, say] = useState(""),
    [busy, setBusy] = useState(false),
    [done, finish] = useState(false);
  const title = kind === "reset" ? "Reset password" : "Verify email";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setBusy(true);
        try {
          if (code)
            await api("access/complete", {
              kind,
              code,
              password: form.get("password"),
            });
          else await api("access/request", { kind, email: form.get("email") });
          say(
            code
              ? "Success. Sign in to continue."
              : "If eligible, your email will receive a link valid for 20 minutes.",
          );
          finish(true);
        } catch (e) {
          say(String(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>{title}</h2>
      {!done && (
        <>
          {!code ? (
            <label>
              Email address
              <input name="email" type="email" required autoComplete="email" />
            </label>
          ) : kind === "reset" ? (
            <label>
              New password
              <input
                type="password"
                name="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
          ) : (
            <p>Confirm ownership of the email that received this link.</p>
          )}
          <button className="primary w-full mt-4" disabled={busy}>
            {code ? title : "Send email"}
          </button>
          {!code && (
            <button
              className="link w-full"
              type="button"
              onClick={() => {
                choose(kind === "reset" ? "verify" : "reset");
                say("");
              }}
            >
              {kind === "reset"
                ? "Resend verification email"
                : "Reset password instead"}
            </button>
          )}
        </>
      )}
      {message && (
        <p role="status" className="mt-4">
          {message}
        </p>
      )}
      <button type="button" onClick={back} className="link w-full">
        Back to sign in
      </button>
    </form>
  );
}
