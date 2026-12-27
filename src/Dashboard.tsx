import React, { useState as state, useEffect as effect } from "react";
import {
  Search,
  ArrowRight,
  CalendarDays,
  LayoutGrid,
  LogOut,
  ScanLine,
  ChartColumn,
  History,
  Users,
  MapPin,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Settings2,
  TicketCheck,
  Blocks,
  Box,
} from "lucide-react";
import {
  api,
  fmt,
  time,
  icons,
  categories,
  type User,
  type Resource,
  type Booking,
} from "./api";
import { Calendar, Editor, Modal, Scanner } from "./dialogs";
import { AuditLog } from "./AuditLog";
import { Accounts } from "./Accounts";
import { Management } from "./Management";
export function Brand() {
  return (
    <div className="brand">
      <Blocks size={30} /> CampusGrid
    </div>
  );
}
export function Dashboard({ user }: { user: User }) {
  const demo = import.meta.env.MODE === "demo";
  const [accounts, switcher] = state(false);
  const admin = user.role === "admin",
    staff = user.role !== "student";
  const [tab, go] = state("Explore"),
    [page, paginate] = state(1),
    [search, find] = state(""),
    [category, filter] = state("");
  const [resources, list] = state<Resource[]>([]),
    [bookings, book] = state<Booking[]>([]),
    [report, show] = state<any[]>([]);
  const [selected, select] = state<Resource>(),
    [edit, modify] = state<Partial<Resource>>(),
    [pass, display] = state<{
      url: string;
      secret: string;
      deadline: string;
    }>();
  const [message, say] = state(""),
    [rev, refresh] = state(0),
    [live, online] = state(false);
  const reload = () => refresh((n) => n + 1);
  const error = (e: unknown) => say(String(e));
  effect(() => {
    if (demo) {
      window.addEventListener("storage", reload);
      window.addEventListener("demochange", reload);
      const poll = setInterval(reload, 30000);
      return () => {
        window.removeEventListener("storage", reload);
        window.removeEventListener("demochange", reload);
        clearInterval(poll);
      };
    }
    let closed = false,
      ws: WebSocket,
      timer: number;
    function connect() {
      ws = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/live?slot=" +
          (sessionStorage.getItem("account") || ""),
      );
      ws.onopen = () => {
        online(true);
        reload();
      };
      ws.onmessage = reload;
      ws.onclose = () => {
        online(false);
        if (!closed) timer = window.setTimeout(connect, 4000);
      };
    }
    connect();
    const poll = setInterval(reload, 30000);
    return () => {
      closed = true;
      ws.close();
      clearInterval(timer);
      clearInterval(poll);
    };
  }, []);
  effect(() => {
    if (message) {
      const timer = setTimeout(() => say(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);
  const manage = tab === "Resources";
  effect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        await api("me");
        if (tab === "Explore" || manage) {
          const rows = await api(
            "resources?" +
              new URLSearchParams({
                page: String(page),
                search,
                category,
                all: manage ? "yes" : "no",
              }),
          );
          if (active) list(rows);
        }
        if (["Explore", "My bookings", "All bookings"].includes(tab)) {
          const rows = await api(
            "bookings?all=" + (tab === "All bookings" ? "yes" : "no"),
          );
          if (active) book(rows);
        }
        if (tab === "Analytics" || tab === "Audit log") {
          const rows = await api(tab === "Analytics" ? "analytics" : "audit");
          if (active) show(rows);
        }
      } catch (e) {
        if (active) error(e);
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, page, category, search, rev]);
  const nav: Record<string, typeof LayoutGrid> = {
    Explore: LayoutGrid,
    "My bookings": CalendarDays,
  };
  if (staff) {
    nav["Check-in"] = ScanLine;
    nav["Supervision"] = TicketCheck;
  }
  if (admin)
    Object.assign(nav, {
      People: Users,
      Resources: Settings2,
      "All bookings": TicketCheck,
      Analytics: ChartColumn,
      "Audit log": History,
    });
  function navigate(t: string) {
    go(t);
    show([]);
    book([]);
    list([]);
    filter("");
    find("");
    paginate(1);
  }
  const upcoming = bookings.filter(
    (b) => b.status === "confirmed" && Date.parse(b.ends) > Date.now(),
  );
  const next = upcoming[0];
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {Object.entries(nav).map(([t, Icon]) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => navigate(t)}
            >
              <Icon size={19} />
              {t}
            </button>
          ))}
        </nav>
        <button
          className="logout"
          onClick={() =>
            demo
              ? location.assign("./")
              : api("logout", {})
                  .then(() => window.dispatchEvent(new Event("signedout")))
                  .catch(error)
          }
        >
          <LogOut size={18} /> {demo ? "Exit demo" : "Sign out"}
        </button>
      </aside>
      <main className="content">
        <header>
          <span className={"status " + (live ? "" : "off")}>
            {demo
              ? "Demo · This browser only"
              : live
                ? "Live updates"
                : "Reconnecting"}
          </span>
          <button
            className="flex items-center gap-3"
            aria-label="Switch accounts"
            onClick={() => (demo ? location.assign("./") : switcher(true))}
          >
            <div className="text-right">
              <strong>{user.name}</strong>
              <p className="capitalize">{user.role}</p>
            </div>
            <b className="avatar">{user.name[0].toUpperCase()}</b>
            <span className="switchLabel">Switch account ▾</span>
          </button>
        </header>
        <article>
          <div className="row">
            <div>
              <small>
                {new Date().toLocaleDateString([], {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </small>
              <h2>
                {tab === "Explore" ? "Hello, " + user.name.split(" ")[0] : tab}
              </h2>
            </div>
            {manage && (
              <button className="primary" onClick={() => modify({})}>
                <Plus /> Add resource
              </button>
            )}
          </div>
          {tab === "Explore" && (
            <div className="banner">
              <div>
                <small>UP NEXT · {upcoming.length} UPCOMING</small>
                <h3>{next ? next.name : "Your calendar is clear"}</h3>
                <p>
                  {next
                    ? fmt(next.starts) + " · " + next.location
                    : "Choose a resource below to reserve your first slot."}
                </p>
              </div>
              <button onClick={() => navigate("My bookings")}>
                My bookings <ArrowRight size={16} />
              </button>
            </div>
          )}
          {(manage || tab === "Explore") && (
            <>
              <div className="row tools">
                <h3>{manage ? "Catalog" : "Find a resource"}</h3>
                <div className="flex gap-2 flex-wrap">
                  <label className="search">
                    <Search size={17} />
                    <input
                      aria-label="Search"
                      placeholder="Search name or location"
                      value={search}
                      onChange={(e) => {
                        find(e.target.value);
                        paginate(1);
                      }}
                    />
                  </label>
                  <select
                    aria-label="Category"
                    value={category}
                    onChange={(e) => {
                      filter(e.target.value);
                      paginate(1);
                    }}
                  >
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="cards">
                {resources.map((x) => {
                  const Icon = icons[x.category as keyof typeof icons] || Box;
                  return (
                    <button
                      className="card"
                      key={x.id}
                      onClick={() => (manage ? modify(x) : select(x))}
                    >
                      <div className="row">
                        <i
                          className={"icon c" + categories.indexOf(x.category)}
                        >
                          <Icon />
                        </i>
                        <span
                          className={
                            "status " + (!x.active || x.busy ? "off" : "")
                          }
                        >
                          {!x.active
                            ? "Archived"
                            : x.busy
                              ? "Busy until " + time(x.busy)
                              : "Available now"}
                        </span>
                      </div>
                      <small>
                        {x.category}
                        {x.restricted ? " · Restricted" : ""}
                      </small>
                      <h3>{x.name}</h3>
                      <p>
                        <MapPin />
                        {x.location}
                      </p>
                      <div className="row foot">
                        <p>
                          <Users />
                          Capacity {x.capacity}
                        </p>
                        {manage ? <Pencil /> : <ArrowRight />}
                      </div>
                    </button>
                  );
                })}
              </div>
              {!resources.length && <p>No matching resources.</p>}
              <div className="pager">
                <button
                  aria-label="Previous"
                  disabled={page === 1}
                  onClick={() => paginate(page - 1)}
                >
                  <ChevronLeft />
                </button>
                {page} /{" "}
                {Math.max(1, Math.ceil(Number(resources[0]?.total || 0) / 6))}
                <button
                  aria-label="Next"
                  disabled={page * 6 >= Number(resources[0]?.total || 0)}
                  onClick={() => paginate(page + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </>
          )}
          {tab.endsWith("bookings") && (
            <div className="stack">
              {!bookings.length && <p>No reservations yet.</p>}
              {bookings.map((b) => {
                const active =
                  Date.parse(b.ends) > Date.now() &&
                  !b.checked &&
                  ["confirmed", "waiting", "pending"].includes(b.status);
                return (
                  <section key={b.id} className="panel row">
                    <div>
                      <small>
                        #{b.id} ·{" "}
                        {b.checked
                          ? "Checked in"
                          : !active && b.status === "confirmed"
                            ? "Completed"
                            : b.status}
                      </small>
                      <h3>{b.name}</h3>
                      {b.purpose !== "standard" && (
                        <small>
                          {b.purpose} {b.series ? " · Weekly" : ""}
                        </small>
                      )}
                      <p>
                        {fmt(b.starts)} – {fmt(b.ends)}
                      </p>
                      <p>
                        {b.location} · {b.email}
                      </p>
                    </div>
                    {active && (
                      <div className="flex gap-2">
                        {b.email === user.email && b.status === "confirmed" && (
                          <button
                            className="primary"
                            onClick={async () => {
                              try {
                                const p = await api(
                                  "bookings/" + b.id + "/pass",
                                  {},
                                );
                                display({
                                  ...p,
                                  url: await (
                                    await import("qrcode")
                                  ).toDataURL(p.secret, { width: 300 }),
                                });
                              } catch (e) {
                                error(e);
                              }
                            }}
                          >
                            Get QR pass
                          </button>
                        )}
                        <button
                          className="outline"
                          onClick={() =>
                            confirm("Cancel booking #" + b.id + "?") &&
                            api("bookings/" + b.id + "/cancel", {})
                              .then(reload)
                              .catch(error)
                          }
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
          {(tab === "People" || tab === "Supervision") && (
            <Management
              user={user}
              tab={tab}
              rev={rev}
              reload={reload}
              say={say}
            />
          )}
          {tab === "Check-in" && <Scanner />}
          {tab === "Analytics" && (
            <div className="stack">
              <p>
                Reserved hours over the past 30 days · 720 hours per resource
              </p>
              {report.map((x) => (
                <div className="panel" key={x.name}>
                  <div className="row">
                    <strong>{x.name}</strong>
                    {x.hours} h · {(x.hours / 7.2).toFixed(2)}%
                  </div>
                  <progress max={720} value={x.hours} />
                  <p>
                    {x.bookings} bookings · {x.visits} check-ins
                  </p>
                </div>
              ))}
            </div>
          )}
          {tab === "Audit log" && <AuditLog events={report} />}
        </article>
      </main>
      {accounts && (
        <Modal title="Switch account" close={() => switcher(false)}>
          <Accounts />
          <button
            className="primary w-full mt-4"
            onClick={() => window.open("/?add", "_blank", "noopener")}
          >
            Add account in new tab
          </button>
          {!staff && (
            <button
              className="link w-full"
              disabled={user.requested}
              onClick={() =>
                api("faculty-request", {})
                  .then(() => location.reload())
                  .catch(error)
              }
            >
              {user.requested
                ? "Faculty access requested"
                : "Request faculty access"}
            </button>
          )}
        </Modal>
      )}
      {selected && (
        <Modal close={() => select(undefined)} title={selected.name}>
          <Calendar
            user={user}
            resource={resources.find((x) => x.id === selected.id) ?? selected}
            rev={rev}
            done={(s) => {
              select(undefined);
              say(s);
              reload();
            }}
          />
        </Modal>
      )}
      {edit && (
        <Modal
          title={edit.name || "New resource"}
          close={() => modify(undefined)}
        >
          <Editor
            data={edit}
            done={() => {
              modify(undefined);
              reload();
            }}
          />
        </Modal>
      )}
      {pass && (
        <Modal title="Check-in pass" close={() => display(undefined)}>
          <img className="mx-auto" src={pass.url} alt="Single-use ticket" />
          <p>Show staff before {time(pass.deadline)}. This code works once.</p>
          <button
            className="outline mt-3"
            onClick={() =>
              navigator.clipboard
                .writeText(pass.secret)
                .then(() => say("Copied"))
                .catch(error)
            }
          >
            Copy code
          </button>
        </Modal>
      )}
      {message && (
        <button role="status" className="toast" onClick={() => say("")}>
          {message}
          <X size={16} />
        </button>
      )}
    </div>
  );
}
