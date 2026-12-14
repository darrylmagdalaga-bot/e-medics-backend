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
  const sqlScript = fs.readFileSync(path.join(__dirname, 'add_procurement_prices.sql'), 'utf8');

  // Execute inside transaction for safety
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const req = new sql.Request(transaction);
    await req.batch(sqlScript);
    await transaction.commit();
    console.log('Migration committed successfully.');
  } catch (err) {
    await transaction.rollback();
    throw err;
  }

  // Verify schema & preservation of existing data
  const verify = await pool.request().query(`
    SELECT
      CASE WHEN OBJECT_ID('Medicine_ProcurementPrices') IS NOT NULL THEN 1 ELSE 0 END AS HasProcurementPricesTable,
      CASE WHEN OBJECT_ID('Medicine_ProcurementPriceAudit') IS NOT NULL THEN 1 ELSE 0 END AS HasAuditTable,
      CASE WHEN COL_LENGTH('Warehouse_DeliveryReceiptItems', 'ProcurementPriceID') IS NOT NULL THEN 1 ELSE 0 END AS HasDrItemPriceId,
      CASE WHEN COL_LENGTH('Warehouse_DeliveryReceiptItems', 'PriceOverrideReason') IS NOT NULL THEN 1 ELSE 0 END AS HasDrItemOverrideReason,
      CASE WHEN COL_LENGTH('Warehouse_Inventory', 'ProcurementPriceID') IS NOT NULL THEN 1 ELSE 0 END AS HasInvPriceId,
      (SELECT COUNT(*) FROM Warehouse_Medicines) AS ExistingMedicines,
      (SELECT COUNT(*) FROM Warehouse_Inventory) AS ExistingInventoryBatches,
      (SELECT COUNT(*) FROM Warehouse_DeliveryReceipts) AS ExistingDeliveryReceipts
  `);
  console.log('MIGRATION VERIFICATION:', JSON.stringify(verify.recordset[0], null, 2));

  await pool.close();
}

runMigration().catch(err => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
