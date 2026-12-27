import { useState } from "react";
import {
  CalendarDays,
  UserRound,
  Settings2,
  ScanLine,
  Search,
} from "lucide-react";
import "./audit.css";

type Entry = {
  id: string;
  action: string;
  created: string;
  actor_name: string | null;
  email: string | null;
  resource_name: string | null;
  booking_id: number | null;
  booked_for: string | null;
  supervisor_name: string | null;
  target_email: string | null;
  detail: {
    active?: boolean;
    role?: string;
    restricted?: boolean;
    resources?: { name: string }[];
    before?: { requested?: boolean };
  };
};
const labels: Record<string, string> = {
  confirmed: "Confirmed",
  pending: "Pending approval",
  waiting: "Waitlisted",
  cancelled: "Cancelled",
  expired: "Expired",
  rejected: "Rejected",
  "check-in": "Checked in",
  register: "Registered",
  provision: "Provisioned",
  "faculty request": "Requested",
  supervision: "Updated",
  "demo supervision": "Assigned",
};
function describe(e: Entry) {
  const d = e.detail;
  let title = e.resource_name || "Booking";
  let status = labels[e.action] || "Recorded";
  let note = e.booking_id ? "Booking #" + e.booking_id : "";
  if (e.booked_for && e.booked_for !== e.email)
    note += " · For " + e.booked_for;
  switch (e.action) {
    case "supervision":
      note =
        (e.supervisor_name
          ? "Supervisor · " + e.supervisor_name
          : "No faculty supervisor") +
        " · " +
        (d.restricted ? "Approval required" : "Open booking");
      break;
    case "demo supervision":
      title = "Demo supervision";
      note = d.resources?.map((r) => r.name).join(", ") || "";
      break;
    case "resource":
      status = d.active ? "Active" : "Archived";
      note = "Resource settings saved";
      break;
    case "faculty request":
      title = "Faculty access";
      note = "Student requested faculty privileges";
      break;
    case "user access":
      title = "Account permissions";
      note = [e.target_email, d.role === "admin" ? "Administrator" : d.role]
        .filter(Boolean)
        .join(" · ");
      status = !d.active
        ? "Disabled"
        : d.before?.requested && d.role === "student"
          ? "Request declined"
          : "Active";
      break;
    case "register":
      title = "Student account";
      note = "New registration";
      break;
    case "provision":
      title = "Staff account";
      note = d.role === "admin" ? "Administrator" : "Faculty";
      break;
    default:
      if (!e.booking_id) title = e.action.replaceAll("_", " ");
  }
  return { title, note, status };
}
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const time = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
export function AuditLog({ events }: { events: Entry[] }) {
  const [search, setSearch] = useState("");
  const rows = events
    .map((e) => ({ e, ...describe(e) }))
    .filter(({ e, title, note, status }) =>
      [title, note, status, e.actor_name, e.email, e.action]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    );
  return (
    <div className="activity">
      <div className="row tools">
        <p>
          {rows.length} of {events.length} recent events · Local time
        </p>
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search audit log"
            placeholder="Person, resource, ID or status"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <div className="activityList">
        <div className="activityGrid headings" aria-hidden="true">
          <small>Activity</small>
          <small>Performed by</small>
          <small>Status</small>
          <small>Date & time</small>
        </div>
        {rows.map(({ e, title, note, status }) => {
          const Icon =
            e.action === "check-in"
              ? ScanLine
              : e.booking_id
                ? CalendarDays
                : e.resource_name
                  ? Settings2
                  : UserRound;
          const when = new Date(e.created);
          return (
            <section key={e.id} className="activityGrid event">
              <div className="eventTitle">
                <i>
                  <Icon size={19} />
                </i>
                <div>
                  <strong>{title}</strong>
                  {note && <p>{note}</p>}
                </div>
              </div>
              <div className="eventActor">
                <strong>{e.actor_name || e.email || "CampusGrid"}</strong>
                {e.email && <p>{e.email}</p>}
              </div>
              <span className="eventBadge" data-status={status}>
                {status}
              </span>
              <time dateTime={e.created}>
                {date.format(when)}
                <span>{time.format(when)}</span>
              </time>
            </section>
          );
        })}
        {!rows.length && (
          <p className="p-5">
            {search ? "No events match this search." : "No recent activity."}
          </p>
        )}
      </div>
    </div>
  );
}
