const { createPool } = require('./db');
const { createRepository } = require('./repository');
const { createApp } = require('./app');

const port = Number(process.env.PORT || 3000);
const pool = createPool();
const app = createApp(createRepository(pool));

const server = app.listen(port, () => console.log(`loans-api listening on ${port}`));

function shutdown() {
  server.close(() => pool.end().finally(() => process.exit(0)));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
