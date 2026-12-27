# CampusGrid engineering rules
Work inside this repository. Keep secrets, local data and generated output out of Git.
Use npm ci and Node 24. Run npm run build and npm test before handoff. Integration and load tests require dedicated disposable databases.
Preserve PostgreSQL exclusion and half-open time ranges. Lock the resource before mutating bookings or the queue. Record changes, evidence and limitations in docs/DEVELOPMENT_LOG.md.
