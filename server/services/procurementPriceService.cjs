const sql = require('mssql');

const VALID_STATUSES = ['Draft', 'Pending Approval', 'Active', 'Expired', 'Superseded', 'Rejected'];

class ProcurementPriceService {
  static toIsoDate(val) {
    if (!val) return new Date().toISOString().slice(0, 10);
    if (val instanceof Date) return val.toISOString().slice(0, 10);
    return String(val).slice(0, 10);
  }

  /**
   * Verify authenticated user has Warehouse or Admin access.
   * Admin users have approval authority; Warehouse staff can view/draft/submit.
   */
  static async verifyWarehouseAccess(poolOrTx, userId, requireAdmin = false) {
    if (!userId || isNaN(Number(userId))) {
      const err = new Error('Unauthorized: Authentication required.');
      err.statusCode = 401;
      throw err;
    }

    const req = new sql.Request(poolOrTx);
    req.input('id', sql.Int, Number(userId));
    const res = await req.query(`
      SELECT UserID, Username, FullName, Role, IsActive
      FROM Users
      WHERE UserID = @id
    `);

    if (res.recordset.length === 0 || !res.recordset[0].IsActive) {
      const err = new Error('Unauthorized: Account is inactive or does not exist.');
      err.statusCode = 401;
      throw err;
    }

    const user = res.recordset[0];
    const role = String(user.Role || '').toLowerCase().trim();
    const isAdmin = role === 'admin' || role.includes('administrator');
    const isWarehouse = isAdmin || role.includes('warehouse') || role.includes('management');

    if (!isWarehouse) {
      const err = new Error('Access Denied: Only authorized Central Warehouse or Administrator personnel may access procurement pricing.');
      err.statusCode = 403;
      throw err;
    }

    if (requireAdmin && !isAdmin) {
      const err = new Error('Access Denied: Administrator approval privileges are required for this action.');
      err.statusCode = 403;
      throw err;
    }

    return {
      userId: user.UserID,
      username: user.Username,
      fullName: user.FullName,
      role: user.Role,
      isAdmin,
      isWarehouse
    };
  }

  /**
   * Insert an immutable record into Medicine_ProcurementPriceAudit.
   */
  static async logAudit(poolOrTx, {
    procurementPriceId = null,
    medicineId,
    eventType,
    previousUnitCost = null,
    newUnitCost = null,
    previousEffectiveFrom = null,
    newEffectiveFrom = null,
    previousEffectiveTo = null,
    newEffectiveTo = null,
    procurementReference = null,
    deliveryReceiptId = null,
    referenceDocument = null,
    reason = null,
    performedByUserId
  }) {
    const req = new sql.Request(poolOrTx);
    req.input('ppId', sql.BigInt, procurementPriceId);
    req.input('medId', sql.Int, Number(medicineId));
    req.input('eventType', sql.NVarChar(50), eventType);
    req.input('prevCost', sql.Decimal(18, 4), previousUnitCost);
    req.input('newCost', sql.Decimal(18, 4), newUnitCost);
    req.input('prevFrom', sql.Date, previousEffectiveFrom || null);
    req.input('newFrom', sql.Date, newEffectiveFrom || null);
    req.input('prevTo', sql.Date, previousEffectiveTo || null);
    req.input('newTo', sql.Date, newEffectiveTo || null);
    req.input('procRef', sql.NVarChar(150), procurementReference || null);
    req.input('drId', sql.BigInt, deliveryReceiptId);
    req.input('refDoc', sql.NVarChar(100), referenceDocument || null);
    req.input('reason', sql.NVarChar(500), reason || null);
    req.input('userId', sql.Int, Number(performedByUserId));

    await req.query(`
      INSERT INTO Medicine_ProcurementPriceAudit (
        ProcurementPriceID, MedicineID, EventType,
        PreviousUnitCost, NewUnitCost,
        PreviousEffectiveFrom, NewEffectiveFrom,
        PreviousEffectiveTo, NewEffectiveTo,
        ProcurementReference, DeliveryReceiptID, ReferenceDocument, Reason,
        PerformedByUserID, PerformedAt
      ) VALUES (
        @ppId, @medId, @eventType,
        @prevCost, @newCost,
        @prevFrom, @newFrom,
        @prevTo, @newTo,
        @procRef, @drId, @refDoc, @reason,
        @userId, SYSUTCDATETIME()
      )
    `);
  }

  /**
   * Dashboard KPIs + filtered list of procurement prices + medicines without active prices.
   */
  static async getProcurementPricesDashboard(pool, filters = {}) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const soonDate = new Date();
    soonDate.setDate(soonDate.getDate() + 30);
    const soonStr = soonDate.toISOString().slice(0, 10);

    const { medicineId, categoryId, supplierId, status, procurementReference, search, effectiveDate } = filters;

    const req = pool.request();
    req.input('today', sql.Date, todayStr);
    req.input('soon', sql.Date, soonStr);

    let where = 'WHERE p.IsDeleted = 0 AND m.IsDeleted = 0';
    if (medicineId) {
      where += ' AND p.MedicineID = @medicineId';
      req.input('medicineId', sql.Int, Number(medicineId));
    }
    if (categoryId) {
      where += ' AND m.CategoryID = @categoryId';
      req.input('categoryId', sql.Int, Number(categoryId));
    }
    if (supplierId) {
      where += ' AND p.SupplierID = @supplierId';
      req.input('supplierId', sql.Int, Number(supplierId));
    }
    if (procurementReference) {
      where += ' AND p.ProcurementReference LIKE @procRef';
      req.input('procRef', sql.NVarChar(150), `%${procurementReference}%`);
    }
    if (status && status !== 'ALL') {
      if (status === 'Expired') {
        where += " AND (p.Status = 'Expired' OR (p.Status = 'Active' AND p.EffectiveTo IS NOT NULL AND p.EffectiveTo < @today))";
      } else {
        where += ' AND p.Status = @status';
        req.input('status', sql.NVarChar(30), status);
      }
    }
    if (effectiveDate) {
      where += ' AND p.EffectiveFrom <= @effDate AND (p.EffectiveTo IS NULL OR p.EffectiveTo >= @effDate)';
      req.input('effDate', sql.Date, this.toIsoDate(effectiveDate));
    }
    if (search) {
      where += ' AND (m.ProductName LIKE @search OR m.GenericName LIKE @search OR m.MedicineCode LIKE @search OR p.ProcurementReference LIKE @search OR s.SupplierName LIKE @search)';
      req.input('search', sql.NVarChar(200), `%${search}%`);
    }

