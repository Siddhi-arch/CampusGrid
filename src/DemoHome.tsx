import { Dashboard, Brand } from "./Dashboard";
import { demoUser, resetDemo } from "./demo";
import { ArrowRight, GraduationCap, ShieldCheck, BookOpen } from "lucide-react";
export default function DemoHome({ children }: { children: React.ReactNode }) {
  const user = demoUser();
  if (user) return <Dashboard user={user} />;
  return (
    <main className="login">
      <section>
        <Brand />
        <div>
          <small>Interactive demo</small>
          <h1>
            One campus.
            <br />
            Three roles.
          </h1>
          <p>
            Request a lab as a student, approve it as faculty and follow the
            audit trail as an administrator.
          </p>
        </div>
        {children}
      </section>
      <div className="m-auto w-[min(420px,90%)] py-8">
        <small>CampusGrid · Sample workspace</small>
        <h2>Choose a dashboard</h2>
        <p>Changes stay in this browser. Use sample data only.</p>
        {["Student", "Faculty", "Administrator"].map((role, i) => {
          const Icon = [GraduationCap, BookOpen, ShieldCheck][i];
          return (
            <a
              key={role}
              className="panel my-4 flex gap-3 items-center hover:border-blue-500"
              href={"?role=" + (i + 1)}
            >
              <Icon className="text-blue-600 shrink-0" />
              <div className="grow">
                <strong>{role}</strong>
                <p>
                  {
                    [
                      "Explore and reserve resources",
                      "Approve requests and scan passes",
                      "View reports and manage resources",
                    ][i]
                  }
                </p>
              </div>
              <ArrowRight size={18} />
            </a>
          );
        })}
        <div className="row">
          <a className="text-blue-700 font-semibold" href="./tour/">
            Guided tour
          </a>
          <a
            className="text-blue-700 font-semibold"
            href="https://github.com/Siddhi-arch/CampusGrid"
          >
            GitHub
          </a>
          <button onClick={resetDemo}>Reset demo</button>
        </div>
      </div>
    </main>
  );
}
