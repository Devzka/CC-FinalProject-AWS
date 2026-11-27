const API = '/api/loans';
const tbody = document.getElementById('loans');
const form = document.getElementById('loan-form');
const msg = document.getElementById('form-msg');
const filter = document.getElementById('filter');

form.loan_date.value = new Date().toISOString().slice(0, 10);

async function request(url, options = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function button(label, onClick, cls = '') {
  const b = document.createElement('button');
  b.textContent = label;
  b.className = cls;
  b.addEventListener('click', onClick);
  return b;
}

async function load() {
  const qs = filter.value ? `?status=${filter.value}` : '';
  try {
    const loans = await request(API + qs);
    tbody.replaceChildren();
    if (loans.length === 0) {
      const tr = document.createElement('tr');
      const td = cell('No loans yet.');
      td.colSpan = 8;
      tr.append(td);
      tbody.append(tr);
      return;
    }
    for (const l of loans) {
      const tr = document.createElement('tr');
      const status = l.status === 'returned' ? 'returned' : (l.is_overdue ? 'overdue' : 'borrowed');
      const badge = cell(status);
      badge.className = `badge ${status}`;
      const actions = document.createElement('td');
      actions.className = 'actions';
      if (l.status === 'borrowed') {
        actions.append(
          button('Return', () => update(l.id, { status: 'returned' })),
          button('Extend 7d', () => {
            const d = new Date(`${l.due_date}T00:00:00Z`);
            d.setUTCDate(d.getUTCDate() + 7);
            update(l.id, { due_date: d.toISOString().slice(0, 10) });
          }),
        );
      }
      actions.append(button('Delete', () => remove(l.id), 'danger'));
      tr.append(cell(l.id), cell(`${l.borrower_name} (${l.borrower_id})`),
        cell(`${l.equipment_name} [${l.equipment_code}]`), cell(l.quantity),
        cell(l.loan_date), cell(l.due_date), badge, actions);
      tbody.append(tr);
    }
  } catch (err) {
    tbody.innerHTML = '';
    const tr = document.createElement('tr');
    const td = cell(`Could not load loans: ${err.message}`);
    td.colSpan = 8;
    tr.append(td);
    tbody.append(tr);
  }
}

async function update(id, body) {
  try { await request(`${API}/${id}`, { method: 'PUT', body: JSON.stringify(body) }); }
  catch (err) { alert(err.message); }
  load();
}

async function remove(id) {
  if (!confirm(`Delete loan #${id}?`)) return;
  try { await request(`${API}/${id}`, { method: 'DELETE' }); }
  catch (err) { alert(err.message); }
  load();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  body.quantity = Number(body.quantity);
  if (!body.notes) delete body.notes;
  try {
    const loan = await request(API, { method: 'POST', body: JSON.stringify(body) });
    msg.textContent = `Loan #${loan.id} created.`;
    form.reset();
    form.loan_date.value = new Date().toISOString().slice(0, 10);
    load();
  } catch (err) {
    msg.textContent = err.message;
  }
});

filter.addEventListener('change', load);
load();
