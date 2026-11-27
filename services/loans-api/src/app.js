// Express app for the Loan entity. The repository is injected so the app can be tested without a database.
const express = require('express');
const { validateCreate, validateUpdate, STATUSES } = require('./validate');

// A loan is overdue when it is still borrowed after its due date. This is computed, not stored.
function present(loan) {
  const today = new Date().toISOString().slice(0, 10);
  return { ...loan, is_overdue: loan.status === 'borrowed' && loan.due_date < today };
}

function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function createApp(repo) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', async (req, res) => {
    try {
      await repo.ping();
      res.json({ status: 'ok', database: 'reachable' });
    } catch (err) {
      res.status(503).json({ status: 'degraded', database: 'unreachable' });
    }
  });

  // CREATE
  app.post('/loans', async (req, res, next) => {
    try {
      const { value, error } = validateCreate(req.body);
      if (error) return res.status(400).json({ error });
      const loan = await repo.create(value);
      res.status(201).location(`/loans/${loan.id}`).json(present(loan));
    } catch (err) { next(err); }
  });

  // READ (list, optional ?status=borrowed|returned)
  app.get('/loans', async (req, res, next) => {
    try {
      const { status } = req.query;
      if (status !== undefined && !STATUSES.includes(status)) {
        return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
      }
      const loans = await repo.list(status);
      res.json(loans.map(present));
    } catch (err) { next(err); }
  });

  // READ (single)
  app.get('/loans/:id', async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
      const loan = await repo.get(id);
      if (!loan) return res.status(404).json({ error: 'loan not found' });
      res.json(present(loan));
    } catch (err) { next(err); }
  });

  // UPDATE (extend due date, change quantity/notes, or mark as returned)
  app.put('/loans/:id', async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
      const existing = await repo.get(id);
      if (!existing) return res.status(404).json({ error: 'loan not found' });
      const { value, error } = validateUpdate(req.body, existing);
      if (error) return res.status(existing.status === 'returned' ? 409 : 400).json({ error });
      const loan = await repo.update(id, value);
      res.json(present(loan));
    } catch (err) { next(err); }
  });

  // DELETE
  app.delete('/loans/:id', async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      if (!id) return res.status(400).json({ error: 'id must be a positive integer' });
      const deleted = await repo.remove(id);
      if (!deleted) return res.status(404).json({ error: 'loan not found' });
      res.status(204).end();
    } catch (err) { next(err); }
  });

  app.use((req, res) => res.status(404).json({ error: 'route not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

module.exports = { createApp };
