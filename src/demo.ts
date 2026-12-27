/** Standalone Pages build only. All identities and operations are simulated, never sent to the API. */
import type { User, Resource, Booking } from "./api";
type Item = Booking & {
  uid: number;
  rid: number;
  ticket?: string;
  deadline?: string;
};
type Person = User & { active: boolean };
type Data = {
  users: Person[];
  resources: Resource[];
  bookings: Item[];
  events: Record<string, unknown>[];
};
const key = "campusgrid.demo.v1";
const minute = 60000;
const iso = (t: number) => new Date(t).toISOString();
function fresh(): Data {
  const users = ["student", "faculty", "admin", "visitor"].map((role, i) => ({
    id: i + 1,
    name: ["Asha Rao", "Mira Sen", "Campus Admin", "Kabir Shah"][i],
    role: i === 3 ? "student" : role,
    email: role + "@example.org",
    active: true,
  }));
  const resources: Resource[] = (
    [
      ["Robotics Lab", "Laboratory", "Engineering · E204", 32],
      ["Orion Hall", "Seminar hall", "Main block · M101", 180],
      ["North Court", "Sports", "Athletics centre", 10],
      ["Design Studio", "Meeting room", "Arts · A302", 12],
      ["Cinema Camera", "Equipment", "Media desk · B12", 1],
      ["Networks Lab", "Laboratory", "Engineering · E301", 40],
      ["Maple Room", "Meeting room", "Library · L206", 8],
      ["Badminton Court", "Sports", "Indoor arena", 4],
      ["Laser Projector", "Equipment", "Media desk · B10", 1],
    ] as const
  ).map(([name, category, location, capacity], i) => ({
    id: i + 1,
    name,
    category,
    location,
    capacity,
    active: true,
    restricted: i === 5,
    supervisor: [0, 1, 4, 5].includes(i) ? 2 : null,
    total: "9",
  }));
  const data: Data = { users, resources, bookings: [], events: [] };
  const now = Date.now();
  function seed(
    uid: number,
    rid: number,
    offset: number,
    duration: number,
    status = "confirmed",
  ) {
    const { name, location } = resources[rid - 1];
    const row = {
      uid,
      rid,
      name,
      location,
      id: data.bookings.length + 1,
      email: users[uid - 1].email,
      starts: iso(now + offset * minute),
      ends: iso(now + (offset + duration) * minute),
      status,
      purpose: "standard",
      checked: offset < -600 ? iso(now + offset * minute) : "",
    };
    data.bookings.push(row);
    return row;
  }
  for (let d = 28; d > 0; d--)
    for (const r of resources)
      if (d % (1 + (r.id % 4)) === 0)
        seed(4, r.id, -d * 1440, 60 * (1 + (r.id % 3)));
  const current = seed(1, 1, -5, 120);
  seed(2, 2, 1440, 90);
  seed(1, 2, 1440, 90, "waiting");
  seed(4, 4, -15, 75);
  const pending = seed(4, 6, 2880, 60, "pending");
  for (const b of [pending, current])
    data.events.push({
      id: String(b.id),
      created: iso(now - 10 * minute),
      action: b.status,
      actor_name: users[b.uid - 1].name,
      email: b.email,
      resource_name: b.name,
      booking_id: b.id,
      detail: {},
    });
  return data;
}
function load(): Data {
  const saved = localStorage.getItem(key);
  if (saved) return JSON.parse(saved);
  const data = fresh();
  localStorage.setItem(key, JSON.stringify(data));
  return data;
}
export function resetDemo() {
  if (confirm("Restore the original examples in this browser?")) {
    localStorage.removeItem(key);
    location.replace("./");
  }
}
export const demoUser = () =>
  load().users.find(
    (u) =>
      u.id === Number(new URLSearchParams(location.search).get("role")) &&
      u.id <= 3,
  );
