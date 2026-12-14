const sql = require('mssql');
const ProcurementPriceService = require('./procurementPriceService.cjs');

class MedicineLifecycleService {
  /**
   * Authoritative server-side guard: ensures a medicine exists and is Active.
   * Rejects any new routine transaction referencing an Inactive or Discontinued medicine.
   */
  static async assertMedicineActive(poolOrTx, medicineId, operationLabel = 'new routine transactions') {
    const mid = Number(medicineId);
    if (!mid || isNaN(mid)) {
      const err = new Error('Valid MedicineID is required.');
      err.statusCode = 400;
      throw err;
    }

    const req = new sql.Request(poolOrTx);
    req.input('medId', sql.Int, mid);
    const res = await req.query(`
      SELECT MedicineID, ProductName, Status, IsActive
      FROM Warehouse_Medicines
      WHERE MedicineID = @medId AND IsDeleted = 0
    `);

    if (res.recordset.length === 0) {
      const err = new Error(`Medicine ID ${mid} does not exist.`);
      err.statusCode = 404;
      throw err;
    }

    const med = res.recordset[0];
    const isActive = Boolean(med.IsActive) && String(med.Status || '').toLowerCase().trim() === 'active';
    if (!isActive) {
      const err = new Error(`Medicine '${med.ProductName}' is Inactive and is excluded from ${operationLabel}.`);
      err.statusCode = 400;
      throw err;
    }

    return med;
  }

  /**
   * Inspect existing stock, reservations, pending requests, distributions, Pharmacy & BHW holdings.
   * Used both to warn the admin before deactivation and to snapshot impact in audit logs.
   */
  static async getOperationalImpact(poolOrTx, medicineId) {
    const mid = Number(medicineId);
    const medRes = await new sql.Request(poolOrTx)
      .input('medId', sql.Int, mid)
      .query(`
        SELECT m.MedicineID, m.MedicineCode, m.ProductName, m.GenericName, m.Status, m.IsActive,
               m.DeactivatedAt, m.DeactivationReason, m.DeactivationRemarks, m.ReactivatedAt, m.ReactivationReason,
               u.UnitName
        FROM Warehouse_Medicines m
        LEFT JOIN Warehouse_MedicineUnits u ON m.BaseUnitID = u.UnitID
        WHERE m.MedicineID = @medId AND m.IsDeleted = 0
      `);

    if (medRes.recordset.length === 0) {
      const err = new Error('Medicine not found.');
      err.statusCode = 404;
      throw err;
    }

    const impactRes = await new sql.Request(poolOrTx)
      .input('medId', sql.Int, mid)
      .query(`
        SELECT
          ISNULL((SELECT SUM(QuantityAvailable) FROM Warehouse_Inventory WHERE MedicineID = @medId AND IsDeleted = 0 AND QuantityAvailable > 0), 0) AS warehouseStock,
          ISNULL((SELECT SUM(ReservedQuantity) FROM Warehouse_StockReservations WHERE MedicineID = @medId AND Status = 'Active' AND IsDeleted = 0), 0) AS activeReservations,
          ISNULL((SELECT COUNT(DISTINCT sr.StockRequestID)
                  FROM Warehouse_StockRequests sr
                  INNER JOIN Warehouse_StockRequestItems sri ON sr.StockRequestID = sri.StockRequestID AND sri.IsDeleted = 0
                  WHERE sri.MedicineID = @medId AND sr.IsDeleted = 0
                    AND sr.Status IN ('Submitted', 'Pending', 'SUBMITTED', 'Under Review', 'UNDER_REVIEW', 'Awaiting Replenishment', 'AWAITING_REPLENISHMENT', 'STOCK_UNAVAILABLE', 'Approved', 'APPROVED', 'Partially Approved', 'PARTIALLY_APPROVED', 'READY_FOR_FULFILLMENT', 'Partially Fulfilled', 'PARTIALLY_FULFILLED')), 0) AS pendingStockRequests,
          ISNULL((SELECT COUNT(DISTINCT d.DistributionID)
                  FROM Warehouse_Distributions d
                  INNER JOIN Warehouse_DistributionItems di ON d.DistributionID = di.DistributionID AND di.IsDeleted = 0
                  INNER JOIN Warehouse_Inventory wi ON di.InventoryID = wi.InventoryID
                  WHERE wi.MedicineID = @medId AND d.IsDeleted = 0 AND d.Status IN ('Draft', 'Issued')), 0) AS pendingDistributions,
          ISNULL((SELECT SUM(di.Quantity)
                  FROM Warehouse_Distributions d
                  INNER JOIN Warehouse_DistributionItems di ON d.DistributionID = di.DistributionID AND di.IsDeleted = 0
                  INNER JOIN Warehouse_Inventory wi ON di.InventoryID = wi.InventoryID
                  WHERE wi.MedicineID = @medId AND d.IsDeleted = 0 AND d.Status = 'Issued'), 0) AS stockInTransit,
          ISNULL((SELECT SUM(Quantity) FROM Pharmacy_Stocks WHERE MedicineID = @medId AND IsActive = 1 AND Quantity > 0), 0) AS pharmacyStock,
          ISNULL((SELECT SUM(Quantity) FROM Barangay_Stocks WHERE MedicineID = @medId AND IsActive = 1 AND Quantity > 0), 0) AS bhwStock,
          ISNULL((SELECT COUNT(DISTINCT dr.DeliveryReceiptID)
                  FROM Warehouse_DeliveryReceipts dr
                  INNER JOIN Warehouse_DeliveryReceiptItems dri ON dr.DeliveryReceiptID = dri.DeliveryReceiptID AND dri.IsDeleted = 0
                  WHERE dri.MedicineID = @medId AND dr.IsDeleted = 0 AND dr.Status = 'Draft'), 0) AS draftDeliveryReceipts
      `);

    const imp = impactRes.recordset[0] || {};
    const impact = {
      warehouseStock: Number(imp.warehouseStock || 0),
      activeReservations: Number(imp.activeReservations || 0),
      pendingStockRequests: Number(imp.pendingStockRequests || 0),
      pendingDistributions: Number(imp.pendingDistributions || 0),
      stockInTransit: Number(imp.stockInTransit || 0),
      pharmacyStock: Number(imp.pharmacyStock || 0),
      bhwStock: Number(imp.bhwStock || 0),
      draftDeliveryReceipts: Number(imp.draftDeliveryReceipts || 0),
    };

    const hasOperationalImpact = Object.values(impact).some(v => v > 0);
    return {
      medicine: medRes.recordset[0],
      hasOperationalImpact,
      impact
    };
  }

