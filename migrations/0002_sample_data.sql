-- Sample data for the fictional firm Cedar Row Advisory. Skip this file in production.
INSERT INTO clients (slug, name) VALUES
  ('client-alpha', 'Client Alpha'),
  ('client-bravo', 'Client Bravo');

INSERT INTO open_items (client_id, title, owner, due, source) VALUES
  (1, 'Send revised engagement letter', 'Dana', '2026-12-04', 'Weekly call 2026-11-30'),
  (1, 'Confirm board meeting date', 'Client Alpha CEO', '2026-12-02', 'Email 2026-11-29'),
  (2, 'Draft Q1 planning agenda', 'Marcus', '2026-12-10', 'Quarterly review 2026-11-28');

INSERT INTO events (client_id, actor, type, statement, source) VALUES
  (1, 'Dana', 'decision', 'Moved the monthly review to the first Tuesday', 'Weekly call 2026-11-30'),
  (2, 'Lee', 'fact', 'Planning session booked for 2026-12-15', 'Calendar invite 2026-11-28');
