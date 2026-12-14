const fs = require('fs');
const path = require('path');
const sql = require('mssql');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_NAME,
  port: 1433,
  options: { encrypt: true, trustServerCertificate: false }
};

async function runMigration() {
  const pool = await sql.connect(config);
  const sqlScript = fs.readFileSync(path.join(__dirname, 'add_medicine_lifecycle.sql'), 'utf8');

  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await new sql.Request(transaction).batch(sqlScript);
    // Sync IsActive cleanly with existing Status
    await new sql.Request(transaction).query(`
      UPDATE Warehouse_Medicines
      SET IsActive = CASE WHEN LOWER(ISNULL(Status, 'Active')) = 'active' THEN 1 ELSE 0 END
      WHERE IsDeleted = 0
    `);
    await transaction.commit();
    console.log('Medicine lifecycle migration committed successfully.');
  } catch (err) {
    await transaction.rollback();
    throw err;
  }

  const verify = await pool.request().query(`
    SELECT
      CASE WHEN COL_LENGTH('Warehouse_Medicines', 'IsActive') IS NOT NULL THEN 1 ELSE 0 END AS HasIsActive,
      CASE WHEN COL_LENGTH('Warehouse_Medicines', 'DeactivatedAt') IS NOT NULL THEN 1 ELSE 0 END AS HasDeactivatedAt,
      CASE WHEN COL_LENGTH('Warehouse_Medicines', 'DeactivationReason') IS NOT NULL THEN 1 ELSE 0 END AS HasDeactivationReason,
      CASE WHEN COL_LENGTH('Warehouse_Medicines', 'ReactivatedAt') IS NOT NULL THEN 1 ELSE 0 END AS HasReactivatedAt,
      CASE WHEN OBJECT_ID('Medicine_StatusAudit') IS NOT NULL THEN 1 ELSE 0 END AS HasStatusAuditTable,
      (SELECT COUNT(*) FROM Warehouse_Medicines WHERE IsDeleted = 0) AS TotalMedicines
  `);
  console.log('LIFECYCLE MIGRATION VERIFY:', JSON.stringify(verify.recordset[0], null, 2));
  await pool.close();
}

runMigration().catch(err => {
  console.error('Migration error:', err.message);
  process.exit(1);
});