    const pricesRes = await req.query(`
      SELECT
        p.ProcurementPriceID,
        p.MedicineID,
        m.ProductName,
        m.GenericName,
        m.BrandName,
        m.Dosage,
        m.Form,
        m.MedicineCode,
        m.Status AS MedicineStatus,
        ISNULL(m.IsActive, 1) AS MedicineIsActive,
        m.CategoryID,
        c.CategoryName,
        m.BaseUnitID,
        bu.UnitName AS BaseUnitName,
        p.UnitID,
        pu.UnitName AS PurchasingUnitName,
        pu.Abbreviation AS PurchasingUnitAbbr,
        p.UnitConversionFactor,
        p.UnitCost,
        p.NormalizedBaseUnitCost,
        p.SupplierID,
        s.SupplierName,
        p.ProcurementReference,
        p.EffectiveFrom,
        p.EffectiveTo,
        CASE
          WHEN p.Status = 'Active' AND p.EffectiveTo IS NOT NULL AND p.EffectiveTo < @today THEN 'Expired'
          ELSE p.Status
        END AS Status,
        p.Status AS StoredStatus,
        p.Remarks,
        p.RejectionReason,
        p.AttachmentName,
        p.CreatedBy,
        uc.FullName AS CreatedByName,
        uc.Username AS CreatedByUsername,
        p.CreatedAt,
        p.SubmittedBy,
        p.SubmittedAt,
        p.ApprovedBy,
        ua.FullName AS ApprovedByName,
        p.ApprovedAt,
        p.RejectedBy,
        ur.FullName AS RejectedByName,
        p.RejectedAt,
        p.UpdatedAt
      FROM Medicine_ProcurementPrices p
      INNER JOIN Warehouse_Medicines m ON p.MedicineID = m.MedicineID
      LEFT JOIN Warehouse_MedicineCategories c ON m.CategoryID = c.CategoryID
      LEFT JOIN Warehouse_MedicineUnits bu ON m.BaseUnitID = bu.UnitID
      LEFT JOIN Warehouse_MedicineUnits pu ON p.UnitID = pu.UnitID
      LEFT JOIN Warehouse_Suppliers s ON p.SupplierID = s.SupplierID
      LEFT JOIN Users uc ON p.CreatedBy = uc.UserID
      LEFT JOIN Users ua ON p.ApprovedBy = ua.UserID
      LEFT JOIN Users ur ON p.RejectedBy = ur.UserID
      ${where}
      ORDER BY
        CASE p.Status
          WHEN 'Pending Approval' THEN 1
          WHEN 'Active' THEN 2
          WHEN 'Draft' THEN 3
          WHEN 'Superseded' THEN 4
          ELSE 5
        END,
        p.EffectiveFrom DESC,
        p.ProcurementPriceID DESC
    `);

    const kpiReq = pool.request();
    kpiReq.input('today', sql.Date, todayStr);
    kpiReq.input('soon', sql.Date, soonStr);
    const kpiRes = await kpiReq.query(`
      SELECT
        (SELECT COUNT(DISTINCT m.MedicineID)
         FROM Warehouse_Medicines m
         WHERE m.IsDeleted = 0
           AND EXISTS (
             SELECT 1 FROM Medicine_ProcurementPrices p
             WHERE p.MedicineID = m.MedicineID
               AND p.IsDeleted = 0
               AND p.Status = 'Active'
               AND p.EffectiveFrom <= @today
               AND (p.EffectiveTo IS NULL OR p.EffectiveTo >= @today)
           )) AS totalMedicinesWithActivePrices,
        (SELECT COUNT(DISTINCT m.MedicineID)
         FROM Warehouse_Medicines m
         WHERE m.IsDeleted = 0
           AND ISNULL(m.IsActive, 1) = 1
           AND m.Status = 'Active'
           AND NOT EXISTS (
             SELECT 1 FROM Medicine_ProcurementPrices p
             WHERE p.MedicineID = m.MedicineID
               AND p.IsDeleted = 0
               AND p.Status = 'Active'
               AND p.EffectiveFrom <= @today
               AND (p.EffectiveTo IS NULL OR p.EffectiveTo >= @today)
           )) AS medicinesWithoutApprovedPrices,
        (SELECT COUNT(*) FROM Medicine_ProcurementPrices WHERE IsDeleted = 0 AND Status = 'Pending Approval') AS pendingPriceApprovals,
        (SELECT COUNT(*) FROM Medicine_ProcurementPrices WHERE IsDeleted = 0 AND CreatedAt >= DATEADD(DAY, -30, SYSUTCDATETIME())) AS recentlyUpdatedPrices,
        (SELECT COUNT(*) FROM Medicine_ProcurementPrices WHERE IsDeleted = 0 AND Status = 'Active' AND EffectiveTo IS NOT NULL AND EffectiveTo BETWEEN @today AND @soon) AS expiringProcurementPrices,
        (SELECT COUNT(*) FROM Warehouse_Medicines WHERE IsDeleted = 0 AND ISNULL(IsActive, 1) = 1 AND Status = 'Active') AS totalCatalogMedicines
    `);

    const missingRes = await pool.request()
      .input('today', sql.Date, todayStr)
      .query(`
        SELECT
          m.MedicineID,
          m.MedicineCode,
          m.ProductName,
          m.GenericName,
          m.Dosage,
          m.Form,
          c.CategoryName,
          m.BaseUnitID,
          u.UnitName AS BaseUnitName
        FROM Warehouse_Medicines m
        LEFT JOIN Warehouse_MedicineCategories c ON m.CategoryID = c.CategoryID
        LEFT JOIN Warehouse_MedicineUnits u ON m.BaseUnitID = u.UnitID
        WHERE m.IsDeleted = 0
          AND ISNULL(m.IsActive, 1) = 1
          AND m.Status = 'Active'
          AND NOT EXISTS (
            SELECT 1 FROM Medicine_ProcurementPrices p
            WHERE p.MedicineID = m.MedicineID
              AND p.IsDeleted = 0
              AND p.Status = 'Active'
              AND p.EffectiveFrom <= @today
              AND (p.EffectiveTo IS NULL OR p.EffectiveTo >= @today)
          )
        ORDER BY m.ProductName ASC
      `);

    const prices = pricesRes.recordset.map(r => ({
      ...r,
      ProcurementPriceID: Number(r.ProcurementPriceID),
      UnitCost: Number(r.UnitCost),
      NormalizedBaseUnitCost: Number(r.NormalizedBaseUnitCost),
      UnitConversionFactor: Number(r.UnitConversionFactor || 1),
      EffectiveFrom: r.EffectiveFrom ? new Date(r.EffectiveFrom).toISOString().slice(0, 10) : null,
      EffectiveTo: r.EffectiveTo ? new Date(r.EffectiveTo).toISOString().slice(0, 10) : null
    }));

