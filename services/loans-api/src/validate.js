// Input validation for the Loan entity. Returns { value } or { error }.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ['borrowed', 'returned'];

function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function text(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function validateCreate(body) {
  if (!body || typeof body !== 'object') return { error: 'request body must be a JSON object' };
  const errors = [];
  if (!text(body.borrower_name, 100)) errors.push('borrower_name is required (max 100 chars)');
  if (!text(body.borrower_id, 30)) errors.push('borrower_id is required (max 30 chars)');
  if (!text(body.equipment_name, 100)) errors.push('equipment_name is required (max 100 chars)');
  if (!text(body.equipment_code, 30)) errors.push('equipment_code is required (max 30 chars)');

  const quantity = body.quantity === undefined ? 1 : body.quantity;
  if (!Number.isInteger(quantity) || quantity < 1) errors.push('quantity must be an integer >= 1');

  const loanDate = body.loan_date === undefined ? today() : body.loan_date;
  if (!isValidDate(loanDate)) errors.push('loan_date must be YYYY-MM-DD');
  if (!isValidDate(body.due_date)) errors.push('due_date is required (YYYY-MM-DD)');
  else if (isValidDate(loanDate) && body.due_date < loanDate) errors.push('due_date must be on or after loan_date');

  if (body.notes !== undefined && body.notes !== null && !(typeof body.notes === 'string' && body.notes.length <= 255)) {
    errors.push('notes must be a string (max 255 chars)');
  }
  if (errors.length) return { error: errors.join('; ') };

  return {
    value: {
      borrower_name: body.borrower_name.trim(),
      borrower_id: body.borrower_id.trim(),
      equipment_name: body.equipment_name.trim(),
      equipment_code: body.equipment_code.trim(),
      quantity,
      loan_date: loanDate,
      due_date: body.due_date,
      notes: body.notes ?? null,
    },
  };
}

// PUT accepts partial updates. A returned loan is closed and cannot be changed back.
function validateUpdate(body, existing) {
  if (!body || typeof body !== 'object') return { error: 'request body must be a JSON object' };
  const allowed = ['due_date', 'quantity', 'notes', 'status'];
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length) return { error: `fields not updatable: ${unknown.join(', ')}` };
  if (Object.keys(body).length === 0) return { error: `provide at least one of: ${allowed.join(', ')}` };
  if (existing.status === 'returned') return { error: 'loan is already returned and cannot be changed' };

  const changes = {};
  if (body.due_date !== undefined) {
    if (!isValidDate(body.due_date)) return { error: 'due_date must be YYYY-MM-DD' };
    if (body.due_date < existing.loan_date) return { error: 'due_date must be on or after loan_date' };
    changes.due_date = body.due_date;
  }
  if (body.quantity !== undefined) {
    if (!Number.isInteger(body.quantity) || body.quantity < 1) return { error: 'quantity must be an integer >= 1' };
    changes.quantity = body.quantity;
  }
  if (body.notes !== undefined) {
    if (body.notes !== null && !(typeof body.notes === 'string' && body.notes.length <= 255)) {
      return { error: 'notes must be a string (max 255 chars)' };
    }
    changes.notes = body.notes;
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return { error: `status must be one of: ${STATUSES.join(', ')}` };
    if (body.status === 'returned') {
      changes.status = 'returned';
      changes.returned_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    }
  }
  return { value: changes };
}

module.exports = { validateCreate, validateUpdate, STATUSES };
