// Data access for the Loan entity. Every query uses placeholders (no string concatenation).
const COLUMNS = `id, borrower_name, borrower_id, equipment_name, equipment_code, quantity,
  loan_date, due_date, status, returned_at, notes, created_at, updated_at`;

function createRepository(pool) {
  return {
    async ping() {
      await pool.query('SELECT 1');
    },

    async list(status) {
      const [rows] = status
        ? await pool.query(`SELECT ${COLUMNS} FROM loans WHERE status = ? ORDER BY id`, [status])
        : await pool.query(`SELECT ${COLUMNS} FROM loans ORDER BY id`);
      return rows;
    },

    async get(id) {
      const [rows] = await pool.query(`SELECT ${COLUMNS} FROM loans WHERE id = ?`, [id]);
      return rows[0] || null;
    },

    async create(loan) {
      const [result] = await pool.query(
        `INSERT INTO loans (borrower_name, borrower_id, equipment_name, equipment_code,
           quantity, loan_date, due_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [loan.borrower_name, loan.borrower_id, loan.equipment_name, loan.equipment_code,
          loan.quantity, loan.loan_date, loan.due_date, loan.notes],
      );
      return this.get(result.insertId);
    },

    async update(id, changes) {
      const fields = Object.keys(changes);
      if (fields.length > 0) {
        const setClause = fields.map((f) => `${f} = ?`).join(', ');
        await pool.query(`UPDATE loans SET ${setClause} WHERE id = ?`,
          [...fields.map((f) => changes[f]), id]);
      }
      return this.get(id);
    },

    async remove(id) {
      const [result] = await pool.query('DELETE FROM loans WHERE id = ?', [id]);
      return result.affectedRows > 0;
    },
  };
}

module.exports = { createRepository };
