import { useState, useEffect } from "react";
import { api, fmt, type User, type Resource, type Booking } from "./api";
type Person = User & { active: boolean };
type Review = Booking & { uid: number };
export function Management({
  user,
  tab,
  rev,
  reload,
  say,
}: {
  user: User;
  tab: string;
  rev: number;
  reload: () => void;
  say: (s: string) => void;
}) {
  const [people, setPeople] = useState<Person[]>([]);
  const [query, search] = useState("");
  const [data, setData] = useState<{
    resources: Resource[];
    requests: Review[];
  }>({ resources: [], requests: [] });
  const admin = user.role === "admin";
  useEffect(() => {
    let active = true;
    if (admin)
      api("users")
        .then((p) => {
          if (active) setPeople(p);
        })
        .catch((e) => say(e.message));
    if (tab === "Supervision")
      api("supervision")
        .then((d) => {
          if (active) setData(d);
        })
        .catch((e) => say(e.message));
    return () => {
      active = false;
    };
  }, [rev, tab]);
  async function save(path: string, body: object) {
    try {
      const r = await api(path, body);
      say(r.status ? "Request " + r.status : "Changes saved");
      reload();
    } catch (e) {
      say(String(e));
    }
  }
  if (tab === "People")
    return (
      <div className="stack">
        <p>
          Faculty requests appear first. Changing access signs the user out.
        </p>
        <input
          type="search"
          aria-label="Find people"
          placeholder="Search name, email or role"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {people
          .filter((p) =>
            (p.name + " " + p.email + " " + p.role)
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((p) => (
            <form
              className="panel row"
              key={[p.id, p.role, p.requested, p.active].join("-")}
              onSubmit={(e) => {
                e.preventDefault();
                const v = new FormData(e.currentTarget);
                const role = String(v.get("role")),
                  active = v.has("active");
                if (
                  confirm(
                    "Save " +
                      p.email +
                      " as " +
                      role +
                      " (" +
                      (active ? "active" : "disabled") +
                      ")?" +
                      (p.requested && role === "student"
                        ? " This declines the faculty request."
                        : ""),
                  )
                )
                  save("users/" + p.id, { role, active });
              }}
            >
              <div>
                <strong>{p.name}</strong>
                <p>{p.email}</p>
                {p.requested && (
                  <span className="status off">Faculty requested</span>
                )}
              </div>
              {user.id === p.id ? (
                <small>Your account · Admin</small>
              ) : (
                <div className="controls">
                  <select
                    name="role"
                    aria-label={"Role for " + p.email}
                    defaultValue={p.role}
                  >
                    <option value="student">Student</option>
                    <option value="faculty">Faculty</option>
                    <option value="admin">Administrator</option>
                  </select>
                  <label>
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={p.active}
                    />{" "}
                    Active
                  </label>
                  <button className="outline">Save</button>
                </div>
              )}
            </form>
          ))}
      </div>
    );
  return (
    <div className="stack">
      <h3>Lab requests · {data.requests.length}</h3>
      <p>
        Approval confirms an open slot or joins the waiting list when occupied.
      </p>
      {data.requests.map((b) => (
        <section key={b.id} className="panel row">
          <div>
            <strong>
              {b.name} · {b.purpose}
            </strong>
            <p>{b.email}</p>
            <p>
              {fmt(b.starts)} – {fmt(b.ends)}
            </p>
          </div>
          {b.uid === user.id ? (
            <small>Awaiting another reviewer</small>
          ) : (
            <div className="controls">
              {[true, false].map((approve) => (
                <button
                  key={String(approve)}
                  className={approve ? "primary" : "outline"}
                  onClick={() =>
                    save("bookings/" + b.id + "/decision", { approve })
                  }
                >
                  {approve ? "Approve" : "Reject"}
                </button>
              ))}
            </div>
          )}
        </section>
      ))}
      <h3 className="mt-4">
        {admin ? "Resource assignments" : "Your assignments"}
      </h3>
      <p>
        {admin
          ? "Assign a faculty supervisor and choose which labs require approval. Administrators can review any resource."
          : "You can verify passes and reserve exam or official slots for these resources. Use Explore to book."}
      </p>
      {data.resources.length === 0 && <p>No assignments yet.</p>}
      {data.resources.map((r) => (
        <form
          className="panel row"
          key={[r.id, r.supervisor, r.restricted, people.length].join("-")}
          onSubmit={(e) => {
            e.preventDefault();
            const v = new FormData(e.currentTarget);
            save("supervision/" + r.id, {
              supervisor: Number(v.get("supervisor")) || null,
              restricted: v.has("restricted"),
            });
          }}
        >
          <div>
            <strong>{r.name}</strong>
            <p>{r.restricted ? "Approval required" : r.category}</p>
          </div>
          {admin && (
            <div className="controls">
              <select
                name="supervisor"
                aria-label={"Supervisor for " + r.name}
                defaultValue={r.supervisor || ""}
              >
                <option value="">Admin only</option>
                {people
                  .filter((p) => p.active && p.role === "faculty")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.email}
                    </option>
                  ))}
              </select>
              {r.category === "Laboratory" && (
                <label>
                  <input
                    type="checkbox"
                    name="restricted"
                    defaultChecked={r.restricted}
                  />{" "}
                  Require approval
                </label>
              )}
              <button className="outline">Save</button>
            </div>
          )}
        </form>
      ))}
    </div>
  );
}
