import {
  Microscope,
  Projector,
  Volleyball,
  Presentation,
  Armchair,
  Box,
} from "lucide-react";
export type User = { name: string; email: string; role: string };
export type Resource = {
  id: number;
  name: string;
  category: string;
  capacity: number;
  location: string;
  busy?: string;
  active: boolean;
  total: string;
};
export type Range = { starts: string; ends: string };
export type Booking = Range & {
  id: number;
  name: string;
  email: string;
  location: string;
  status: string;
  checked: string;
};
export const icons = {
  Laboratory: Microscope,
  Equipment: Projector,
  Sports: Volleyball,
  "Seminar hall": Presentation,
  "Meeting room": Armchair,
  Other: Box,
};
export const categories = Object.keys(icons);
export const fmt = (d: string) =>
  new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
export const time = (d: string) =>
  new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export function local(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export async function api(path: string, body?: unknown) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401 && path !== "login")
      window.dispatchEvent(new Event("signedout"));
    throw Error(data.error);
  }
  return data;
}
