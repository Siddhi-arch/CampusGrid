import React, { useState as state, useEffect as effect } from "react";
import { ArrowRight } from "lucide-react";
import { createRoot } from "react-dom/client";
import { Dashboard, Brand } from "./Dashboard";
import { api, type User } from "./api";
import "./styles.css";
import { Accounts } from "./Accounts";
import { Recovery } from "./Recovery";
const link = /^#(reset|verify)=[a-f0-9]{64}$/.test(location.hash)
  ? location.hash
  : "";
if (link) history.replaceState(null, "", "/");
function Login({ setUser }: { setUser: (u: User) => void }) {
  const [recover, open] = state(Boolean(link));
  const [register, toggle] = state(false),
    [error, fail] = state(""),
    [busy, set] = state(false);
  return (
    <main className="login">
      <section>
        <Brand />
        <div>
          <small>YOUR CAMPUS · ONE CALENDAR</small>
          <h1>
            Find a space.
            <br />
            Make it yours.
          </h1>
          <p>
            Reserve labs, equipment, meeting rooms and courts across campus.
          </p>
        </div>
        <Campus />
      </section>
      {recover ? (
        <Recovery
          initial={link}
          back={() => {
            if (link) location.replace("/");
            else open(false);
          }}
        />
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            set(true);
            try {
              const result = await api(register ? "register" : "login", {
                ...Object.fromEntries(new FormData(e.currentTarget)),
                requestFaculty: new FormData(e.currentTarget).has(
                  "requestFaculty",
                ),
              });
              if (result.verificationPending) {
                toggle(false);
                fail(
                  "Check your email to verify your account before signing in.",
                );
              } else setUser(result);
            } catch (e) {
              fail(String(e));
            } finally {
              set(false);
            }
          }}
        >
          <h2>{register ? "Create account" : "Welcome back"}</h2>
          <p>
            {register
              ? "Register for student access."
              : "Sign in to your campus workspace."}
          </p>
          {register && (
            <label>
              Full name
              <input name="name" minLength={2} required autoComplete="name" />
            </label>
          )}
          <label>
            Email address
            <input
              type="email"
              name="email"
              placeholder="you@campus.edu"
              required
              autoComplete="email"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              placeholder="At least 12 characters"
              minLength={12}
              maxLength={128}
              required
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {register && (
            <label>
              <input type="checkbox" name="requestFaculty" /> Request faculty
              access for admin review
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary w-full" disabled={busy}>
            {register ? "Create account" : "Sign in"}
            <ArrowRight size={18} />
          </button>
          <button
            type="button"
            className="link w-full"
            onClick={() => {
              toggle(!register);
              fail("");
            }}
          >
            {register
              ? "Already registered? Sign in"
              : "New here? Create account"}
          </button>
          {!register && (
            <>
              <button
                type="button"
                className="link w-full"
                onClick={() => open(true)}
              >
                Forgot password or need verification?
              </button>
              <Accounts />
            </>
          )}
        </form>
      )}
    </main>
  );
}
function Campus() {
  return (
    <svg className="campus" viewBox="0 0 660 265" aria-hidden="true">
      <circle cx="480" cy="124" r="112" fill="#ffcf85" />
      <path fill="#668af8" d="M0 180L155 127L341 196L660 100V265H0Z" />
      {[20, 432].map((x) => (
        <g key={x} transform={"translate(" + x + " 130)"}>
          <rect width="203" height="135" fill="#e4edff" />
          {Array.from({ length: 14 }, (_, i) => (
            <rect
              key={i}
              width="15"
              height="34"
              x={12 + (i % 7) * 27}
              y={17 + Math.floor(i / 7) * 53}
              fill="#3655bb"
            />
          ))}
        </g>
      ))}
      <path fill="#fff7e8" d="M190 265V92L329 21L470 92V265Z" />
      <path fill="#223b91" d="M172 98L329 14L488 98Z" />
      <circle cx="330" cy="65" r="17" fill="white" />
      <path
        d="M330 54V65L338 69"
        stroke="#17265a"
        strokeWidth="3"
        fill="none"
      />
      {[212, 254, 296, 338, 380, 422].map((x) => (
        <rect key={x} x={x} y="112" width="26" height="130" fill="#3655bb" />
      ))}
      <path stroke="white" strokeWidth="12" d="M180 244H480M164 260H496" />
      {[38, 119, 550, 620].map((x) => (
        <g key={x}>
          <ellipse
            cx={x}
            cy="194"
            rx="33"
            ry={x % 2 ? 47 : 67}
            fill="#45caba"
          />
          <path stroke="#173c71" strokeWidth="5" d={"M" + x + " 265v-80"} />
        </g>
      ))}
    </svg>
  );
}
function App() {
  const [user, update] = state<User | null>(),
    [offline, setOffline] = state(false);
  effect(() => {
    const clear = () => update(null);
    window.addEventListener("signedout", clear);
    return () => window.removeEventListener("signedout", clear);
  }, []);
  effect(() => {
    if (link) {
      update(null);
      return;
    }
    if (location.search === "?add") {
      sessionStorage.removeItem("account");
      history.replaceState(null, "", "/");
      update(null);
      return;
    }
    api("me")
      .then(update)
      .catch(() => {
        setOffline(true);
      });
  }, []);
  return user ? (
    <Dashboard user={user} />
  ) : user === null ? (
    <Login setUser={update} />
  ) : (
    <div className="p-10">
      {offline ? "Connection failed. Reload to retry." : "Loading…"}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
if (import.meta.env.MODE === "demo") {
  import("./DemoHome").then(({ default: DemoHome }) =>
    root.render(
      <DemoHome>
        <Campus />
      </DemoHome>,
    ),
  );
} else root.render(<App />);