  /**
   * Deactivate a medicine safely (Admin-only, requires mandatory reason, preserves all history).
   */
  static async deactivateMedicine(pool, adminUserId, medicineId, { reason, remarks = null } = {}) {
    const admin = await ProcurementPriceService.verifyWarehouseAccess(pool, adminUserId, true);
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      const err = new Error('A mandatory reason is required to deactivate a medicine.');
      err.statusCode = 400;
      throw err;
    }

    const mid = Number(medicineId);
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const lockRes = await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .query(`
          SELECT MedicineID, ProductName, Status, IsActive
          FROM Warehouse_Medicines WITH (UPDLOCK, HOLDLOCK)
          WHERE MedicineID = @medId AND IsDeleted = 0
        `);

      if (lockRes.recordset.length === 0) {
        const err = new Error('Medicine not found.');
        err.statusCode = 404;
        throw err;
      }

      const med = lockRes.recordset[0];
      if (!med.IsActive && String(med.Status).toLowerCase() !== 'active') {
        const err = new Error(`Medicine '${med.ProductName}' is already inactive.`);
        err.statusCode = 400;
        throw err;
      }

      const impactReport = await this.getOperationalImpact(transaction, mid);
      const cleanRemarks = remarks ? String(remarks).trim() : null;

      await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .input('userId', sql.Int, admin.userId)
        .input('reason', sql.NVarChar(500), cleanReason)
        .input('remarks', sql.NVarChar(500), cleanRemarks)
        .query(`
          UPDATE Warehouse_Medicines
          SET Status = 'Inactive',
              IsActive = 0,
              DeactivatedAt = SYSUTCDATETIME(),
              DeactivatedBy = @userId,
              DeactivationReason = @reason,
              DeactivationRemarks = @remarks,
              ModifiedBy = @userId,
              ModifiedDate = SYSUTCDATETIME()
          WHERE MedicineID = @medId
        `);

      // Keep legacy Medicines catalog IsActive synced cleanly (zero deletion)
      await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .query(`UPDATE Medicines SET IsActive = 0 WHERE MedicineID = @medId`);

