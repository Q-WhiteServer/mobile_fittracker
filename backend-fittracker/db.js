const mysql = require('mysql2/promise');
require('dotenv').config();

const dbConfig = {
  host:              process.env.DB_HOST     || '127.0.0.1',
  port:              Number(process.env.DB_PORT) || 3306,
  user:              process.env.DB_USER     || 'root',
  password:          process.env.DB_PASSWORD || process.env.DB_PASS || '',
  database:          process.env.DB_NAME     || 'db_fittracker',
  waitForConnections: true,
  connectionLimit:   10,
  queueLimit:        0,
  connectTimeout:    10000,
  enableKeepAlive:   true,
  keepAliveInitialDelay: 0,
};

const pool = mysql.createPool(dbConfig);

// Test koneksi saat startup
pool.getConnection()
  .then((conn) => {
    console.log(`✅ DB OK — ${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`);
    conn.release();
  })
  .catch((err) => {
    console.error('❌ DB GAGAL:', err.message);
    console.error('   Config:', JSON.stringify({ host: dbConfig.host, port: dbConfig.port, user: dbConfig.user, database: dbConfig.database }));
  });

module.exports = { pool };
