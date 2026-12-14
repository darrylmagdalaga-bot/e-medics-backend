const { createRequire } = require('module');
const path = require('path');

const r = createRequire(path.join(process.cwd(), 'package.json'));
r('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const sql = r('mssql');

async function runMigration() {
    const pool = await sql.connect({
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        server: process.env.DB_SERVER,
        database: process.env.DB_NAME,
        port: 1433,
        options: {
            encrypt: true,
            trustServerCertificate: false
        }
    });

    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
        console.log('=== PHASE 1/2: Database Integrity & Historical Request Audit ===');

        // 1. Ensure helpful performance indexes exist (idempotent)
        await new sql.Request(transaction).query(`
            IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Warehouse_StockRequests_Status_Deleted' AND object_id = OBJECT_ID('Warehouse_StockRequests'))
            BEGIN
                CREATE NONCLUSTERED INDEX IX_Warehouse_StockRequests_Status_Deleted
                ON Warehouse_StockRequests (Status, IsDeleted)
                INCLUDE (RequestNumber, RequestingLocationID, CreatedDate);
            END;

            IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Warehouse_StockReservations_Med_Status' AND object_id = OBJECT_ID('Warehouse_StockReservations'))
            BEGIN
                CREATE NONCLUSTERED INDEX IX_Warehouse_StockReservations_Med_Status
                ON Warehouse_StockReservations (MedicineID, Status, IsDeleted)
                INCLUDE (StockRequestID, StockRequestItemID, InventoryID, ReservedQuantity);
            END;
        `);

        // 2. Find unapproved submitted/pending requests with misleading QuantityApproved = QuantityRequested
        const auditRes = await new sql.Request(transaction).query(`
            SELECT
                sr.StockRequestID,
                sr.RequestNumber,
                sr.Status,
                sri.StockRequestItemID,
                sri.MedicineID,
                sri.QuantityRequested,
                sri.QuantityApproved,
                sri.QuantityReleased,
                sri.QuantityUnfulfilled
            FROM Warehouse_StockRequests sr
            INNER JOIN Warehouse_StockRequestItems sri
                ON sr.StockRequestID = sri.StockRequestID
                AND sri.IsDeleted = 0
            WHERE sr.IsDeleted = 0
              AND UPPER(REPLACE(LTRIM(RTRIM(sr.Status)), ' ', '_')) IN ('DRAFT', 'SUBMITTED', 'PENDING', 'UNDER_REVIEW')
              AND sr.ApprovedByUserID IS NULL
              AND sr.ApprovedDate IS NULL
              AND ISNULL(sri.QuantityReleased, 0) = 0
              AND ISNULL(sri.QuantityApproved, 0) > 0
              AND NOT EXISTS (
                  SELECT 1 FROM Warehouse_StockRequestAudit a
                  WHERE a.StockRequestID = sr.StockRequestID
                    AND UPPER(a.Action) LIKE '%APPROV%'
              )
              AND NOT EXISTS (
                  SELECT 1 FROM Warehouse_Distributions d
                  WHERE d.ReferenceStockRequestID = sr.StockRequestID
                    AND d.IsDeleted = 0
              )
            ORDER BY sr.StockRequestID, sri.StockRequestItemID
        `);

        const affectedRows = auditRes.recordset;
        console.log(`Found ${affectedRows.length} unapproved line item(s) with premature QuantityApproved > 0.`);

        const repairedByRequest = new Map();
        for (const row of affectedRows) {
            const reqId = Number(row.StockRequestID);
            if (!repairedByRequest.has(reqId)) {
                repairedByRequest.set(reqId, {
                    stockRequestId: reqId,
                    requestNumber: row.RequestNumber,
                    status: row.Status,
                    items: []
                });
            }
            repairedByRequest.get(reqId).items.push({
                stockRequestItemId: Number(row.StockRequestItemID),
                medicineId: Number(row.MedicineID),
                quantityRequested: Number(row.QuantityRequested),
                previousQuantityApproved: Number(row.QuantityApproved),
                previousQuantityUnfulfilled: Number(row.QuantityUnfulfilled || 0)
            });

            await new sql.Request(transaction)
                .input('itemId', sql.BigInt, row.StockRequestItemID)
                .query(`
                    UPDATE Warehouse_StockRequestItems
                    SET QuantityApproved = 0,
                        QuantityUnfulfilled = 0,
                        ModifiedBy = 1,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE StockRequestItemID = @itemId
                `);
        }

        // 3. Log reversible audit event per repaired request
        for (const entry of repairedByRequest.values()) {
            const auditReq = new sql.Request(transaction);
            auditReq.input('srId', sql.BigInt, entry.stockRequestId);
            auditReq.input('prevStatus', sql.NVarChar, entry.status);
            auditReq.input('newStatus', sql.NVarChar, entry.status);
            auditReq.input('notes', sql.NVarChar, `Historical data repair: reset premature QuantityApproved to 0 on unapproved request ${entry.requestNumber}.`);
            auditReq.input('meta', sql.NVarChar, JSON.stringify({
                migration: 'fix_stock_request_workflow',
                repairedItems: entry.items
            }));

            await auditReq.query(`
                INSERT INTO Warehouse_StockRequestAudit (
                    StockRequestID, Action, PreviousStatus, NewStatus,
                    ActorUserID, ActorRole, Notes, MetadataJson, CreatedDate
                ) VALUES (
                    @srId, 'HISTORICAL_DATA_REPAIR', @prevStatus, @newStatus,
                    1, 'System Migration', @notes, @meta, SYSUTCDATETIME()
                )
            `);
            console.log(`  Repaired StockRequestID=${entry.stockRequestId} (${entry.requestNumber}): ${entry.items.length} item(s).`);
        }

        await transaction.commit();
        console.log('Migration committed successfully.');
        return { repairedCount: affectedRows.length, requests: Array.from(repairedByRequest.values()) };
    } catch (err) {
        await transaction.rollback();
        throw err;
    } finally {
        await pool.close();
    }
}

if (require.main === module) {
    runMigration().catch(err => {
        console.error('Migration failed:', err);
        process.exit(1);
    });
}

module.exports = { runMigration };
