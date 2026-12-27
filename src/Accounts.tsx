import { useEffect as effect, useState as state } from "react";
import { api, type User } from "./api";
export function Accounts() {
  const [accounts, show] = state<(User & { slot: string })[]>([]);
  effect(() => {
    const load = () =>
      api("accounts")
        .then(show)
        .catch(() => {});
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);
  return accounts.length ? (
    <div className="accountList">
      <small>Signed in on this browser</small>
      {accounts.map((a) => (
        <button
          type="button"
          key={a.slot}
          onClick={() => {
            sessionStorage.setItem("account", a.slot);
            location.replace("/");
          }}
        >
          <span>{a.email}</span>
          <b>{a.role}</b>
        </button>
      ))}
    </div>
  ) : null;
}