    return {
      summary: kpiRes.recordset[0] || {},
      prices,
      medicinesWithoutApprovedPrices: missingRes.recordset
    };
  }

  /**
   * Full price history and immutable audit events for a single medicine.
   */
  static async getMedicineHistory(pool, medicineId) {
    const medReq = pool.request();
    medReq.input('medId', sql.Int, Number(medicineId));
    const medRes = await medReq.query(`
      SELECT m.MedicineID, m.MedicineCode, m.ProductName, m.GenericName, m.BrandName,
             m.Dosage, m.Form, m.Status AS MedicineStatus, ISNULL(m.IsActive, 1) AS MedicineIsActive,
             c.CategoryName, m.BaseUnitID, u.UnitName AS BaseUnitName
      FROM Warehouse_Medicines m
      LEFT JOIN Warehouse_MedicineCategories c ON m.CategoryID = c.CategoryID
      LEFT JOIN Warehouse_MedicineUnits u ON m.BaseUnitID = u.UnitID
      WHERE m.MedicineID = @medId AND m.IsDeleted = 0
    `);

    if (medRes.recordset.length === 0) {
      const err = new Error('Medicine not found.');
      err.statusCode = 404;
      throw err;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const priceReq = pool.request();
    priceReq.input('medId', sql.Int, Number(medicineId));
    priceReq.input('today', sql.Date, todayStr);
    const priceRes = await priceReq.query(`
      SELECT
        p.*,
        pu.UnitName AS PurchasingUnitName,
        s.SupplierName,
        uc.FullName AS CreatedByName,
        ua.FullName AS ApprovedByName,
        ur.FullName AS RejectedByName,
        CASE
          WHEN p.Status = 'Active' AND p.EffectiveTo IS NOT NULL AND p.EffectiveTo < @today THEN 'Expired'
          ELSE p.Status
        END AS EffectiveStatus
      FROM Medicine_ProcurementPrices p
      LEFT JOIN Warehouse_MedicineUnits pu ON p.UnitID = pu.UnitID
      LEFT JOIN Warehouse_Suppliers s ON p.SupplierID = s.SupplierID
      LEFT JOIN Users uc ON p.CreatedBy = uc.UserID
      LEFT JOIN Users ua ON p.ApprovedBy = ua.UserID
      LEFT JOIN Users ur ON p.RejectedBy = ur.UserID
      WHERE p.MedicineID = @medId AND p.IsDeleted = 0
      ORDER BY p.EffectiveFrom DESC, p.ProcurementPriceID DESC
    `);

    const auditReq = pool.request();
    auditReq.input('medId', sql.Int, Number(medicineId));
    const auditRes = await auditReq.query(`
      SELECT a.*, u.FullName AS PerformedByName, u.Username AS PerformedByUsername
      FROM Medicine_ProcurementPriceAudit a
      LEFT JOIN Users u ON a.PerformedByUserID = u.UserID
      WHERE a.MedicineID = @medId
      ORDER BY a.PerformedAt DESC, a.AuditID DESC
    `);

    return {
      medicine: medRes.recordset[0],
      prices: priceRes.recordset.map(r => ({
        ...r,
        ProcurementPriceID: Number(r.ProcurementPriceID),
        UnitCost: Number(r.UnitCost),
        NormalizedBaseUnitCost: Number(r.NormalizedBaseUnitCost),
        UnitConversionFactor: Number(r.UnitConversionFactor || 1),
        EffectiveFrom: r.EffectiveFrom ? new Date(r.EffectiveFrom).toISOString().slice(0, 10) : null,
        EffectiveTo: r.EffectiveTo ? new Date(r.EffectiveTo).toISOString().slice(0, 10) : null
      })),
      auditLogs: auditRes.recordset
    };
  }

  /**
   * Resolve the exact applicable approved procurement price for a medicine on a business date.
   * Rules:
   * - Never selects Draft, Pending Approval, Rejected, or Expired prices.
   * - Respects EffectiveFrom <= effectiveDate AND (EffectiveTo IS NULL OR EffectiveTo >= effectiveDate).
   * - Honors historical prices (Status IN ('Active', 'Superseded')) if effectiveDate falls inside an earlier approved period.
   * - Matches ProcurementReference -> SupplierID -> General (SupplierID IS NULL) specificity order.
   */
  static async resolveApplicablePrice(poolOrTx, {
    medicineId,
    unitId = null,
    supplierId = null,
    procurementReference = null,
    effectiveDate = null,
    includeInactive = false
  }) {
    if (!medicineId || isNaN(Number(medicineId))) {
      const err = new Error('Valid medicineId is required to resolve procurement price.');
      err.statusCode = 400;
      throw err;
    }

    const medReq = new sql.Request(poolOrTx);
    medReq.input('medId', sql.Int, Number(medicineId));
    const medRes = await medReq.query(`
      SELECT m.MedicineID, m.ProductName, m.BaseUnitID, m.Status AS MedicineStatus, ISNULL(m.IsActive, 1) AS MedicineIsActive, u.UnitName AS BaseUnitName
      FROM Warehouse_Medicines m
      LEFT JOIN Warehouse_MedicineUnits u ON m.BaseUnitID = u.UnitID
      WHERE m.MedicineID = @medId AND m.IsDeleted = 0
    `);
    if (medRes.recordset.length === 0) {
      const err = new Error(`Medicine ID ${medicineId} does not exist.`);
      err.statusCode = 404;
      throw err;
    }

    const medicine = medRes.recordset[0];
    const medActive = Boolean(medicine.MedicineIsActive) && String(medicine.MedicineStatus || '').toLowerCase().trim() === 'active';
    const targetUnitId = unitId ? Number(unitId) : Number(medicine.BaseUnitID);
    const targetDate = this.toIsoDate(effectiveDate);

    if (!includeInactive && !medActive) {
      return {
        found: false,
        priceState: 'INACTIVE_MEDICINE',
        priceSource: 'INACTIVE_MEDICINE',
        MedicineID: Number(medicine.MedicineID),
        ProductName: medicine.ProductName,
        ProcurementPriceID: null,
        UnitID: targetUnitId,
        BaseUnitID: Number(medicine.BaseUnitID),
        BaseUnitName: medicine.BaseUnitName,
        UnitConversionFactor: 1,
        UnitCost: null,
        NormalizedBaseUnitCost: null,
        EffectiveDateEvaluated: targetDate,
        message: `Medicine '${medicine.ProductName}' is Inactive and is excluded from new procurement pricing.`
      };
    }
    const cleanRef = procurementReference ? String(procurementReference).trim() : null;
    const cleanSupplierId = supplierId && !isNaN(Number(supplierId)) ? Number(supplierId) : null;

    // Fetch all approved records for this medicine (both current Active and historical Superseded covered by date range)
    const req = new sql.Request(poolOrTx);
    req.input('medId', sql.Int, Number(medicineId));
    req.input('targetDate', sql.Date, targetDate);

    const candRes = await req.query(`
      SELECT
        p.ProcurementPriceID,
        p.MedicineID,
        p.UnitID,
        pu.UnitName AS PurchasingUnitName,
        pu.Abbreviation AS PurchasingUnitAbbr,
        p.UnitConversionFactor,
        p.UnitCost,
        p.NormalizedBaseUnitCost,
        p.SupplierID,
        s.SupplierName,
        p.ProcurementReference,
        p.EffectiveFrom,
        p.EffectiveTo,
        p.Status,
        p.ApprovedAt,
        ua.FullName AS ApprovedByName
      FROM Medicine_ProcurementPrices p
      LEFT JOIN Warehouse_MedicineUnits pu ON p.UnitID = pu.UnitID
      LEFT JOIN Warehouse_Suppliers s ON p.SupplierID = s.SupplierID
      LEFT JOIN Users ua ON p.ApprovedBy = ua.UserID
      WHERE p.MedicineID = @medId
        AND p.IsDeleted = 0
        AND p.Status IN ('Active', 'Superseded')
        AND p.EffectiveFrom <= @targetDate
        AND (p.EffectiveTo IS NULL OR p.EffectiveTo >= @targetDate)
    `);

    const eligible = candRes.recordset.filter(row => {
      // Unit match: either exact targetUnitId or medicine's BaseUnitID if no unit filter specified
      const unitOk = unitId ? Number(row.UnitID) === targetUnitId : true;
      if (!unitOk) return false;

      // Supplier scope: matches selected supplier OR generic (NULL supplier)
      const supplierOk = row.SupplierID === null || (cleanSupplierId !== null && Number(row.SupplierID) === cleanSupplierId);
      if (!supplierOk) return false;

      // Procurement Reference scope: if row specifies a reference, it applies either when DR reference matches OR when no supplier-specific generic rule blocks it
      if (row.ProcurementReference && cleanRef && String(row.ProcurementReference).trim().toLowerCase() !== cleanRef.toLowerCase()) {
        // Still allow matching if no exact-reference price exists, ranked lower below
        return true;
      }
      return true;
    });

    if (eligible.length > 0) {
      // Deterministic specificity scoring (never arbitrary newest-by-ID)
      eligible.sort((a, b) => {
        const score = (r) => {
          let sc = 0;
          if (cleanRef && r.ProcurementReference && String(r.ProcurementReference).trim().toLowerCase() === cleanRef.toLowerCase()) sc += 1000;
          if (cleanSupplierId && r.SupplierID !== null && Number(r.SupplierID) === cleanSupplierId) sc += 200;
          if (Number(r.UnitID) === targetUnitId) sc += 50;
          if (r.Status === 'Active') sc += 10;
          return sc;
        };
        const diff = score(b) - score(a);
        if (diff !== 0) return diff;
        const effDiff = new Date(b.EffectiveFrom).getTime() - new Date(a.EffectiveFrom).getTime();
        if (effDiff !== 0) return effDiff;
        return Number(b.ProcurementPriceID) - Number(a.ProcurementPriceID);
      });

      const winner = eligible[0];
      return {
        found: true,
        priceState: 'ACTIVE',
        priceSource: 'APPROVED_PROCUREMENT',
        MedicineID: Number(medicine.MedicineID),
        ProductName: medicine.ProductName,
        ProcurementPriceID: Number(winner.ProcurementPriceID),
        UnitID: Number(winner.UnitID),
        PurchasingUnitName: winner.PurchasingUnitName || medicine.BaseUnitName,
        BaseUnitID: Number(medicine.BaseUnitID),
        BaseUnitName: medicine.BaseUnitName,
        UnitConversionFactor: Number(winner.UnitConversionFactor || 1),
        UnitCost: Number(winner.UnitCost),
        NormalizedBaseUnitCost: Number(winner.NormalizedBaseUnitCost),
        SupplierID: winner.SupplierID ? Number(winner.SupplierID) : null,
        SupplierName: winner.SupplierName || null,
        ProcurementReference: winner.ProcurementReference || null,
        EffectiveFrom: new Date(winner.EffectiveFrom).toISOString().slice(0, 10),
        EffectiveTo: winner.EffectiveTo ? new Date(winner.EffectiveTo).toISOString().slice(0, 10) : null,
        Status: winner.Status,
        ApprovedByName: winner.ApprovedByName || null,
        EffectiveDateEvaluated: targetDate
      };
    }

    // No active approved match for targetDate — inspect why (Pending Approval, Expired, or Missing)
    const diagReq = new sql.Request(poolOrTx);
    diagReq.input('medId', sql.Int, Number(medicineId));
    diagReq.input('targetDate', sql.Date, targetDate);
    const diagRes = await diagReq.query(`
      SELECT TOP 5 Status, EffectiveFrom, EffectiveTo
      FROM Medicine_ProcurementPrices
      WHERE MedicineID = @medId AND IsDeleted = 0
      ORDER BY EffectiveFrom DESC, ProcurementPriceID DESC
    `);

    let priceState = 'MISSING';
    if (diagRes.recordset.some(r => r.Status === 'Pending Approval')) {
      priceState = 'PENDING_APPROVAL';
    } else if (diagRes.recordset.some(r => (r.Status === 'Expired') || (r.Status === 'Active' && r.EffectiveTo && new Date(r.EffectiveTo).toISOString().slice(0, 10) < targetDate))) {
      priceState = 'EXPIRED';
    }

    return {
      found: false,
      priceState,
      priceSource: 'MISSING',
      MedicineID: Number(medicine.MedicineID),
      ProductName: medicine.ProductName,
      ProcurementPriceID: null,
      UnitID: targetUnitId,
      BaseUnitID: Number(medicine.BaseUnitID),
      BaseUnitName: medicine.BaseUnitName,
      UnitConversionFactor: 1,
      UnitCost: null,
      NormalizedBaseUnitCost: null,
      EffectiveDateEvaluated: targetDate,
      message: 'No approved procurement price is available for this medicine and purchasing unit.'
    };
  }

  /**
   * Create a new procurement price record (Draft or Pending Approval).
   */
  static async createPrice(pool, actorUserId, payload) {
    await this.verifyWarehouseAccess(pool, actorUserId, false);

    const medicineId = Number(payload.medicineId || payload.MedicineID);
    const unitCost = Number(payload.unitCost ?? payload.UnitCost);
    const conversionFactor = Number(payload.unitConversionFactor ?? payload.UnitConversionFactor ?? 1);
    const effectiveFrom = this.toIsoDate(payload.effectiveFrom || payload.EffectiveFrom);
    const effectiveTo = payload.effectiveTo || payload.EffectiveTo ? this.toIsoDate(payload.effectiveTo || payload.EffectiveTo) : null;
    const submitForApproval = Boolean(payload.submitForApproval);
    const supplierId = payload.supplierId || payload.SupplierID ? Number(payload.supplierId || payload.SupplierID) : null;
    const procurementReference = payload.procurementReference || payload.ProcurementReference ? String(payload.procurementReference || payload.ProcurementReference).trim() : null;
    const remarks = payload.remarks || payload.Remarks ? String(payload.remarks || payload.Remarks).trim() : null;

    if (!medicineId || isNaN(medicineId)) throw new Error('Medicine is required.');
    if (!unitCost || isNaN(unitCost) || unitCost <= 0) throw new Error('Approved Unit Cost must be greater than zero.');
    if (!conversionFactor || isNaN(conversionFactor) || conversionFactor <= 0) throw new Error('Unit conversion factor must be greater than zero.');
    if (effectiveTo && effectiveTo < effectiveFrom) throw new Error('Effective To date cannot be earlier than Effective From date.');

    const medRes = await pool.request().input('id', sql.Int, medicineId).query(`
      SELECT MedicineID, ProductName, BaseUnitID, Status, ISNULL(IsActive, 1) AS IsActive
      FROM Warehouse_Medicines WHERE MedicineID = @id AND IsDeleted = 0
    `);
    if (medRes.recordset.length === 0) throw new Error('Selected medicine does not exist.');

    const medRow = medRes.recordset[0];
    const isMedActive = Boolean(medRow.IsActive) && String(medRow.Status || '').toLowerCase().trim() === 'active';
    if (!isMedActive) {
      const allowException = Boolean(payload.allowInactiveException);
      if (!allowException) {
        const err = new Error(`Medicine '${medRow.ProductName}' is Inactive and cannot receive new routine procurement prices.`);
        err.statusCode = 400;
        throw err;
      }
      await this.verifyWarehouseAccess(pool, actorUserId, true);
      if (!remarks) {
        const err = new Error('An explicit Admin justification in Remarks is required to record a procurement price exception for an inactive medicine.');
        err.statusCode = 400;
        throw err;
      }
    }

    const unitId = payload.unitId || payload.UnitID ? Number(payload.unitId || payload.UnitID) : Number(medRes.recordset[0].BaseUnitID);
    const normalizedBaseUnitCost = Number((unitCost / conversionFactor).toFixed(4));
    if (normalizedBaseUnitCost <= 0) throw new Error('Normalized base unit cost must be greater than zero.');

    const initialStatus = submitForApproval ? 'Pending Approval' : 'Draft';

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const insReq = new sql.Request(transaction);
      insReq.input('medicineId', sql.Int, medicineId);
      insReq.input('unitId', sql.Int, unitId);
      insReq.input('convFactor', sql.Decimal(18, 4), conversionFactor);
      insReq.input('unitCost', sql.Decimal(18, 4), unitCost);
      insReq.input('normCost', sql.Decimal(18, 4), normalizedBaseUnitCost);
      insReq.input('supplierId', sql.Int, supplierId);
      insReq.input('procRef', sql.NVarChar(150), procurementReference);
      insReq.input('effFrom', sql.Date, effectiveFrom);
      insReq.input('effTo', sql.Date, effectiveTo);
      insReq.input('status', sql.NVarChar(30), initialStatus);
      insReq.input('remarks', sql.NVarChar(500), remarks);
      insReq.input('attachName', sql.NVarChar(255), payload.attachmentName || null);
      insReq.input('attachUrl', sql.NVarChar(500), payload.attachmentUrl || null);
      insReq.input('createdBy', sql.Int, Number(actorUserId));
      insReq.input('submittedBy', sql.Int, submitForApproval ? Number(actorUserId) : null);

      const insRes = await insReq.query(`
        INSERT INTO Medicine_ProcurementPrices (
          MedicineID, UnitID, UnitConversionFactor, UnitCost, NormalizedBaseUnitCost,
          SupplierID, ProcurementReference, EffectiveFrom, EffectiveTo, Status,
          Remarks, AttachmentName, AttachmentURL,
          CreatedBy, CreatedAt, SubmittedBy, SubmittedAt
        )
        OUTPUT INSERTED.ProcurementPriceID AS id
        VALUES (
          @medicineId, @unitId, @convFactor, @unitCost, @normCost,
          @supplierId, @procRef, @effFrom, @effTo, @status,
          @remarks, @attachName, @attachUrl,
          @createdBy, SYSUTCDATETIME(), @submittedBy, ${submitForApproval ? 'SYSUTCDATETIME()' : 'NULL'}
        )
      `);

      const newId = Number(insRes.recordset[0].id);

      await this.logAudit(transaction, {
        procurementPriceId: newId,
        medicineId,
        eventType: submitForApproval ? 'SUBMITTED' : 'CREATED',
        newUnitCost: unitCost,
        newEffectiveFrom: effectiveFrom,
        newEffectiveTo: effectiveTo,
        procurementReference,
        reason: remarks || (submitForApproval ? 'Created and submitted for approval' : 'Created as Draft'),
        performedByUserId: actorUserId
      });

      await transaction.commit();
      return {
        success: true,
        procurementPriceId: newId,
        status: initialStatus,
        normalizedBaseUnitCost
      };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Update a Draft or Rejected procurement price (or Pending Approval before approval).
   * Active/Superseded records CANNOT have UnitCost modified (must create a new revision instead).
   */
  static async updatePrice(pool, actorUserId, id, payload) {
    const actor = await this.verifyWarehouseAccess(pool, actorUserId, false);
    const priceId = Number(id);

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const checkRes = await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .query(`SELECT * FROM Medicine_ProcurementPrices WITH (UPDLOCK, HOLDLOCK) WHERE ProcurementPriceID = @id AND IsDeleted = 0`);

      if (checkRes.recordset.length === 0) {
        const err = new Error('Procurement price record not found.');
        err.statusCode = 404;
        throw err;
      }

      const existing = checkRes.recordset[0];
      const isImmutableCost = ['Active', 'Superseded', 'Expired'].includes(existing.Status);

      if (isImmutableCost) {
        // Active/Historical records cannot overwrite cost; only Admin may correct validity dates if authorized
        if (payload.unitCost !== undefined && Number(payload.unitCost) !== Number(existing.UnitCost)) {
          const err = new Error('Approved or historical procurement price unit cost cannot be overwritten. Create a new procurement price revision instead.');
          err.statusCode = 400;
          throw err;
        }
        if (!actor.isAdmin) {
          const err = new Error('Access Denied: Only Administrators may adjust validity dates on an approved procurement price.');
          err.statusCode = 403;
          throw err;
        }
        const newEffFrom = payload.effectiveFrom ? this.toIsoDate(payload.effectiveFrom) : this.toIsoDate(existing.EffectiveFrom);
        const newEffTo = payload.effectiveTo !== undefined ? (payload.effectiveTo ? this.toIsoDate(payload.effectiveTo) : null) : (existing.EffectiveTo ? this.toIsoDate(existing.EffectiveTo) : null);
        if (newEffTo && newEffTo < newEffFrom) throw new Error('Effective To cannot precede Effective From.');

        await new sql.Request(transaction)
          .input('id', sql.BigInt, priceId)
          .input('effFrom', sql.Date, newEffFrom)
          .input('effTo', sql.Date, newEffTo)
          .input('remarks', sql.NVarChar(500), payload.remarks !== undefined ? payload.remarks : existing.Remarks)
          .input('userId', sql.Int, actor.userId)
          .query(`
            UPDATE Medicine_ProcurementPrices
            SET EffectiveFrom = @effFrom, EffectiveTo = @effTo, Remarks = @remarks, UpdatedBy = @userId, UpdatedAt = SYSUTCDATETIME()
            WHERE ProcurementPriceID = @id
          `);

        await this.logAudit(transaction, {
          procurementPriceId: priceId,
          medicineId: existing.MedicineID,
          eventType: 'VALIDITY_CORRECTED',
          previousUnitCost: existing.UnitCost,
          newUnitCost: existing.UnitCost,
          previousEffectiveFrom: this.toIsoDate(existing.EffectiveFrom),
          newEffectiveFrom: newEffFrom,
          previousEffectiveTo: existing.EffectiveTo ? this.toIsoDate(existing.EffectiveTo) : null,
          newEffectiveTo: newEffTo,
          procurementReference: existing.ProcurementReference,
          reason: payload.reason || payload.remarks || 'Validity dates corrected by Admin',
          performedByUserId: actor.userId
        });

        await transaction.commit();
        return { success: true, message: 'Procurement price validity updated.' };
      }

      // Editable states: Draft, Pending Approval, Rejected (resets to Draft unless submitted)
      const unitCost = payload.unitCost !== undefined ? Number(payload.unitCost) : Number(existing.UnitCost);
      const conversionFactor = payload.unitConversionFactor !== undefined ? Number(payload.unitConversionFactor) : Number(existing.UnitConversionFactor || 1);
      const effectiveFrom = payload.effectiveFrom ? this.toIsoDate(payload.effectiveFrom) : this.toIsoDate(existing.EffectiveFrom);
      const effectiveTo = payload.effectiveTo !== undefined ? (payload.effectiveTo ? this.toIsoDate(payload.effectiveTo) : null) : (existing.EffectiveTo ? this.toIsoDate(existing.EffectiveTo) : null);
      if (unitCost <= 0 || conversionFactor <= 0) throw new Error('Unit cost and conversion factor must be positive.');
      if (effectiveTo && effectiveTo < effectiveFrom) throw new Error('Effective To cannot precede Effective From.');

      const normalizedBaseUnitCost = Number((unitCost / conversionFactor).toFixed(4));
      const nextStatus = existing.Status === 'Rejected' ? 'Draft' : existing.Status;

      await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .input('unitId', sql.Int, payload.unitId ? Number(payload.unitId) : existing.UnitID)
        .input('convFactor', sql.Decimal(18, 4), conversionFactor)
        .input('unitCost', sql.Decimal(18, 4), unitCost)
        .input('normCost', sql.Decimal(18, 4), normalizedBaseUnitCost)
        .input('supplierId', sql.Int, payload.supplierId !== undefined ? (payload.supplierId ? Number(payload.supplierId) : null) : existing.SupplierID)
        .input('procRef', sql.NVarChar(150), payload.procurementReference !== undefined ? (payload.procurementReference || null) : existing.ProcurementReference)
        .input('effFrom', sql.Date, effectiveFrom)
        .input('effTo', sql.Date, effectiveTo)
        .input('status', sql.NVarChar(30), nextStatus)
        .input('remarks', sql.NVarChar(500), payload.remarks !== undefined ? (payload.remarks || null) : existing.Remarks)
        .input('userId', sql.Int, actor.userId)
        .query(`
          UPDATE Medicine_ProcurementPrices
          SET UnitID = @unitId, UnitConversionFactor = @convFactor, UnitCost = @unitCost, NormalizedBaseUnitCost = @normCost,
              SupplierID = @supplierId, ProcurementReference = @procRef, EffectiveFrom = @effFrom, EffectiveTo = @effTo,
              Status = @status, Remarks = @remarks, UpdatedBy = @userId, UpdatedAt = SYSUTCDATETIME()
          WHERE ProcurementPriceID = @id
        `);

      await this.logAudit(transaction, {
        procurementPriceId: priceId,
        medicineId: existing.MedicineID,
        eventType: 'UPDATED',
        previousUnitCost: existing.UnitCost,
        newUnitCost: unitCost,
        previousEffectiveFrom: this.toIsoDate(existing.EffectiveFrom),
        newEffectiveFrom: effectiveFrom,
        previousEffectiveTo: existing.EffectiveTo ? this.toIsoDate(existing.EffectiveTo) : null,
        newEffectiveTo: effectiveTo,
        procurementReference: payload.procurementReference || existing.ProcurementReference,
        reason: payload.remarks || 'Draft procurement price updated',
        performedByUserId: actor.userId
      });

      await transaction.commit();
      return { success: true, message: 'Procurement price updated.' };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Submit a Draft procurement price for Admin approval.
   */
  static async submitPrice(pool, actorUserId, id) {
    const actor = await this.verifyWarehouseAccess(pool, actorUserId, false);
    const priceId = Number(id);

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const checkRes = await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .query(`SELECT * FROM Medicine_ProcurementPrices WITH (UPDLOCK, HOLDLOCK) WHERE ProcurementPriceID = @id AND IsDeleted = 0`);

      if (checkRes.recordset.length === 0) throw new Error('Procurement price record not found.');
      const existing = checkRes.recordset[0];
      if (!['Draft', 'Rejected'].includes(existing.Status)) {
        const err = new Error(`Cannot submit record in status '${existing.Status}'.`);
        err.statusCode = 400;
        throw err;
      }

      await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .input('userId', sql.Int, actor.userId)
        .query(`
          UPDATE Medicine_ProcurementPrices
          SET Status = 'Pending Approval', SubmittedBy = @userId, SubmittedAt = SYSUTCDATETIME(),
              UpdatedBy = @userId, UpdatedAt = SYSUTCDATETIME()
          WHERE ProcurementPriceID = @id
        `);

      await this.logAudit(transaction, {
        procurementPriceId: priceId,
        medicineId: existing.MedicineID,
        eventType: 'SUBMITTED',
        newUnitCost: existing.UnitCost,
        newEffectiveFrom: this.toIsoDate(existing.EffectiveFrom),
        newEffectiveTo: existing.EffectiveTo ? this.toIsoDate(existing.EffectiveTo) : null,
        procurementReference: existing.ProcurementReference,
        reason: 'Submitted for Administrator approval',
        performedByUserId: actor.userId
      });

      await transaction.commit();
      return { success: true, status: 'Pending Approval' };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Admin approves a procurement price -> activates it and preserves/supersedes previous price cleanly.
   */
  static async approvePrice(pool, adminUserId, id, remarks = null, options = {}) {
    const admin = await this.verifyWarehouseAccess(pool, adminUserId, true);
    const priceId = Number(id);
    const todayStr = new Date().toISOString().slice(0, 10);

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const checkRes = await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .query(`SELECT * FROM Medicine_ProcurementPrices WITH (UPDLOCK, HOLDLOCK) WHERE ProcurementPriceID = @id AND IsDeleted = 0`);

      if (checkRes.recordset.length === 0) {
        const err = new Error('Procurement price record not found.');
        err.statusCode = 404;
        throw err;
      }
      const target = checkRes.recordset[0];
      if (!['Draft', 'Pending Approval'].includes(target.Status)) {
        const err = new Error(`Cannot approve record in status '${target.Status}'.`);
        err.statusCode = 400;
        throw err;
      }

      const medStatusRes = await new sql.Request(transaction)
        .input('medId', sql.Int, target.MedicineID)
        .query(`SELECT ProductName, Status, ISNULL(IsActive, 1) AS IsActive FROM Warehouse_Medicines WHERE MedicineID = @medId AND IsDeleted = 0`);
      const medLifecycle = medStatusRes.recordset[0];
      const medIsActive = medLifecycle && Boolean(medLifecycle.IsActive) && String(medLifecycle.Status || '').toLowerCase().trim() === 'active';
      if (!medIsActive && !Boolean(options?.allowInactiveException)) {
        const err = new Error(`Cannot approve/activate procurement price for Inactive medicine '${medLifecycle?.ProductName || target.MedicineID}'.`);
        err.statusCode = 400;
        throw err;
      }

      const newEffFrom = this.toIsoDate(target.EffectiveFrom);

      // Find prior active records in the same scope (MedicineID + UnitID + same SupplierID)
      const priorReq = new sql.Request(transaction);
      priorReq.input('medId', sql.Int, target.MedicineID);
      priorReq.input('unitId', sql.Int, target.UnitID);
      priorReq.input('supplierId', sql.Int, target.SupplierID);
      priorReq.input('targetId', sql.BigInt, priceId);

      const priorRes = await priorReq.query(`
        SELECT *
        FROM Medicine_ProcurementPrices WITH (UPDLOCK, HOLDLOCK)
        WHERE MedicineID = @medId
          AND UnitID = @unitId
          AND ISNULL(SupplierID, 0) = ISNULL(@supplierId, 0)
          AND ProcurementPriceID <> @targetId
          AND IsDeleted = 0
          AND Status = 'Active'
      `);

      for (const prior of priorRes.recordset) {
        const priorFrom = this.toIsoDate(prior.EffectiveFrom);
        const priorTo = prior.EffectiveTo ? this.toIsoDate(prior.EffectiveTo) : null;

        // If new price starts in the future relative to prior, close prior the day before newEffFrom
        // and supersede immediately if newEffFrom <= today; otherwise keep prior valid until day before newEffFrom!
        const dayBeforeNew = new Date(newEffFrom + 'T00:00:00Z');
        dayBeforeNew.setUTCDate(dayBeforeNew.getUTCDate() - 1);
        const dayBeforeStr = dayBeforeNew.toISOString().slice(0, 10);

        const shouldSupersedeNow = newEffFrom <= todayStr || priorFrom >= newEffFrom;
        const closedTo = priorFrom < newEffFrom
          ? (priorTo && priorTo < dayBeforeStr ? priorTo : dayBeforeStr)
          : priorFrom;

        await new sql.Request(transaction)
          .input('pid', sql.BigInt, prior.ProcurementPriceID)
          .input('effTo', sql.Date, closedTo)
          .input('status', sql.NVarChar(30), shouldSupersedeNow ? 'Superseded' : 'Active')
          .input('userId', sql.Int, admin.userId)
          .query(`
            UPDATE Medicine_ProcurementPrices
            SET EffectiveTo = @effTo, Status = @status, UpdatedBy = @userId, UpdatedAt = SYSUTCDATETIME()
            WHERE ProcurementPriceID = @pid
          `);

        await this.logAudit(transaction, {
          procurementPriceId: prior.ProcurementPriceID,
          medicineId: prior.MedicineID,
          eventType: shouldSupersedeNow ? 'SUPERSEDED' : 'VALIDITY_CORRECTED',
          previousUnitCost: prior.UnitCost,
          newUnitCost: prior.UnitCost,
          previousEffectiveFrom: priorFrom,
          newEffectiveFrom: priorFrom,
          previousEffectiveTo: priorTo,
          newEffectiveTo: closedTo,
          procurementReference: prior.ProcurementReference,
          reason: `Superseded/capped by ProcurementPriceID #${priceId} effective ${newEffFrom}`,
          performedByUserId: admin.userId
        });
      }

      // Activate the approved price
      await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .input('adminId', sql.Int, admin.userId)
        .input('remarks', sql.NVarChar(500), remarks || target.Remarks)
        .query(`
          UPDATE Medicine_ProcurementPrices
          SET Status = 'Active',
              ApprovedBy = @adminId,
              ApprovedAt = SYSUTCDATETIME(),
              Remarks = COALESCE(@remarks, Remarks),
              UpdatedBy = @adminId,
              UpdatedAt = SYSUTCDATETIME()
          WHERE ProcurementPriceID = @id
        `);

      await this.logAudit(transaction, {
        procurementPriceId: priceId,
        medicineId: target.MedicineID,
        eventType: 'APPROVED',
        newUnitCost: target.UnitCost,
        newEffectiveFrom: newEffFrom,
        newEffectiveTo: target.EffectiveTo ? this.toIsoDate(target.EffectiveTo) : null,
        procurementReference: target.ProcurementReference,
        reason: remarks || 'Approved and activated procurement price',
        performedByUserId: admin.userId
      });

      await transaction.commit();
      return { success: true, status: 'Active', procurementPriceId: priceId };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Admin rejects a procurement price with mandatory reason.
   */
  static async rejectPrice(pool, adminUserId, id, rejectionReason) {
    const admin = await this.verifyWarehouseAccess(pool, adminUserId, true);
    const priceId = Number(id);
    if (!rejectionReason || !String(rejectionReason).trim()) {
      const err = new Error('Rejection reason is required.');
      err.statusCode = 400;
      throw err;
    }

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
      const checkRes = await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .query(`SELECT * FROM Medicine_ProcurementPrices WITH (UPDLOCK, HOLDLOCK) WHERE ProcurementPriceID = @id AND IsDeleted = 0`);

      if (checkRes.recordset.length === 0) throw new Error('Procurement price record not found.');
      const target = checkRes.recordset[0];
      if (!['Draft', 'Pending Approval'].includes(target.Status)) {
        const err = new Error(`Cannot reject record in status '${target.Status}'.`);
        err.statusCode = 400;
        throw err;
      }

      await new sql.Request(transaction)
        .input('id', sql.BigInt, priceId)
        .input('adminId', sql.Int, admin.userId)
        .input('reason', sql.NVarChar(500), String(rejectionReason).trim())
        .query(`
          UPDATE Medicine_ProcurementPrices
          SET Status = 'Rejected',
              RejectionReason = @reason,
              RejectedBy = @adminId,
              RejectedAt = SYSUTCDATETIME(),
              UpdatedBy = @adminId,
              UpdatedAt = SYSUTCDATETIME()
          WHERE ProcurementPriceID = @id
        `);

      await this.logAudit(transaction, {
        procurementPriceId: priceId,
        medicineId: target.MedicineID,
        eventType: 'REJECTED',
        newUnitCost: target.UnitCost,
        newEffectiveFrom: this.toIsoDate(target.EffectiveFrom),
        procurementReference: target.ProcurementReference,
        reason: String(rejectionReason).trim(),
        performedByUserId: admin.userId
      });

      await transaction.commit();
      return { success: true, status: 'Rejected' };
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  }

  /**
   * Procurement price & batch acquisition reporting queries (Phase 5).
   */
  static async getProcurementReports(pool, filters = {}) {
    const { startDate, endDate, medicineId, supplierId, procurementReference, status } = filters;
    const todayStr = new Date().toISOString().slice(0, 10);

    // 1. Price Revision / History Report
    const histReq = pool.request().input('today', sql.Date, todayStr);
    let histWhere = 'WHERE p.IsDeleted = 0';
    if (medicineId) { histWhere += ' AND p.MedicineID = @medId'; histReq.input('medId', sql.Int, Number(medicineId)); }
    if (supplierId) { histWhere += ' AND p.SupplierID = @supId'; histReq.input('supId', sql.Int, Number(supplierId)); }
    if (procurementReference) { histWhere += ' AND p.ProcurementReference LIKE @pref'; histReq.input('pref', sql.NVarChar(150), `%${procurementReference}%`); }
    if (status && status !== 'ALL') { histWhere += ' AND p.Status = @st'; histReq.input('st', sql.NVarChar(30), status); }
    if (startDate) { histWhere += ' AND p.EffectiveFrom >= @sDate'; histReq.input('sDate', sql.Date, startDate); }
    if (endDate) { histWhere += ' AND p.EffectiveFrom <= @eDate'; histReq.input('eDate', sql.Date, endDate); }

    const revisionsRes = await histReq.query(`
      SELECT
        p.ProcurementPriceID, p.MedicineID, m.ProductName, m.GenericName,
        m.Status AS MedicineStatus, ISNULL(m.IsActive, 1) AS MedicineIsActive,
        pu.UnitName AS PurchasingUnitName, p.UnitConversionFactor,
        p.UnitCost, p.NormalizedBaseUnitCost, s.SupplierName,
        p.ProcurementReference, p.EffectiveFrom, p.EffectiveTo,
        CASE WHEN p.Status = 'Active' AND p.EffectiveTo IS NOT NULL AND p.EffectiveTo < @today THEN 'Expired' ELSE p.Status END AS Status,
        uc.FullName AS CreatedByName, ua.FullName AS ApprovedByName, p.CreatedAt, p.ApprovedAt
      FROM Medicine_ProcurementPrices p
      INNER JOIN Warehouse_Medicines m ON p.MedicineID = m.MedicineID
      LEFT JOIN Warehouse_MedicineUnits pu ON p.UnitID = pu.UnitID
      LEFT JOIN Warehouse_Suppliers s ON p.SupplierID = s.SupplierID
      LEFT JOIN Users uc ON p.CreatedBy = uc.UserID
      LEFT JOIN Users ua ON p.ApprovedBy = ua.UserID
      ${histWhere}
      ORDER BY p.EffectiveFrom DESC, p.ProcurementPriceID DESC
    `);

    // 2. Price Override Report & Variance Comparison (Procurement vs Actual Receiving Cost)
    const ovReq = pool.request();
    let ovWhere = "WHERE dri.IsDeleted = 0 AND dr.IsDeleted = 0";
    if (medicineId) { ovWhere += ' AND dri.MedicineID = @medId'; ovReq.input('medId', sql.Int, Number(medicineId)); }
    if (supplierId) { ovWhere += ' AND dr.SupplierID = @supId'; ovReq.input('supId', sql.Int, Number(supplierId)); }
    if (startDate) { ovWhere += ' AND dr.DeliveryDate >= @sDate'; ovReq.input('sDate', sql.Date, startDate); }
    if (endDate) { ovWhere += ' AND dr.DeliveryDate <= @eDate'; ovReq.input('eDate', sql.Date, endDate); }

    const comparisonRes = await ovReq.query(`
      SELECT
        dr.DeliveryReceiptID, dr.ReferenceNumber AS DRNumber, dr.DeliveryDate, dr.Status AS DRStatus,
        s.SupplierName, dri.DeliveryReceiptItemID, dri.MedicineID, m.ProductName,
        dri.BatchNumber, dri.QuantityReceived,
        dri.UnitCost AS ActualReceivingCost,
        dri.OriginalUnitCost AS ApprovedProcurementCost,
        (dri.UnitCost - ISNULL(dri.OriginalUnitCost, dri.UnitCost)) AS UnitVariance,
        ((dri.UnitCost - ISNULL(dri.OriginalUnitCost, dri.UnitCost)) * dri.QuantityReceived) AS TotalVariance,
        ISNULL(dri.PriceSource, 'LEGACY') AS PriceSource,
        dri.PriceOverrideReason,
        uo.FullName AS OverriddenByName,
        dri.PriceOverriddenAt,
        dri.ProcurementPriceID
      FROM Warehouse_DeliveryReceiptItems dri
      INNER JOIN Warehouse_DeliveryReceipts dr ON dri.DeliveryReceiptID = dr.DeliveryReceiptID
      INNER JOIN Warehouse_Medicines m ON dri.MedicineID = m.MedicineID
      LEFT JOIN Warehouse_Suppliers s ON dr.SupplierID = s.SupplierID
      LEFT JOIN Users uo ON dri.PriceOverriddenBy = uo.UserID
      ${ovWhere}
      ORDER BY dr.DeliveryDate DESC, dri.DeliveryReceiptItemID DESC
    `);

    // 3. Batch Acquisition Cost Valuation Report (strictly from Warehouse_Inventory actual batch UnitCost)
    const batchRes = await pool.request().query(`
      SELECT
        wi.InventoryID, wi.MedicineID, m.ProductName, m.GenericName, u.UnitName AS BaseUnitName,
        m.Status AS MedicineStatus, ISNULL(m.IsActive, 1) AS MedicineIsActive,
        wi.BatchNumber, wi.ExpiryDate, wi.QuantityReceived, wi.QuantityAvailable,
        wi.UnitCost AS BatchAcquisitionCost,
        (wi.QuantityAvailable * wi.UnitCost) AS RemainingBatchValue,
        wi.ProcurementPriceID, ISNULL(wi.PriceSource, 'LEGACY') AS PriceSource,
        dr.ReferenceNumber AS SourceDRNumber, s.SupplierName, wi.CreatedDate AS ReceivedAt
      FROM Warehouse_Inventory wi
      INNER JOIN Warehouse_Medicines m ON wi.MedicineID = m.MedicineID
      LEFT JOIN Warehouse_MedicineUnits u ON m.BaseUnitID = u.UnitID
      LEFT JOIN Warehouse_DeliveryReceiptItems dri ON wi.SourceDeliveryReceiptItemID = dri.DeliveryReceiptItemID
      LEFT JOIN Warehouse_DeliveryReceipts dr ON dri.DeliveryReceiptID = dr.DeliveryReceiptID
      LEFT JOIN Warehouse_Suppliers s ON dr.SupplierID = s.SupplierID
      WHERE wi.IsDeleted = 0
      ORDER BY wi.CreatedDate DESC, wi.InventoryID DESC
    `);

    return {
      revisions: revisionsRes.recordset,
      overrides: comparisonRes.recordset.filter(r => r.PriceSource === 'MANUAL_OVERRIDE'),
      receivingComparison: comparisonRes.recordset,
      batchAcquisitions: batchRes.recordset
    };
  }

  /**
   * Shared transactional helper for Delivery Receipt POST & PUT line items.
   * Resolves applicable procurement price, validates controlled override or missing-price blocking,
   * computes canonical base-unit cost & quantity without double conversion, and preserves traceability.
   */
  static async prepareReceivingItemPricing(transaction, {
    item,
    supplierId = null,
    procurementReference = null,
    deliveryDateStr,
    isReceiving = false,
    actorUserId = 1,
    refNum = null
  }) {
    const resolved = await this.resolveApplicablePrice(transaction, {
      medicineId: item.medicineId,
      unitId: item.purchasingUnitId || item.unitId || null,
      supplierId,
      procurementReference,
      effectiveDate: deliveryDateStr
    });

    const convFactor = Number(
      item.unitConversionFactor ?? (resolved.found ? resolved.UnitConversionFactor : 1)
    ) || 1;
    if (convFactor <= 0) {
      const err = new Error('Unit conversion factor must be greater than zero.');
      err.statusCode = 400;
      throw err;
    }

    // Calculate canonical quantity without double conversion
    const canonicalQty = item.purchasingQuantity !== undefined && item.purchasingQuantity !== null && Number(item.purchasingQuantity) > 0
      ? Math.round(Number(item.purchasingQuantity) * convFactor)
      : Number(item.quantityReceived);

    if (!canonicalQty || canonicalQty <= 0) {
      const err = new Error('Quantity received must be greater than zero.');
      err.statusCode = 400;
      throw err;
    }

    const isOverride = Boolean(item.isPriceOverride);
    let canonicalUnitCost = 0;
    let priceSource = 'UNSPECIFIED';
    let procurementPriceId = resolved.found ? resolved.ProcurementPriceID : null;
    let originalUnitCost = resolved.found ? resolved.NormalizedBaseUnitCost : null;
    let priceOverrideReason = null;
    let priceOverriddenBy = null;

    if (isOverride) {
      if (!actorUserId) {
        const err = new Error('Authentication required to perform a price override.');
        err.statusCode = 401;
        throw err;
      }
      await this.verifyWarehouseAccess(transaction, actorUserId, false);

      const overrideCostRaw = Number(item.unitCost);
      if (!overrideCostRaw || isNaN(overrideCostRaw) || overrideCostRaw <= 0) {
        const err = new Error(`Authorized Price Override for ${resolved.ProductName} requires a valid unit cost > 0.`);
        err.statusCode = 400;
        throw err;
      }
      const reason = String(item.priceOverrideReason || '').trim();
      if (!reason) {
        const err = new Error(`A documented Override Reason is mandatory when overriding unit cost for ${resolved.ProductName}.`);
        err.statusCode = 400;
        throw err;
      }

      canonicalUnitCost = item.isPurchasingUnitCost && convFactor > 1
        ? Number((overrideCostRaw / convFactor).toFixed(4))
        : overrideCostRaw;
      priceSource = 'MANUAL_OVERRIDE';
      priceOverrideReason = reason;
      priceOverriddenBy = Number(actorUserId);
    } else if (resolved.found) {
      // Automatic retrieval of active approved procurement price
      canonicalUnitCost = resolved.NormalizedBaseUnitCost;
      priceSource = 'APPROVED_PROCUREMENT';
    } else {
      // Missing approved procurement price
      if (isReceiving) {
        const err = new Error(
          `No approved procurement price is available for "${resolved.ProductName}". Save as Draft, configure an approved procurement price, or use an authorized Price Override with a documented reason.`
        );
        err.statusCode = 400;
        throw err;
      }
      canonicalUnitCost = Number(item.unitCost || 0);
      priceSource = 'UNSPECIFIED';
    }

    return {
      canonicalQty,
      canonicalUnitCost,
      purchasingUnitId: item.purchasingUnitId || resolved.UnitID || resolved.BaseUnitID || null,
      unitConversionFactor: convFactor,
      procurementPriceId,
      originalUnitCost,
      priceSource,
      priceOverrideReason,
      priceOverriddenBy,
      resolvedProductName: resolved.ProductName,
      procurementReference: resolved.ProcurementReference || procurementReference || refNum || null
    };
  }
}

module.exports = ProcurementPriceService;