      await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .input('prevStatus', sql.NVarChar(50), med.Status || 'Active')
        .input('reason', sql.NVarChar(500), cleanReason)
        .input('remarks', sql.NVarChar(500), cleanRemarks)
        .input('snap', sql.NVarChar(sql.MAX), JSON.stringify(impactReport.impact))
        .input('userId', sql.Int, admin.userId)
        .query(`
          INSERT INTO Medicine_StatusAudit (
            MedicineID, EventType, PreviousStatus, NewStatus, Reason, Remarks,
            OperationalSnapshotJSON, PerformedByUserID, PerformedAt
          ) VALUES (
            @medId, 'DEACTIVATED', @prevStatus, 'Inactive', @reason, @remarks,
            @snap, @userId, SYSUTCDATETIME()
          )
        `);

      await transaction.commit();
      return {
        success: true,
        medicineId: mid,
        status: 'Inactive',
        isActive: false,
        impact: impactReport.impact,
        message: `${med.ProductName} has been deactivated cleanly with historical records preserved.`
      };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Reactivate an inactive medicine (Admin-only).
   * Does NOT automatically restore expired/superseded procurement prices.
   */
  static async reactivateMedicine(pool, adminUserId, medicineId, { reason = null } = {}) {
    const admin = await ProcurementPriceService.verifyWarehouseAccess(pool, adminUserId, true);
    const mid = Number(medicineId);
    const cleanReason = reason ? String(reason).trim() : 'Reactivated by Administrator';

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const lockRes = await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .query(`
          SELECT MedicineID, ProductName, Status, IsActive
          FROM Warehouse_Medicines WITH (UPDLOCK, HOLDLOCK)
          WHERE MedicineID = @medId AND IsDeleted = 0
        `);

      if (lockRes.recordset.length === 0) {
        const err = new Error('Medicine not found.');
        err.statusCode = 404;
        throw err;
      }

      const med = lockRes.recordset[0];
      if (med.IsActive && String(med.Status).toLowerCase() === 'active') {
        const err = new Error(`Medicine '${med.ProductName}' is already Active.`);
        err.statusCode = 400;
        throw err;
      }

      await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .input('userId', sql.Int, admin.userId)
        .input('reason', sql.NVarChar(500), cleanReason)
        .query(`
          UPDATE Warehouse_Medicines
          SET Status = 'Active',
              IsActive = 1,
              ReactivatedAt = SYSUTCDATETIME(),
              ReactivatedBy = @userId,
              ReactivationReason = @reason,
              ModifiedBy = @userId,
              ModifiedDate = SYSUTCDATETIME()
          WHERE MedicineID = @medId
        `);

      await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .query(`UPDATE Medicines SET IsActive = 1 WHERE MedicineID = @medId`);

      await new sql.Request(transaction)
        .input('medId', sql.Int, mid)
        .input('prevStatus', sql.NVarChar(50), med.Status || 'Inactive')
        .input('reason', sql.NVarChar(500), cleanReason)
        .input('userId', sql.Int, admin.userId)
        .query(`
          INSERT INTO Medicine_StatusAudit (
            MedicineID, EventType, PreviousStatus, NewStatus, Reason,
            PerformedByUserID, PerformedAt
          ) VALUES (
            @medId, 'REACTIVATED', @prevStatus, 'Active', @reason,
            @userId, SYSUTCDATETIME()
          )
        `);

      // Check applicable procurement price status (note: expired prices are NOT auto-restored!)
      const applicablePrice = await ProcurementPriceService.resolveApplicablePrice(transaction, {
        medicineId: mid
      });

      await transaction.commit();
      return {
        success: true,
        medicineId: mid,
        status: 'Active',
        isActive: true,
        hasValidProcurementPrice: Boolean(applicablePrice?.found),
        priceState: applicablePrice?.priceState || 'MISSING',
        message: applicablePrice?.found
          ? `${med.ProductName} has been reactivated and has an active procurement price.`
          : `${med.ProductName} has been reactivated. Note: No currently active procurement price exists—please configure/approve a valid price before posting new Delivery Receipts.`
      };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Return lifecycle status history & operational impact for a medicine.
   */
  static async getStatusHistory(pool, medicineId) {
    const mid = Number(medicineId);
    const impactReport = await this.getOperationalImpact(pool, mid);

    const auditRes = await pool.request()
      .input('medId', sql.Int, mid)
      .query(`
        SELECT a.*, u.FullName AS PerformedByName, u.Username AS PerformedByUsername
        FROM Medicine_StatusAudit a
        LEFT JOIN Users u ON a.PerformedByUserID = u.UserID
        WHERE a.MedicineID = @medId
        ORDER BY a.PerformedAt DESC, a.StatusAuditID DESC
      `);

    return {
      ...impactReport,
      auditLogs: auditRes.recordset
    };
  }
}

module.exports = MedicineLifecycleService;
