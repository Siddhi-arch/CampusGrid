import React, { useState as state, useEffect as effect } from "react";
import { X, Clock, ArrowRight } from "lucide-react";
import {
  api,
  local,
  fmt,
  time,
  categories,
  type User,
  type Resource,
  type Range,
} from "./api";
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  effect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal"
      >
        <div className="row">
          <h3>{title}</h3>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
export function Calendar({
  user,
  resource,
  rev,
  done,
}: {
  user: User;
  resource: Resource;
  rev: number;
  done: (s: string) => void;
}) {
  const [purpose, kind] = state("standard"),
    [weeks, repeat] = state(1);
  const manager = user.role === "admin" || user.id === resource.supervisor;
  const restricted = resource.restricted && !manager;
  const priority = purpose === "exam" || purpose === "official";
  const initial = new Date(Math.ceil((Date.now() + 60000) / 1800000) * 1800000);
  const [day, date] = state(local(initial)),
    [start, set] = state(initial.toTimeString().slice(0, 5)),
    [duration, length] = state(60),
    [busy, list] = state<Range[]>([]),
    [error, fail] = state(""),
    [pending, send] = state(false);
  const begins = new Date(day + "T" + start),
    ends = new Date(+begins + duration * 60000);
  const occupied = busy.some(
    (b) => Date.parse(b.starts) < +ends && Date.parse(b.ends) > +begins,
  );
  const midnight = new Date(day + "T00:00");
  function offset(i: number) {
    const d = new Date(midnight);
    d.setDate(d.getDate() + i);
    return d;
  }
  effect(() => {
    let current = true;
    const fetchDay = async () => {
      const ranges: Range[] = [];
      for (let from = +midnight; from < +offset(1); from += 86400000) {
        const query = new URLSearchParams({
          rid: String(resource.id),
          starts: new Date(from).toISOString(),
          ends: new Date(Math.min(from + 86400000, +offset(1))).toISOString(),
        });
        ranges.push(...(await api("availability?" + query)));
      }
      if (current) list(ranges);
    };
    fetchDay().catch((e) => fail(String(e)));
    return () => {
      current = false;
    };
  }, [day, rev]);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        send(true);
        try {
          const b = await api("bookings", {
            rid: resource.id,
            starts: begins.toISOString(),
            ends: ends.toISOString(),
            purpose,
            weeks: purpose === "class" ? weeks : 1,
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            wait: occupied,
          });
          done(
            b.status === "pending"
              ? b.count + " request(s) sent for approval"
              : b.count > 1
                ? b.count + " weekly classes reserved"
                : b.status === "confirmed"
                  ? "Reservation confirmed"
                  : "Added to waiting list",
          );
        } catch (e) {
          fail(String(e));
        } finally {
          send(false);
        }
      }}
    >
      <p>
        {resource.location} · Capacity {resource.capacity}
      </p>
      {restricted && (
        <p className="mt-3">
          This lab requires approval. A request does not hold the slot.
        </p>
      )}
      {user.role !== "student" && (
        <label>
          Reservation type
          <select value={purpose} onChange={(e) => kind(e.target.value)}>
            <option value="standard">Standard booking</option>
            <option value="class">Weekly class</option>
            {manager && (
              <>
                <option value="exam">Priority · Examination</option>
                <option value="official">Priority · Official event</option>
              </>
            )}
          </select>
        </label>
      )}
      {purpose === "class" && (
        <label>
          Number of weeks
          <select
            value={weeks}
            onChange={(e) => repeat(Number(e.target.value))}
          >
            {Array.from({ length: 16 }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
        </label>
      )}
      {priority && (
        <p>
          Reserves an open time before pending requests. Confirmed bookings are
          protected.
        </p>
      )}
      <label>
        Reservation date
        <input
          type="date"
          min={local(new Date())}
          value={day}
          onChange={(e) => {
            if (e.target.value) date(e.target.value);
          }}
        />
      </label>
      <div className="days">
        {Array.from({ length: 7 }, (_, i) => (
          <button
            type="button"
            key={i}
            className={i === 0 ? "active" : ""}
            onClick={() => date(local(offset(i)))}
          >
            {offset(i).toLocaleDateString([], { weekday: "short" })}
            <strong>{offset(i).getDate()}</strong>
          </button>
        ))}
      </div>
      <p>
        <Clock />{" "}
        {busy.length ? "Reserved times" : "No reserved times for this day"}
      </p>
      {busy.map((b) => (
        <button
          className="busy"
          type="button"
          key={b.starts}
          onClick={() =>
            set(
              new Date(Math.max(+midnight, Date.parse(b.starts)))
                .toTimeString()
                .slice(0, 5),
            )
          }
        >
          {time(b.starts)} – {time(b.ends)}{" "}
          {["exam", "official"].includes(b.purpose || "") ? b.purpose : ""}
        </button>
      ))}
      <div className="grid grid-cols-2 gap-3">
        <label>
          Start time
          <input
            type="time"
            value={start}
            required
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Duration
          <select
            value={duration}
            onChange={(e) => length(Number(e.target.value))}
          >
            {[30, 60, 90, 120, 180, 240].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>Ends {isNaN(+ends) ? "—" : fmt(ends.toISOString())} · Local time</p>
      {error && <p role="alert">{error}</p>}
      <button
        className="primary w-full mt-5"
        disabled={
          (occupied && (priority || (purpose === "class" && weeks > 1))) ||
          pending ||
          +begins <= Date.now() ||
          +ends > +offset(1)
        }
      >
        {+begins <= Date.now()
          ? "Select a future time"
          : +ends > +offset(1)
            ? "Choose a shorter slot"
            : occupied && (priority || (purpose === "class" && weeks > 1))
              ? "Choose an open slot"
              : restricted
                ? "Request approval"
                : priority
                  ? "Reserve priority slot"
                  : occupied
                    ? "Join waiting list"
                    : "Confirm booking"}
        <ArrowRight size={18} />
      </button>
    </form>
  );
}
export function Editor({
  data,
  done,
}: {
  data: Partial<Resource>;
  done: () => void;
}) {
  const [error, fail] = state("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        try {
          await api("resources" + (data.id ? "/" + data.id : ""), {
            ...Object.fromEntries(form),
            active: form.has("active"),
          });
          done();
        } catch (e) {
          fail(String(e));
        }
      }}
    >
      <label>
        Name
        <input name="name" required defaultValue={data.name} />
      </label>
      <label>
        Category
        <select name="category" defaultValue={data.category}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Location
        <input name="location" defaultValue={data.location} required />
      </label>
      <label>
        Capacity
        <input
          name="capacity"
          type="number"
          min="1"
          defaultValue={data.capacity || 1}
          required
        />
      </label>
      <label>
        <input
          type="checkbox"
          name="active"
          defaultChecked={data.active ?? true}
        />{" "}
        Active
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary">Save resource</button>
    </form>
  );
}
export function Scanner() {
  const [secret, set] = state(""),
    [msg, say] = state(""),
    [camera, open] = state(false);
  async function verify(code: string) {
    open(false);
    try {
      const b = await api("check-in", { secret: code });
      say("Checked in · Booking #" + b.id);
      set("");
    } catch (e) {
      say(String(e));
    }
  }
  effect(() => {
    if (!camera) return;
    let stopped = false,
      controls: { stop: () => void } | undefined;
    import("@zxing/browser")
      .then(async ({ BrowserQRCodeReader }) => {
        if (stopped) return;
        controls = await new BrowserQRCodeReader().decodeFromVideoDevice(
          undefined,
          "camera",
          (result, _, c) => {
            if (result && !stopped) {
              stopped = true;
              c.stop();
              verify(result.getText());
            }
          },
        );
        if (stopped) controls.stop();
      })
      .catch(() => {
        say("Camera unavailable. Paste the pass code below.");
        open(false);
      });
    return () => {
      stopped = true;
      controls?.stop();
    };
  }, [camera]);
  return (
    <section className="panel max-w-lg">
      <video hidden={!camera} id="camera" />
      <button className="primary" onClick={() => open(!camera)}>
        {camera ? "Stop camera" : "Scan QR code"}
      </button>
      <label>
        Single-use pass code
        <input value={secret} onChange={(e) => set(e.target.value)} />
      </label>
      <button className="outline" onClick={() => verify(secret)}>
        Check in
      </button>
      <p role="status">{msg}</p>
    </section>
  );
}