function requireDemo(
  test: unknown,
  message = "Unavailable in this demo",
): asserts test {
  if (!test) throw Error(message);
}
function request(path: string, body?: any): any {
  const state = load(),
    { resources, users, bookings, events } = state;
  const now = Date.now();
  const user = demoUser();
  requireDemo(user);
  const admin = user.role === "admin";
  const url = new URL(path, "https://demo.invalid/");
  const [, route, param, action] = url.pathname.split("/"),
    q = url.searchParams;
  const manager = (r: Resource) => admin || user.id === r.supervisor;
  const resource = (id: number) => resources.find((r) => r.id === id)!;
  const busy = (rid: number, start: string, end: string) =>
    bookings.some(
      (b) =>
        b.rid === rid &&
        b.status === "confirmed" &&
        b.starts < end &&
        b.ends > start,
    );
  function record(action: string, b?: Item, r?: Resource) {
    events.unshift({
      id: crypto.randomUUID(),
      created: iso(now),
      actor_name: user!.name,
      email: user!.email,
      action,
      booking_id: b?.id,
      resource_name: b?.name || r?.name,
      booked_for: b?.email,
      detail: r || {},
    });
  }
  function save(value: unknown) {
    state.events = events.slice(0, 100);
    localStorage.setItem(key, JSON.stringify(state));
    dispatchEvent(new Event("demochange"));
    return value;
  }
  for (const b of bookings)
    if (["waiting", "pending"].includes(b.status) && b.starts <= iso(now))
      b.status = "expired";
  if (route === "me") return user;
  if (route === "users") {
    requireDemo(admin);
    if (!body) return users;
    const u = users.find((u) => u.id === Number(param));
    requireDemo(
      u && u.id > 3,
      "The three demo profiles are fixed. Try editing the visitor instead.",
    );
    Object.assign(u, body);
    record("user access");
    return save({});
  }
  if (route === "resources") {
    if (body) {
      requireDemo(admin);
      const r = param
        ? resource(+param)
        : ({
            id: resources.length + 1,
            supervisor: null,
            restricted: false,
            total: "0",
          } as Resource);
      requireDemo(
        body.active ||
          !bookings.some(
            (b) =>
              b.rid === r.id &&
              b.ends > iso(now) &&
              ["pending", "waiting", "confirmed"].includes(b.status),
          ),
        "Cancel active reservations first",
      );
      Object.assign(r, body, { capacity: Number(body.capacity) });
      if (!param) resources.push(r);
      record("resource", undefined, r);
      return save(r);
    }
    const matches = resources.filter(
      (r) =>
        (r.active || q.get("all") === "yes") &&
        (!q.get("category") || r.category === q.get("category")) &&
        (r.name + " " + r.location)
          .toLowerCase()
          .includes((q.get("search") || "").toLowerCase()),
    );
    const start = (Number(q.get("page") || 1) - 1) * 6;
    return matches
      .slice(start, start + 6)
      .map((r) => ({
        ...r,
        total: String(matches.length),
        busy: bookings.find(
          (b) =>
            b.rid === r.id &&
            b.status === "confirmed" &&
            b.starts <= iso(now) &&
            b.ends > iso(now),
        )?.ends,
      }));
  }
  if (route === "availability")
    return bookings
      .filter(
        (b) =>
          b.rid === Number(q.get("rid")) &&
          b.status === "confirmed" &&
          b.starts < q.get("ends")! &&
          b.ends > q.get("starts")!,
      )
      .sort((a, b) => a.starts.localeCompare(b.starts));
  if (route === "supervision") {
    if (!body)
      return {
        resources: resources.filter((r) => r.active && manager(r)),
        requests: bookings.filter(
          (b) => b.status === "pending" && manager(resource(b.rid)),
        ),
      };
    requireDemo(admin);
    const r = resource(+param);
    Object.assign(r, body);
    record("supervision", undefined, r);
    return save({});
  }
  if (route === "bookings") {
    if (!body)
      return bookings
        .filter((b) => b.uid === user.id || (admin && q.get("all") === "yes"))
        .sort((a, b) => {
          const order = (b: Item) =>
            b.ends > iso(now) &&
            ["confirmed", "waiting", "pending"].includes(b.status)
              ? Date.parse(b.starts) - now
              : 1e13 + now - Date.parse(b.starts);
          return order(a) - order(b);
        });
    if (!param) {
      const r = resource(body.rid);
      requireDemo(r.active);
      let first;
      for (let i = 0; i < body.weeks; i++) {
        const date = new Date(body.starts);
        date.setDate(date.getDate() + 7 * i);
        const starts = date.toISOString(),
          ends = iso(+date + Date.parse(body.ends) - Date.parse(body.starts));
        requireDemo(
          +date > now && +date < now + 366 * 86400000,
          "Choose a future date within one year",
        );
        const taken = busy(r.id, starts, ends);
        requireDemo(
          !taken ||
            (body.wait &&
              body.weeks === 1 &&
              !["exam", "official"].includes(body.purpose)),
          "Time occupied. Choose another slot.",
        );
        requireDemo(
          !bookings.some(
            (b) =>
              b.uid === user.id &&
              b.rid === r.id &&
              b.starts === starts &&
              b.ends === ends &&
              ["confirmed", "waiting", "pending"].includes(b.status),
          ),
          "Already requested",
        );
        const b = {
          id: bookings.length + 1,
          uid: user.id,
          email: user.email,
          name: r.name,
          rid: r.id,
          location: r.location,
          starts,
          ends,
          checked: "",
          purpose: body.purpose,
          status:
            r.restricted && !manager(r)
              ? "pending"
              : taken
                ? "waiting"
                : "confirmed",
          series: body.weeks > 1 ? "weekly" : undefined,
        };
        bookings.push(b);
        record(b.status, b);
        first ??= b;
      }
      return save({ ...first, count: body.weeks });
    }
    const b = bookings.find((b) => b.id === +param);
    requireDemo(b && b.ends > iso(now) && !b.checked);
    if (action === "pass") {
      requireDemo(
        user.id === b.uid &&
          b.status === "confirmed" &&
          Date.parse(b.starts) - now <= 15 * minute,
        "Passes open 15 minutes before the reservation",
      );
      b.ticket =
        crypto.randomUUID().replaceAll("-", "") +
        crypto.randomUUID().replaceAll("-", "");
      b.deadline = iso(Math.min(Date.parse(b.ends), now + 5 * minute));
      return save({ secret: b.ticket, deadline: b.deadline });
    }
    if (action === "decision") {
      requireDemo(
        manager(resource(b.rid)) && user.id !== b.uid && b.status === "pending",
      );
      b.status = !body.approve
        ? "rejected"
        : busy(b.rid, b.starts, b.ends)
          ? "waiting"
          : "confirmed";
      record(b.status, b);
      return save(b);
    }
    if (action === "cancel") {
      requireDemo(
        (admin || user.id === b.uid) &&
          ["pending", "confirmed", "waiting"].includes(b.status),
      );
      b.status = "cancelled";
      record(b.status, b);
      for (const w of bookings)
        if (
          w.rid === b.rid &&
          w.status === "waiting" &&
          !busy(w.rid, w.starts, w.ends)
        ) {
          w.status = "confirmed";
          record(w.status, w);
        }
      return save({});
    }
  }
  if (route === "check-in") {
    const b = bookings.find((b) => body.secret && b.ticket === body.secret);
    requireDemo(
      b &&
        b.deadline &&
        b.deadline > iso(now) &&
        b.status === "confirmed" &&
        !b.checked,
      "Invalid, expired or already used pass",
    );
    requireDemo(
      manager(resource(b.rid)) && b.uid !== user.id,
      "Another supervisor must verify this pass",
    );
    b.checked = iso(now);
    delete b.ticket;
    record("check-in", b);
    return save({ id: b.id });
  }
  if (route === "audit" && admin) return events;
  if (route === "analytics" && admin)
    return resources
      .map((r) => {
        const from = now - 720 * 3600000;
        const list = bookings.filter(
          (b) =>
            b.rid === r.id &&
            b.status === "confirmed" &&
            Date.parse(b.starts) < now &&
            Date.parse(b.ends) > from,
        );
        const hours =
          list.reduce(
            (n, b) =>
              n +
              Math.min(now, Date.parse(b.ends)) -
              Math.max(from, Date.parse(b.starts)),
            0,
          ) / 3600000;
        return {
          name: r.name,
          hours: +hours.toFixed(2),
          bookings: list.length,
          visits: list.filter((b) => b.checked).length,
        };
      })
      .sort((a, b) => b.hours - a.hours);
  throw Error("This operation requires the full server.");
}
export const demoApi = (path: string, body?: unknown) =>
  navigator.locks
    ? navigator.locks.request(key, () => request(path, body))
    : request(path, body);
