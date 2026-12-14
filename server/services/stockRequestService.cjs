const sql = require('mssql');

/**
 * StockRequestService — Central Warehouse & Pharmacy Inventory Control & Fulfillment Workflow
 *
 * Separates administrative Request Approval from physical Stock Release:
 *  - Pharmacy may submit replenishment requests regardless of Warehouse stock availability (even 0).
 *  - Warehouse Admin may approve valid requests even at 0 available stock without deducting/reserving inventory.
 *  - Stock Release is an independent operation restricted to Approved requests and strictly validated
 *    against live unreserved non-expired Warehouse inventory using FEFO batch allocation inside SQL transactions.
 *  - Every state transition and stock release writes immutable audit trail records.
 */
class StockRequestService {
    static STATUS = {
        SUBMITTED: 'SUBMITTED',
        UNDER_REVIEW: 'UNDER_REVIEW',
        APPROVED: 'APPROVED',
        PARTIALLY_APPROVED: 'PARTIALLY_APPROVED',
        AWAITING_REPLENISHMENT: 'AWAITING_REPLENISHMENT',
        STOCK_UNAVAILABLE: 'STOCK_UNAVAILABLE',
        PARTIALLY_FULFILLED: 'PARTIALLY_FULFILLED',
        READY_FOR_FULFILLMENT: 'READY_FOR_FULFILLMENT',
        FULFILLED: 'FULFILLED',
        REJECTED: 'REJECTED',
        CANCELLED: 'CANCELLED',
    };

    static normalizeStatus(status) {
        return String(status || '').trim().toUpperCase().replace(/\s+/g, '_');
    }

    static isPendingReviewStatus(status) {
        return ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'AWAITING_REPLENISHMENT', 'STOCK_UNAVAILABLE'].includes(this.normalizeStatus(status));
    }

    static isApprovableStatus(status) {
        return [
            'SUBMITTED',
            'PENDING',
            'UNDER_REVIEW',
            'AWAITING_REPLENISHMENT',
            'STOCK_UNAVAILABLE',
            'PARTIALLY_APPROVED',
            'PARTIALLY_FULFILLED',
            'PARTIALLY_RECEIVED',
        ].includes(this.normalizeStatus(status));
    }

    static isApprovedReleasableStatus(status) {
        return [
            'APPROVED',
            'PARTIALLY_APPROVED',
            'READY_FOR_FULFILLMENT',
            'READY_FOR_ISSUANCE',
            'PARTIALLY_FULFILLED',
            'PARTIALLY_RECEIVED',
            'RESERVED',
        ].includes(this.normalizeStatus(status));
    }

    static isTerminalStatus(status) {
        return ['REJECTED', 'CANCELLED', 'FULFILLED', 'COMPLETED', 'RECEIVED'].includes(this.normalizeStatus(status));
    }

    static httpError(message, statusCode = 400) {
        const err = new Error(message);
        err.statusCode = statusCode;
        return err;
    }

    /**
     * Resolve user identity and optionally assert Warehouse/Admin privileges.
     */
    static async resolveActor(poolOrTx, userId, { requireWarehouseAdmin = false, requireActive = true } = {}) {
        const uid = Number(userId);
        if (!Number.isInteger(uid) || uid <= 0) {
            throw this.httpError('Unauthorized: Valid authenticated user ID is required.', 401);
        }

        const req = new sql.Request(poolOrTx);
        req.input('UserID', sql.Int, uid);
        const res = await req.query(`
            SELECT UserID, Username, FullName, Role, IsActive, LocationID
            FROM Users
            WHERE UserID = @UserID
        `);

        if (res.recordset.length === 0) {
            throw this.httpError(`Unauthorized: User ID ${uid} does not exist.`, 401);
        }

        const user = res.recordset[0];
        if (requireActive && !user.IsActive) {
            throw this.httpError('Unauthorized: User account is inactive.', 401);
        }

        const rawRole = String(user.Role || '').toLowerCase().trim();
        const isWarehouseOrAdmin =
            rawRole === 'admin' ||
            rawRole.includes('warehouse') ||
            rawRole.includes('management');

        if (requireWarehouseAdmin && !isWarehouseOrAdmin) {
            throw this.httpError(
                'Access Denied: Only Central Warehouse Administrator or System Administrator personnel may perform this action.',
                403
            );
        }

        return {
            userId: Number(user.UserID),
            username: user.Username,
            fullName: user.FullName,
            role: user.Role,
            locationId: user.LocationID ? Number(user.LocationID) : null,
            isWarehouseOrAdmin,
        };
    }

    /**
     * Write an immutable workflow audit entry inside the active transaction or pool.
     */
    static async logAudit(poolOrTx, {
        stockRequestId,
        distributionId = null,
        action,
        previousStatus = null,
        newStatus = null,
        actorUserId,
        actorRole = null,
        notes = null,
        metadata = null,
    }) {
        const req = new sql.Request(poolOrTx);
        req.input('StockRequestID', sql.BigInt, stockRequestId);
        req.input('DistributionID', sql.BigInt, distributionId || null);
        req.input('Action', sql.NVarChar(60), action);
        req.input('PreviousStatus', sql.NVarChar(50), previousStatus || null);
        req.input('NewStatus', sql.NVarChar(50), newStatus || null);
        req.input('ActorUserID', sql.Int, actorUserId);
        req.input('ActorRole', sql.NVarChar(50), actorRole || null);
        req.input('Notes', sql.NVarChar(sql.MAX), notes || null);
        req.input('MetadataJson', sql.NVarChar(sql.MAX), metadata ? JSON.stringify(metadata) : null);

        await req.query(`
            INSERT INTO Warehouse_StockRequestAudit (
                StockRequestID, DistributionID, Action, PreviousStatus, NewStatus,
                ActorUserID, ActorRole, Notes, MetadataJson, CreatedDate
            ) VALUES (
                @StockRequestID, @DistributionID, @Action, @PreviousStatus, @NewStatus,
                @ActorUserID, @ActorRole, @Notes, @MetadataJson, SYSUTCDATETIME()
            )
        `);
    }

    /**
     * Authoritative Warehouse stock calculation across all non-deleted batches at LocationID (default 1).
     * Separates eligible active non-expired stock from reserved, expired, and damaged/quarantined stock.
     */
    static async calculateAvailableStock(poolOrTx, medicineId, locationId = 1) {
        const req = new sql.Request(poolOrTx);
        req.input('MedicineID', sql.Int, medicineId);
        req.input('LocationID', sql.Int, locationId);

        const result = await req.query(`
            SELECT
                ISNULL(SUM(
                    CASE
                        WHEN Status = 'Active' AND (ExpiryDate IS NULL OR ExpiryDate > CAST(GETUTCDATE() AS DATE))
                        THEN QuantityAvailable
                        ELSE 0
                    END
                ), 0) AS AvailableUnreservedQuantity,
                ISNULL(SUM(
                    CASE
                        WHEN Status = 'Active' AND (ExpiryDate IS NULL OR ExpiryDate > CAST(GETUTCDATE() AS DATE))
                        THEN ReservedQuantity
                        ELSE 0
                    END
                ), 0) AS ReservedQuantity,
                ISNULL(SUM(
                    CASE
                        WHEN ExpiryDate IS NOT NULL AND ExpiryDate <= CAST(GETUTCDATE() AS DATE)
                        THEN (QuantityAvailable + ReservedQuantity + ExpiredQuantity)
                        ELSE ExpiredQuantity
                    END
                ), 0) AS ExpiredQuantity,
                ISNULL(SUM(
                    CASE
                        WHEN Status IN ('Quarantine', 'Damaged', 'Blocked')
                        THEN (QuantityAvailable + ReservedQuantity + DamagedQuantity)
                        ELSE DamagedQuantity
                    END
                ), 0) AS DamagedQuantity
            FROM Warehouse_Inventory
            WHERE MedicineID = @MedicineID
              AND LocationID = @LocationID
              AND IsDeleted = 0
        `);

        const row = result.recordset[0] || {};
        const availableUnreservedQuantity = Number(row.AvailableUnreservedQuantity || 0);
        const reservedQuantity = Number(row.ReservedQuantity || 0);
        const expiredQuantity = Number(row.ExpiredQuantity || 0);
        const damagedQuantity = Number(row.DamagedQuantity || 0);
        const unavailableQuantity = expiredQuantity + damagedQuantity;
        const physicalStock = availableUnreservedQuantity + reservedQuantity + unavailableQuantity;

        return {
            physicalStock,
            totalStock: physicalStock,
            reservedQuantity,
            availableUnreservedQuantity,
            expiredQuantity,
            damagedQuantity,
            unavailableQuantity,
        };
    }

    /**
     * FEFO Batch Allocation Planner (Preview/Release Helper).
     * - If this request holds active Warehouse_StockReservations for a line item, includes those reserved batches first.
     * - For unapproved demand or legacy unreserved approvals, allocates from eligible unreserved Warehouse_Inventory in FEFO order.
     */
    static async getFefoAllocation(poolOrTx, stockRequestId, releaseOverrides = null) {
        const req = new sql.Request(poolOrTx);
        req.input('StockRequestID', sql.BigInt, stockRequestId);

        const itemsResult = await req.query(`
            SELECT 
                sr.Status AS HeaderStatus,
                sri.StockRequestItemID,
                sri.StockRequestID,
                sri.MedicineID,
                sri.QuantityRequested,
                sri.QuantityApproved,
                sri.QuantityReleased,
                wm.ProductName,
                wm.GenericName,
                COALESCE(mu.UnitName, wm.Form, 'Unit') AS UnitName
            FROM Warehouse_StockRequestItems sri
            JOIN Warehouse_StockRequests sr ON sri.StockRequestID = sr.StockRequestID
            JOIN Warehouse_Medicines wm ON sri.MedicineID = wm.MedicineID
            LEFT JOIN Warehouse_MedicineUnits mu ON wm.BaseUnitID = mu.UnitID
            WHERE sri.StockRequestID = @StockRequestID
              AND sri.IsDeleted = 0
              AND sr.IsDeleted = 0
            ORDER BY sri.StockRequestItemID ASC
        `);

        const requestedItems = itemsResult.recordset;
        const allocations = [];

        for (const item of requestedItems) {
            const approvedQty = Number(item.QuantityApproved || 0);
            const alreadyReleased = Number(item.QuantityReleased || 0);
            const requestedQty = Number(item.QuantityRequested || 0);
            const remainingApproved = Math.max(0, approvedQty - alreadyReleased);
            const remainingRequested = Math.max(0, requestedQty - alreadyReleased);
            const isReleasable = this.isApprovedReleasableStatus(item.HeaderStatus) && remainingApproved > 0;
            const outstanding = isReleasable ? remainingApproved : Math.max(0, requestedQty - approvedQty);

            let targetQty = outstanding;
            if (releaseOverrides && releaseOverrides.has(Number(item.StockRequestItemID))) {
                targetQty = Math.min(remainingRequested, Math.max(0, Number(releaseOverrides.get(Number(item.StockRequestItemID)))));
            } else if (releaseOverrides && releaseOverrides.has(`med:${item.MedicineID}`)) {
                targetQty = Math.min(remainingRequested, Math.max(0, Number(releaseOverrides.get(`med:${item.MedicineID}`))));
            }

            if (targetQty <= 0) continue;

            let remainingToFulfill = targetQty;
            const takenByInventoryId = new Map();

            // 1. Include this request's own Active / Partially Consumed reservations first
            if (isReleasable) {
                const resvReq = new sql.Request(poolOrTx);
                resvReq.input('StockRequestItemID', sql.BigInt, item.StockRequestItemID);
                const resvRes = await resvReq.query(`
                    SELECT
                        r.ReservationID,
                        r.InventoryID,
                        r.ReservedQuantity,
                        wi.BatchNumber,
                        wi.LotNumber,
                        wi.ExpiryDate,
                        wi.UnitCost,
                        wi.CreatedDate
                    FROM Warehouse_StockReservations r
                    JOIN Warehouse_Inventory wi ON r.InventoryID = wi.InventoryID
                    WHERE r.StockRequestItemID = @StockRequestItemID
                      AND r.Status IN ('Active', 'Partially Consumed')
                      AND r.IsDeleted = 0
                      AND wi.IsDeleted = 0
                      AND wi.Status = 'Active'
                      AND (wi.ExpiryDate IS NULL OR wi.ExpiryDate > CAST(GETUTCDATE() AS DATE))
                    ORDER BY
                      CASE WHEN wi.ExpiryDate IS NULL THEN 1 ELSE 0 END,
                      wi.ExpiryDate ASC,
                      wi.CreatedDate ASC,
                      wi.InventoryID ASC
                `);

                for (const rb of resvRes.recordset) {
                    if (remainingToFulfill <= 0) break;
                    const takeResv = Math.min(remainingToFulfill, Number(rb.ReservedQuantity || 0));
                    if (takeResv <= 0) continue;
                    takenByInventoryId.set(Number(rb.InventoryID), takeResv);
                    allocations.push({
                        stockRequestItemId: Number(item.StockRequestItemID),
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        genericName: item.GenericName,
                        unitName: item.UnitName || 'Unit',
                        requestedQuantity: requestedQty,
                        outstandingQuantity: outstanding,
                        inventoryId: Number(rb.InventoryID),
                        reservationId: Number(rb.ReservationID),
                        isReservedForThisRequest: true,
                        batchNumber: rb.BatchNumber || rb.LotNumber || 'BATCH-DEFAULT',
                        lotNumber: rb.LotNumber,
                        expiryDate: rb.ExpiryDate ? new Date(rb.ExpiryDate).toISOString().slice(0, 10) : null,
                        batchAvailableQuantity: Number(rb.ReservedQuantity || 0),
                        allocatedQuantity: takeResv,
                        unitCost: Number(rb.UnitCost || 0),
                        shortageQuantity: 0,
                    });
                    remainingToFulfill -= takeResv;
                }
            }

            // 2. Preview unreserved eligible batches (for unapproved preview or legacy unreserved approvals)
            if (remainingToFulfill > 0) {
                const invReq = new sql.Request(poolOrTx);
                invReq.input('MedicineID', sql.Int, item.MedicineID);
                invReq.input('LocationID', sql.Int, 1);

                const invResult = await invReq.query(`
                    SELECT 
                        InventoryID,
                        BatchNumber,
                        LotNumber,
                        ExpiryDate,
                        QuantityAvailable,
                        ReservedQuantity,
                        UnitCost,
                        LocationID,
                        CreatedDate
                    FROM Warehouse_Inventory
                    WHERE MedicineID = @MedicineID
                      AND LocationID = @LocationID
                      AND QuantityAvailable > 0
                      AND Status = 'Active'
                      AND IsDeleted = 0
                      AND (ExpiryDate IS NULL OR ExpiryDate > CAST(GETUTCDATE() AS DATE))
                    ORDER BY 
                      CASE WHEN ExpiryDate IS NULL THEN 1 ELSE 0 END,
                      ExpiryDate ASC,
                      CreatedDate ASC,
                      InventoryID ASC
                `);

                for (const batch of invResult.recordset) {
                    if (remainingToFulfill <= 0) break;
                    const allocQty = Math.min(remainingToFulfill, Number(batch.QuantityAvailable));
                    if (allocQty <= 0) continue;
                    allocations.push({
                        stockRequestItemId: Number(item.StockRequestItemID),
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        genericName: item.GenericName,
                        unitName: item.UnitName || 'Unit',
                        requestedQuantity: requestedQty,
                        outstandingQuantity: outstanding,
                        inventoryId: Number(batch.InventoryID),
                        reservationId: null,
                        isReservedForThisRequest: false,
                        batchNumber: batch.BatchNumber || batch.LotNumber || 'BATCH-DEFAULT',
                        lotNumber: batch.LotNumber,
                        expiryDate: batch.ExpiryDate ? new Date(batch.ExpiryDate).toISOString().slice(0, 10) : null,
                        batchAvailableQuantity: Number(batch.QuantityAvailable),
                        allocatedQuantity: allocQty,
                        unitCost: Number(batch.UnitCost || 0),
                        shortageQuantity: 0,
                    });
                    remainingToFulfill -= allocQty;
                }
            }

            if (remainingToFulfill > 0) {
                allocations.push({
                    stockRequestItemId: Number(item.StockRequestItemID),
                    medicineId: Number(item.MedicineID),
                    productName: item.ProductName,
                    genericName: item.GenericName,
                    unitName: item.UnitName || 'Unit',
                    requestedQuantity: requestedQty,
                    outstandingQuantity: outstanding,
                    inventoryId: null,
                    reservationId: null,
                    isReservedForThisRequest: false,
                    batchNumber: 'INSUFFICIENT ELIGIBLE STOCK',
                    lotNumber: 'N/A',
                    expiryDate: null,
                    batchAvailableQuantity: 0,
                    allocatedQuantity: 0,
                    unitCost: 0,
                    shortageQuantity: remainingToFulfill,
                });
            }
        }

        return allocations;
    }

    /**
     * Submit a new Pharmacy Stock Request.
     * Permissive on Warehouse inventory: ZERO-stock items MUST be allowed to submit cleanly.
     */
    static async createStockRequest(pool, authUser, payload) {
        const rawUserId = Number(authUser.userId || authUser.UserID || payload.userId || 1);
        const actor = await this.resolveActor(pool, rawUserId, { requireWarehouseAdmin: false });
        const userLocationId = Number(authUser.locationId || authUser.LocationID || actor.locationId || 2);

        const {
            priority = 'Routine',
            purpose = 'City Pharmacy Replenishment',
            remarks = '',
            requiredDate = null,
            items = [],
        } = payload;

        const normalizedPriority = ['Routine', 'Urgent', 'Emergency'].includes(priority) ? priority : 'Routine';

        if (!purpose || !String(purpose).trim()) {
            throw this.httpError('Purpose is required for submission.');
        }

        if (!Array.isArray(items) || items.length === 0) {
            throw this.httpError('At least one medicine item must be included in the request.');
        }

        let parsedRequiredDate = null;
        if (requiredDate) {
            const d = new Date(requiredDate);
            if (isNaN(d.getTime())) {
                throw this.httpError('Invalid Required Date supplied.');
            }
            parsedRequiredDate = d;
        }

        const seenMedicines = new Set();
        const sanitizedItems = [];
        for (const it of items) {
            const mid = Number(it.medicineId || it.MedicineID);
            const qty = Number(it.quantity || it.QuantityRequested || it.RequestedQuantity);
            if (!Number.isInteger(mid) || mid <= 0) {
                throw this.httpError('Each line item must specify a valid Medicine ID.');
            }
            if (!Number.isInteger(qty) || qty <= 0) {
                throw this.httpError('Each line item must have a positive whole-number quantity.');
            }
            if (seenMedicines.has(mid)) {
                throw this.httpError(`Duplicate Medicine ID ${mid} in the same stock request. Combine quantities onto one line item.`);
            }
            seenMedicines.add(mid);
            sanitizedItems.push({ medicineId: mid, quantity: qty, unitId: Number(it.unitId || 1) });
        }

        // Prevent rapid accidental double-submission (identical user + purpose within last 3 seconds)
        const dupReq = pool.request();
        dupReq.input('UserID', sql.Int, actor.userId);
        dupReq.input('Purpose', sql.NVarChar, String(purpose).trim());
        const recentRes = await dupReq.query(`
            SELECT TOP 1 sr.StockRequestID, sr.RequestNumber
            FROM Warehouse_StockRequests sr
            WHERE sr.RequestedByUserID = @UserID
              AND sr.Purpose = @Purpose
              AND sr.IsDeleted = 0
              AND DATEDIFF(SECOND, sr.CreatedDate, SYSUTCDATETIME()) <= 3
            ORDER BY sr.StockRequestID DESC
        `);
        if (recentRes.recordset.length > 0) {
            throw this.httpError(`Duplicate rapid submission blocked. Request ${recentRes.recordset[0].RequestNumber} was just submitted.`);
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '');
            const countReq = new sql.Request(transaction);
            const countRes = await countReq.query(
                `SELECT ISNULL(MAX(TRY_CAST(RIGHT(RequestNumber, 4) AS INT)), 0) AS maxSeq FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK) WHERE RequestNumber LIKE 'SR-PHM-${datePrefix}-%'`
            );
            const seq = (countRes.recordset[0]?.maxSeq || 0) + 1;
            const requestNumber = `SR-PHM-${datePrefix}-${String(seq).padStart(4, '0')}`;

            const srReq = new sql.Request(transaction);
            srReq.input('RequestNumber', sql.NVarChar, requestNumber);
            srReq.input('RequestingLocationID', sql.Int, userLocationId);
            srReq.input('RequestedByUserID', sql.Int, actor.userId);
            srReq.input('Priority', sql.NVarChar, normalizedPriority);
            srReq.input('Purpose', sql.NVarChar, String(purpose).trim());
            srReq.input('Remarks', sql.NVarChar(sql.MAX), remarks ? String(remarks).trim() : null);
            srReq.input('RequiredDate', sql.DateTime2, parsedRequiredDate);
            srReq.input('Status', sql.NVarChar(50), this.STATUS.SUBMITTED);
            srReq.input('CreatedBy', sql.Int, actor.userId);

            const srRes = await srReq.query(`
                INSERT INTO Warehouse_StockRequests (
                    RequestNumber, RequestingLocationID, RequestedByUserID, Priority, Purpose,
                    Remarks, RequiredDate, Status, CreatedBy, CreatedDate, IsDeleted
                )
                OUTPUT INSERTED.StockRequestID
                VALUES (
                    @RequestNumber, @RequestingLocationID, @RequestedByUserID, @Priority, @Purpose,
                    @Remarks, @RequiredDate, @Status, @CreatedBy, SYSUTCDATETIME(), 0
                )
            `);
            const stockRequestId = Number(srRes.recordset[0].StockRequestID);

            const legacyReq = new sql.Request(transaction);
            legacyReq.input('userId', sql.Int, actor.userId);
            legacyReq.input('remarks', sql.NVarChar, String(purpose).trim());
            const legacyRes = await legacyReq.query(`
                INSERT INTO Stock_Request (RequestedBy, Remarks, Status, RequestDate)
                OUTPUT INSERTED.RequestID
                VALUES (@userId, @remarks, 'Pending', SYSUTCDATETIME())
            `);
            const legacyRequestId = Number(legacyRes.recordset[0].RequestID);

            const stockSnapshots = [];
            for (const it of sanitizedItems) {
                const medCheckReq = new sql.Request(transaction);
                medCheckReq.input('MedicineID', sql.Int, it.medicineId);
                const medRes = await medCheckReq.query(`
                    SELECT MedicineID, ProductName, BaseUnitID, Status, ISNULL(IsActive, 1) AS IsActive
                    FROM Warehouse_Medicines
                    WHERE MedicineID = @MedicineID AND IsDeleted = 0
                `);
                if (medRes.recordset.length === 0) {
                    throw this.httpError(`Medicine ID ${it.medicineId} does not exist or is inactive.`);
                }
                const med = medRes.recordset[0];
                if (!Boolean(med.IsActive) || String(med.Status || '').toLowerCase().trim() !== 'active') {
                    throw this.httpError(`Medicine '${med.ProductName}' is inactive and cannot be requested.`);
                }

                const stock = await this.calculateAvailableStock(transaction, it.medicineId, 1);
                stockSnapshots.push({
                    medicineId: it.medicineId,
                    productName: med.ProductName,
                    requestedQuantity: it.quantity,
                    warehouseAvailableAtSubmission: stock.availableUnreservedQuantity,
                    estimatedShortageAtSubmission: Math.max(0, it.quantity - stock.availableUnreservedQuantity),
                });

                const itemReq = new sql.Request(transaction);
                itemReq.input('StockRequestID', sql.BigInt, stockRequestId);
                itemReq.input('MedicineID', sql.Int, it.medicineId);
                itemReq.input('QuantityRequested', sql.Int, it.quantity);
                itemReq.input('CreatedBy', sql.Int, actor.userId);

                await itemReq.query(`
                    INSERT INTO Warehouse_StockRequestItems (
                        StockRequestID, MedicineID, QuantityRequested, QuantityApproved,
                        QuantityReleased, QuantityUnfulfilled, CreatedBy, CreatedDate, IsDeleted
                    ) VALUES (
                        @StockRequestID, @MedicineID, @QuantityRequested, 0,
                        0, 0, @CreatedBy, SYSUTCDATETIME(), 0
                    )
                `);

                const legacyItemReq = new sql.Request(transaction);
                legacyItemReq.input('requestId', sql.Int, legacyRequestId);
                legacyItemReq.input('medicineId', sql.Int, it.medicineId);
                legacyItemReq.input('quantity', sql.Int, it.quantity);
                legacyItemReq.input('unitId', sql.Int, med.BaseUnitID || it.unitId || 1);
                await legacyItemReq.query(`
                    INSERT INTO Stock_Request_Details (RequestID, MedicineID, QuantityRequested, UnitID)
                    VALUES (@requestId, @medicineId, @quantity, @unitId)
                `);
            }

            await this.logAudit(transaction, {
                stockRequestId,
                action: 'CREATED',
                previousStatus: null,
                newStatus: this.STATUS.SUBMITTED,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: remarks ? `Submitted by Pharmacy: ${String(remarks).trim()}` : `Submitted for ${purpose.trim()}`,
                metadata: { priority: normalizedPriority, requiredDate: parsedRequiredDate, items: stockSnapshots },
            });

            await transaction.commit();
            return {
                success: true,
                stockRequestId,
                requestNumber,
                legacyRequestId,
                status: this.STATUS.SUBMITTED,
                itemCount: sanitizedItems.length,
                itemsSnapshot: stockSnapshots,
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Get comprehensive review & fulfillment details for Warehouse Admin and Pharmacy.
     * Exposes Requested, Total Warehouse Stock, Reserved, Unavailable (Expired/Damaged),
     * Available-to-Release, Released, Remaining, Shortage, FEFO proposals, Distributions, and Audit Trail.
     */
    static async getStockRequestReviewDetails(pool, stockRequestId) {
        const srReq = pool.request();
        srReq.input('StockRequestID', sql.BigInt, stockRequestId);

        const srRes = await srReq.query(`
            SELECT 
                sr.*,
                COALESCE(wl.LocationName, 'City Health Pharmacy') AS RequestingFacility,
                uReq.FullName AS RequesterName,
                uRev.FullName AS UnderReviewByName,
                uApp.FullName AS ApprovedByName,
                uRej.FullName AS RejectedByName,
                uSh.FullName AS ShortageUpdatedByName
            FROM Warehouse_StockRequests sr
            LEFT JOIN Warehouse_Locations wl ON sr.RequestingLocationID = wl.LocationID
            LEFT JOIN Users uReq ON sr.RequestedByUserID = uReq.UserID
            LEFT JOIN Users uRev ON sr.UnderReviewByUserID = uRev.UserID
            LEFT JOIN Users uApp ON sr.ApprovedByUserID = uApp.UserID
            LEFT JOIN Users uRej ON sr.RejectedByUserID = uRej.UserID
            LEFT JOIN Users uSh ON sr.ShortageUpdatedByUserID = uSh.UserID
            WHERE sr.StockRequestID = @StockRequestID AND sr.IsDeleted = 0
        `);

        if (srRes.recordset.length === 0) {
            throw this.httpError(`Stock Request ${stockRequestId} not found.`, 404);
        }

        const header = srRes.recordset[0];
        const normStatus = this.normalizeStatus(header.Status);

        const itemsReq = pool.request();
        itemsReq.input('StockRequestID', sql.BigInt, stockRequestId);
        const itemsRes = await itemsReq.query(`
            SELECT 
                sri.*,
                wm.ProductName,
                wm.GenericName,
                wm.Dosage,
                wm.Form,
                COALESCE(mu.UnitName, wm.Form, 'Unit') AS UnitName
            FROM Warehouse_StockRequestItems sri
            JOIN Warehouse_Medicines wm ON sri.MedicineID = wm.MedicineID
            LEFT JOIN Warehouse_MedicineUnits mu ON wm.BaseUnitID = mu.UnitID
            WHERE sri.StockRequestID = @StockRequestID AND sri.IsDeleted = 0
            ORDER BY sri.StockRequestItemID ASC
        `);

        const resvReq = pool.request();
        resvReq.input('StockRequestID', sql.BigInt, stockRequestId);
        const resvRes = await resvReq.query(`
            SELECT r.*, wm.ProductName, wi.BatchNumber, wi.LotNumber, wi.ExpiryDate
            FROM Warehouse_StockReservations r
            JOIN Warehouse_Medicines wm ON r.MedicineID = wm.MedicineID
            JOIN Warehouse_Inventory wi ON r.InventoryID = wi.InventoryID
            WHERE r.StockRequestID = @StockRequestID
              AND r.IsDeleted = 0
              AND r.Status IN ('Active', 'Partially Consumed')
        `);
        const activeReservations = resvRes.recordset || [];

        const fefoAll = await this.getFefoAllocation(pool, stockRequestId);

        let totalRequested = 0;
        let totalApproved = 0;
        let totalReleased = 0;
        let totalRemaining = 0;
        let totalRemainingToApprove = 0;
        let totalRemainingToRelease = 0;
        let totalApprovableNow = 0;
        let totalPhysicalStock = 0;
        let totalReservedStock = 0;
        let totalReservedForThisRequest = 0;
        let totalUnavailableStock = 0;
        let totalAvailable = 0;
        let totalReleasable = 0;
        let totalShortage = 0;

        const isTerminal = this.isTerminalStatus(header.Status);
        const isApprovableState = this.isApprovableStatus(header.Status);
        const isReleasableState = this.isApprovedReleasableStatus(header.Status);

        const items = [];
        for (const it of itemsRes.recordset) {
            const stock = await this.calculateAvailableStock(pool, it.MedicineID, 1);
            const reqQty = Number(it.QuantityRequested || 0);
            const appQty = Number(it.QuantityApproved || 0);
            const relQty = Number(it.QuantityReleased || 0);
            const availQty = stock.availableUnreservedQuantity;

            const reservedForItem = activeReservations
                .filter(r => Number(r.StockRequestItemID) === Number(it.StockRequestItemID))
                .reduce((sum, r) => sum + Number(r.ReservedQuantity || 0), 0);

            const remainingToApprove = isTerminal ? 0 : Math.max(0, reqQty - appQty);
            const remainingToRelease = isTerminal ? 0 : Math.max(0, appQty - relQty);
            const maxApprovableQty = Math.min(remainingToApprove, availQty);

            const effectiveTarget = isReleasableState ? appQty : reqQty;
            const remainingQty = isTerminal ? 0 : Math.max(0, effectiveTarget - relQty);
            const releasableQty = isReleasableState
                ? Math.min(remainingToRelease, availQty + reservedForItem)
                : maxApprovableQty;

            const demandForShortage = isReleasableState && remainingToApprove === 0
                ? remainingToRelease
                : Math.max(0, reqQty - Math.max(appQty, relQty));
            const eligibleSupplyForShortage = isReleasableState && remainingToApprove === 0
                ? (availQty + reservedForItem)
                : availQty;
            const shortageQty = isTerminal ? 0 : Math.max(0, demandForShortage - eligibleSupplyForShortage);

            let stockCondition = 'SUFFICIENT';
            if ((isReleasableState && remainingToRelease === 0 && remainingToApprove === 0) || (reqQty > 0 && relQty >= reqQty)) {
                stockCondition = 'FULFILLED';
            } else if (availQty <= 0 && reservedForItem <= 0) {
                stockCondition = 'OUT_OF_STOCK';
            } else if (availQty < remainingToApprove || (isReleasableState && (availQty + reservedForItem) < remainingToRelease)) {
                stockCondition = 'PARTIAL';
            }

            const itemFefo = fefoAll.filter(f => Number(f.stockRequestItemId) === Number(it.StockRequestItemID) && f.inventoryId);

            totalRequested += reqQty;
            totalApproved += appQty;
            totalReleased += relQty;
            totalRemaining += remainingQty;
            totalRemainingToApprove += remainingToApprove;
            totalRemainingToRelease += remainingToRelease;
            totalApprovableNow += maxApprovableQty;
            totalPhysicalStock += stock.physicalStock;
            totalReservedStock += stock.reservedQuantity;
            totalReservedForThisRequest += reservedForItem;
            totalUnavailableStock += stock.unavailableQuantity;
            totalAvailable += availQty;
            totalReleasable += releasableQty;
            totalShortage += shortageQty;

            items.push({
                StockRequestItemID: Number(it.StockRequestItemID),
                StockRequestID: Number(it.StockRequestID),
                MedicineID: Number(it.MedicineID),
                ProductName: it.ProductName,
                GenericName: it.GenericName,
                Dosage: it.Dosage,
                Form: it.Form,
                UnitName: it.UnitName || 'Unit',
                QuantityRequested: reqQty,
                RequestedQuantity: reqQty,
                QuantityApproved: appQty,
                QuantityReleased: relQty,
                QuantityUnfulfilled: Math.max(0, reqQty - Math.max(appQty, relQty)),
                RemainingQuantity: remainingQty,
                RemainingToApprove: remainingToApprove,
                RemainingToRelease: remainingToRelease,
                MaxApprovableQuantity: maxApprovableQty,
                ApprovableQuantity: maxApprovableQty,
                ReservedForThisRequest: reservedForItem,
                PhysicalStock: stock.physicalStock,
                TotalStock: stock.physicalStock,
                ReservedStock: stock.reservedQuantity,
                ReservedQuantity: stock.reservedQuantity,
                ExpiredQuantity: stock.expiredQuantity,
                DamagedQuantity: stock.damagedQuantity,
                UnavailableQuantity: stock.unavailableQuantity,
                AvailableStock: availQty,
                AvailableUnreservedQuantity: availQty,
                ReleasableQuantity: releasableQty,
                ShortageQuantity: shortageQty,
                HasShortage: shortageQty > 0,
                StockCondition: stockCondition,
                FEFOProposals: itemFefo,
                fefoAllocations: itemFefo,
            });
        }

        const isPendingReview = this.isPendingReviewStatus(header.Status);
        const isAwaitingReplenishment = ['AWAITING_REPLENISHMENT', 'STOCK_UNAVAILABLE'].includes(normStatus);
        const allOutOfStock = items.filter(i => i.RemainingToApprove > 0).length > 0 && totalApprovableNow === 0 && totalRemainingToRelease === 0;
        const hasAnyEligibleStock = isReleasableState ? (totalReleasable > 0 || totalApprovableNow > 0) : totalApprovableNow > 0;
        const canApprove = isApprovableState && totalRemainingToApprove > 0 && totalApprovableNow > 0;
        const canPartialApprove = canApprove && (totalApprovableNow < totalRemainingToApprove || items.some(i => i.RemainingToApprove > i.AvailableUnreservedQuantity));
        const canMarkAwaitingReplenishment = !isTerminal && totalRemainingToApprove > 0 && totalApprovableNow === 0 && totalApproved === 0;
        const replenishmentReady = isAwaitingReplenishment && totalApprovableNow > 0;
        const allSufficient = items.filter(i => i.RemainingToApprove > 0).every(i => i.AvailableUnreservedQuantity >= i.RemainingToApprove);

        let fulfillmentReadiness = normStatus;
        if (isAwaitingReplenishment) {
            fulfillmentReadiness = totalApprovableNow > 0 ? 'REPLENISHMENT_READY' : this.STATUS.AWAITING_REPLENISHMENT;
        } else if (isReleasableState) {
            if (totalRemainingToRelease <= 0 && totalRemainingToApprove <= 0) fulfillmentReadiness = this.STATUS.FULFILLED;
            else if (totalReleasable === 0 && totalRemainingToRelease > 0) fulfillmentReadiness = this.STATUS.AWAITING_REPLENISHMENT;
            else if (allSufficient && totalReleased === 0 && totalRemainingToApprove === 0) fulfillmentReadiness = this.STATUS.READY_FOR_FULFILLMENT;
            else if (totalReleased > 0 || totalRemainingToApprove > 0) fulfillmentReadiness = this.STATUS.PARTIALLY_FULFILLED;
            else fulfillmentReadiness = 'PARTIAL_STOCK';
        }

        const distReq = pool.request();
        distReq.input('StockRequestID', sql.BigInt, stockRequestId);
        const distRes = await distReq.query(`
            SELECT 
                d.DistributionID, d.DistributionNumber, d.Status,
                d.ReleasedDate, uRel.FullName AS ReleasedByName,
                d.ReceivedDate, uRec.FullName AS ReceivedByName,
                d.HasDiscrepancy, d.DiscrepancyRemarks, d.Remarks,
                ISNULL((SELECT SUM(Quantity) FROM Warehouse_DistributionItems di WHERE di.DistributionID = d.DistributionID AND di.IsDeleted = 0), 0) AS TotalQuantity,
                ISNULL((SELECT SUM(ReceivedQuantity) FROM Warehouse_DistributionItems di WHERE di.DistributionID = d.DistributionID AND di.IsDeleted = 0), 0) AS TotalReceivedQuantity
            FROM Warehouse_Distributions d
            LEFT JOIN Users uRel ON d.ReleasedByUserID = uRel.UserID
            LEFT JOIN Users uRec ON d.ReceivedByUserID = uRec.UserID
            WHERE d.ReferenceStockRequestID = @StockRequestID AND d.IsDeleted = 0
            ORDER BY d.DistributionID DESC
        `);

        const auditReq = pool.request();
        auditReq.input('StockRequestID', sql.BigInt, stockRequestId);
        const auditRes = await auditReq.query(`
            SELECT 
                a.AuditID, a.StockRequestID, a.DistributionID, a.Action,
                a.PreviousStatus, a.NewStatus, a.ActorUserID, u.FullName AS ActorName,
                COALESCE(a.ActorRole, u.Role) AS ActorRole, a.Notes, a.MetadataJson, a.CreatedDate
            FROM Warehouse_StockRequestAudit a
            LEFT JOIN Users u ON a.ActorUserID = u.UserID
            WHERE a.StockRequestID = @StockRequestID
            ORDER BY a.CreatedDate DESC, a.AuditID DESC
        `);

        return {
            ...header,
            StockRequestID: Number(header.StockRequestID),
            RequestedByName: header.RequesterName,
            RequestDate: header.CreatedDate,
            fulfillmentReadiness,
            summary: {
                itemCount: items.length,
                totalRequested,
                totalApproved,
                totalReleased,
                totalRemaining,
                totalRemainingToApprove,
                totalApprovableNow,
                totalPhysicalStock,
                totalReservedStock,
                totalReservedForThisRequest,
                totalUnavailableStock,
                totalAvailable,
                totalReleasable,
                totalShortage,
                canApprove,
                canPartialApprove,
                canMarkAwaitingReplenishment,
                canReject: !isTerminal && totalReleased === 0 && (isPendingReview || isAwaitingReplenishment),
                canCancel: !isTerminal && totalReleased === 0,
                canRelease: isReleasableState && totalRemaining > 0 && totalReleasable > 0,
                canRecordShortage: (!isTerminal && totalShortage > 0),
                isAwaitingReplenishment,
                replenishmentReady,
                hasAnyEligibleStock,
                allOutOfStock,
                allSufficient,
            },
            items,
            activeReservations,
            distributions: distRes.recordset,
            auditLogs: auditRes.recordset,
        };
    }

    /**
     * Transition a SUBMITTED request into UNDER_REVIEW (Administrative review only, no stock change).
     */
    static async markUnderReview(pool, stockRequestId, adminUserId) {
        const actor = await this.resolveActor(pool, adminUserId, { requireWarehouseAdmin: true });
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const lockReq = new sql.Request(transaction);
            lockReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const lockRes = await lockReq.query(`
                SELECT StockRequestID, RequestNumber, Status
                FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            if (lockRes.recordset.length === 0) {
                throw this.httpError(`Stock request ${stockRequestId} not found.`, 404);
            }

            const sr = lockRes.recordset[0];
            if (!['SUBMITTED', 'PENDING', 'AWAITING_REPLENISHMENT', 'STOCK_UNAVAILABLE'].includes(this.normalizeStatus(sr.Status))) {
                throw this.httpError(`Request ${sr.RequestNumber} cannot be marked under review from status '${sr.Status}'.`);
            }

            const updReq = new sql.Request(transaction);
            updReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updReq.input('Status', sql.NVarChar(50), this.STATUS.UNDER_REVIEW);
            updReq.input('UserID', sql.Int, actor.userId);
            await updReq.query(`
                UPDATE Warehouse_StockRequests
                SET Status = @Status,
                    UnderReviewByUserID = @UserID,
                    UnderReviewDate = SYSUTCDATETIME(),
                    ModifiedBy = @UserID,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID
            `);

            await this.logAudit(transaction, {
                stockRequestId,
                action: 'MARKED_UNDER_REVIEW',
                previousStatus: sr.Status,
                newStatus: this.STATUS.UNDER_REVIEW,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: 'Marked under review by Central Warehouse administrator.',
            });

            await transaction.commit();
            return { success: true, stockRequestId: Number(stockRequestId), requestNumber: sr.RequestNumber, status: this.STATUS.UNDER_REVIEW };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Warehouse Admin Decision: STRICT STOCK-BACKED APPROVAL & ATOMIC FEFO RESERVATION.
     *
     * Rules:
     *  - Cannot approve when Warehouse usable unreserved stock is 0 (must use Awaiting Replenishment).
     *  - Never allows approving more than (remainingUnapproved) or (live unreserved FEFO stock).
     *  - Supports full approval (APPROVED), partial approval across single/multi-item requests (PARTIALLY_APPROVED),
     *    and additional approval rounds after replenishment deliveries arrive.
     *  - Atomically locks eligible FEFO batches, decrements QuantityAvailable, increments ReservedQuantity,
     *    and inserts Active rows in Warehouse_StockReservations without deducting physical shelf stock yet.
     */
    static async approveStockRequest(pool, stockRequestId, adminUserId, payload = {}) {
        const actor = await this.resolveActor(pool, adminUserId, { requireWarehouseAdmin: true });
        const { adminRemarks = '', itemApprovals = [] } = payload;

        const approvalOverrideMap = new Map();
        const hasExplicitOverrides = Array.isArray(itemApprovals) && itemApprovals.length > 0;
        if (hasExplicitOverrides) {
            for (const row of itemApprovals) {
                const itemId = Number(row.stockRequestItemId || row.StockRequestItemID);
                const medId = Number(row.medicineId || row.MedicineID);
                const rawQty = row.approveQuantity ?? row.additionalQuantity ?? row.approvedQuantity ?? row.QuantityApproved;
                const qty = Number(rawQty);
                if (rawQty === undefined || rawQty === null || isNaN(qty)) continue;
                if (itemId) approvalOverrideMap.set(itemId, qty);
                else if (medId) approvalOverrideMap.set(`med:${medId}`, qty);
            }
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const lockReq = new sql.Request(transaction);
            lockReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const lockRes = await lockReq.query(`
                SELECT StockRequestID, RequestNumber, RequestingLocationID, Status
                FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            if (lockRes.recordset.length === 0) {
                throw this.httpError(`Stock request ${stockRequestId} not found.`, 404);
            }

            const sr = lockRes.recordset[0];
            if (!this.isApprovableStatus(sr.Status)) {
                throw this.httpError(
                    `Request ${sr.RequestNumber} cannot be approved because its current status is '${sr.Status}'.`
                );
            }

            const itemsReq = new sql.Request(transaction);
            itemsReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const itemsRes = await itemsReq.query(`
                SELECT sri.*, wm.ProductName
                FROM Warehouse_StockRequestItems sri WITH (UPDLOCK, HOLDLOCK)
                JOIN Warehouse_Medicines wm ON sri.MedicineID = wm.MedicineID
                WHERE sri.StockRequestID = @StockRequestID AND sri.IsDeleted = 0
                ORDER BY sri.StockRequestItemID ASC
            `);

            if (itemsRes.recordset.length === 0) {
                throw this.httpError('Cannot approve a stock request with zero line items.');
            }

            let totalApprovedDelta = 0;
            let totalCumulativeApproved = 0;
            let totalRequestedUnits = 0;
            let totalUnfulfilledAfter = 0;
            let totalLiveAvailableAcrossRemaining = 0;
            const itemSnapshots = [];
            const reservationRecords = [];

            for (const item of itemsRes.recordset) {
                const itemId = Number(item.StockRequestItemID);
                const reqQty = Number(item.QuantityRequested || 0);
                const prevApproved = Number(item.QuantityApproved || 0);
                const remainingToApprove = Math.max(0, reqQty - prevApproved);
                totalRequestedUnits += reqQty;

                if (remainingToApprove === 0) {
                    totalCumulativeApproved += prevApproved;
                    itemSnapshots.push({
                        stockRequestItemId: itemId,
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        quantityRequested: reqQty,
                        previousApproved: prevApproved,
                        deltaApproved: 0,
                        quantityApproved: prevApproved,
                        quantityUnfulfilled: 0,
                        warehouseAvailableAtApproval: 0,
                        shortageAtApproval: 0,
                    });
                    continue;
                }

                // Lock eligible non-expired unreserved batches for this medicine in strict FEFO order
                const batchReq = new sql.Request(transaction);
                batchReq.input('MedicineID', sql.Int, item.MedicineID);
                batchReq.input('LocationID', sql.Int, 1);
                const batchRes = await batchReq.query(`
                    SELECT InventoryID, BatchNumber, LotNumber, ExpiryDate, QuantityAvailable, ReservedQuantity, UnitCost
                    FROM Warehouse_Inventory WITH (UPDLOCK, HOLDLOCK)
                    WHERE MedicineID = @MedicineID
                      AND LocationID = @LocationID
                      AND QuantityAvailable > 0
                      AND Status = 'Active'
                      AND IsDeleted = 0
                      AND (ExpiryDate IS NULL OR ExpiryDate > CAST(GETUTCDATE() AS DATE))
                    ORDER BY
                      CASE WHEN ExpiryDate IS NULL THEN 1 ELSE 0 END,
                      ExpiryDate ASC,
                      CreatedDate ASC,
                      InventoryID ASC
                `);

                const liveAvailable = batchRes.recordset.reduce((sum, b) => sum + Number(b.QuantityAvailable || 0), 0);
                totalLiveAvailableAcrossRemaining += liveAvailable;

                let deltaApprove;
                if (approvalOverrideMap.has(itemId) || approvalOverrideMap.has(`med:${item.MedicineID}`)) {
                    deltaApprove = Number(
                        approvalOverrideMap.has(itemId)
                            ? approvalOverrideMap.get(itemId)
                            : approvalOverrideMap.get(`med:${item.MedicineID}`)
                    );
                } else if (hasExplicitOverrides) {
                    deltaApprove = 0;
                } else {
                    // Auto-allocate up to available stock when no explicit per-item map is supplied
                    deltaApprove = Math.min(remainingToApprove, liveAvailable);
                }

                if (!Number.isInteger(deltaApprove) || deltaApprove < 0) {
                    throw this.httpError(
                        `Invalid approval quantity (${deltaApprove}) for ${item.ProductName}. Must be a non-negative integer.`
                    );
                }
                if (deltaApprove > remainingToApprove) {
                    throw this.httpError(
                        `Cannot approve ${deltaApprove} unit(s) of ${item.ProductName}: only ${remainingToApprove} remaining requested unit(s) await approval.`
                    );
                }
                if (deltaApprove > liveAvailable) {
                    throw this.httpError(
                        `Insufficient eligible unreserved Warehouse stock for ${item.ProductName}. Requested approval: ${deltaApprove}, available unreserved stock: ${liveAvailable}.`
                    );
                }

                // Atomically reserve FEFO batches for deltaApprove
                let leftToReserve = deltaApprove;
                for (const batch of batchRes.recordset) {
                    if (leftToReserve <= 0) break;
                    const take = Math.min(leftToReserve, Number(batch.QuantityAvailable || 0));
                    if (take <= 0) continue;

                    const updBatchReq = new sql.Request(transaction);
                    updBatchReq.input('InventoryID', sql.BigInt, batch.InventoryID);
                    updBatchReq.input('Qty', sql.Int, take);
                    updBatchReq.input('ModifiedBy', sql.Int, actor.userId);
                    const updBatchRes = await updBatchReq.query(`
                        UPDATE Warehouse_Inventory
                        SET QuantityAvailable = QuantityAvailable - @Qty,
                            ReservedQuantity = ISNULL(ReservedQuantity, 0) + @Qty,
                            ModifiedBy = @ModifiedBy,
                            ModifiedDate = SYSUTCDATETIME()
                        WHERE InventoryID = @InventoryID
                          AND QuantityAvailable >= @Qty
                          AND Status = 'Active'
                          AND IsDeleted = 0
                    `);

                    if (updBatchRes.rowsAffected[0] === 0) {
                        throw this.httpError(
                            `Concurrent inventory modification on batch ${batch.LotNumber || batch.BatchNumber}. Please refresh and retry.`
                        );
                    }

                    const insResvReq = new sql.Request(transaction);
                    insResvReq.input('StockRequestID', sql.BigInt, stockRequestId);
                    insResvReq.input('StockRequestItemID', sql.BigInt, itemId);
                    insResvReq.input('MedicineID', sql.Int, item.MedicineID);
                    insResvReq.input('InventoryID', sql.BigInt, batch.InventoryID);
                    insResvReq.input('ReservedQuantity', sql.Int, take);
                    insResvReq.input('ReservedByUserID', sql.Int, actor.userId);
                    insResvReq.input('Remarks', sql.NVarChar(255), `Reserved upon approval for ${sr.RequestNumber}`);
                    insResvReq.input('CreatedBy', sql.Int, actor.userId);

                    const resvInsertRes = await insResvReq.query(`
                        INSERT INTO Warehouse_StockReservations (
                            StockRequestID, StockRequestItemID, MedicineID, InventoryID,
                            ReservedQuantity, Status, ReservedByUserID, ReservedDate,
                            Remarks, CreatedBy, CreatedDate, IsDeleted
                        )
                        OUTPUT INSERTED.ReservationID
                        VALUES (
                            @StockRequestID, @StockRequestItemID, @MedicineID, @InventoryID,
                            @ReservedQuantity, 'Active', @ReservedByUserID, SYSUTCDATETIME(),
                            @Remarks, @CreatedBy, SYSUTCDATETIME(), 0
                        )
                    `);

                    reservationRecords.push({
                        reservationId: Number(resvInsertRes.recordset[0].ReservationID),
                        stockRequestItemId: itemId,
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        inventoryId: Number(batch.InventoryID),
                        lotNumber: batch.LotNumber,
                        batchNumber: batch.BatchNumber,
                        expiryDate: batch.ExpiryDate ? new Date(batch.ExpiryDate).toISOString().slice(0, 10) : null,
                        reservedQuantity: take,
                    });

                    leftToReserve -= take;
                }

                const newApprovedQty = prevApproved + deltaApprove;
                const newUnfulfilledQty = Math.max(0, reqQty - newApprovedQty);

                const updItemReq = new sql.Request(transaction);
                updItemReq.input('StockRequestItemID', sql.BigInt, itemId);
                updItemReq.input('QuantityApproved', sql.Int, newApprovedQty);
                updItemReq.input('QuantityUnfulfilled', sql.Int, newUnfulfilledQty);
                updItemReq.input('ModifiedBy', sql.Int, actor.userId);

                await updItemReq.query(`
                    UPDATE Warehouse_StockRequestItems
                    SET QuantityApproved = @QuantityApproved,
                        QuantityUnfulfilled = @QuantityUnfulfilled,
                        ModifiedBy = @ModifiedBy,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE StockRequestItemID = @StockRequestItemID
                `);

                totalApprovedDelta += deltaApprove;
                totalCumulativeApproved += newApprovedQty;
                totalUnfulfilledAfter += newUnfulfilledQty;

                itemSnapshots.push({
                    stockRequestItemId: itemId,
                    medicineId: Number(item.MedicineID),
                    productName: item.ProductName,
                    quantityRequested: reqQty,
                    previousApproved: prevApproved,
                    deltaApproved: deltaApprove,
                    quantityApproved: newApprovedQty,
                    quantityUnfulfilled: newUnfulfilledQty,
                    warehouseAvailableAtApproval: liveAvailable,
                    shortageAtApproval: Math.max(0, reqQty - (prevApproved + liveAvailable)),
                });
            }

            if (totalLiveAvailableAcrossRemaining === 0 && totalApprovedDelta === 0) {
                throw this.httpError(
                    `Cannot approve ${sr.RequestNumber}: Warehouse currently has 0 eligible unreserved stock across all unapproved items. Move this request to Awaiting Replenishment instead.`
                );
            }

            if (totalApprovedDelta <= 0) {
                throw this.httpError(
                    'At least one item must have an approved quantity greater than 0 backed by live Warehouse stock.'
                );
            }

            const nextStatus = totalUnfulfilledAfter === 0 ? this.STATUS.APPROVED : this.STATUS.PARTIALLY_APPROVED;

            const updSrReq = new sql.Request(transaction);
            updSrReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updSrReq.input('Status', sql.NVarChar(50), nextStatus);
            updSrReq.input('ApprovedByUserID', sql.Int, actor.userId);
            updSrReq.input('AdminRemarks', sql.NVarChar(sql.MAX), adminRemarks ? String(adminRemarks).trim() : null);
            updSrReq.input('ModifiedBy', sql.Int, actor.userId);

            await updSrReq.query(`
                UPDATE Warehouse_StockRequests
                SET Status = @Status,
                    ApprovedByUserID = COALESCE(ApprovedByUserID, @ApprovedByUserID),
                    ApprovedDate = COALESCE(ApprovedDate, SYSUTCDATETIME()),
                    AdminRemarks = COALESCE(@AdminRemarks, AdminRemarks),
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID
            `);

            await this.logAudit(transaction, {
                stockRequestId,
                action: nextStatus === this.STATUS.PARTIALLY_APPROVED ? 'PARTIALLY_APPROVED' : 'APPROVED',
                previousStatus: sr.Status,
                newStatus: nextStatus,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: adminRemarks
                    ? `${nextStatus === this.STATUS.PARTIALLY_APPROVED ? 'Partially approved' : 'Approved'} (+${totalApprovedDelta} units reserved, total approved ${totalCumulativeApproved}/${totalRequestedUnits}): ${String(adminRemarks).trim()}`
                    : `${nextStatus === this.STATUS.PARTIALLY_APPROVED ? 'Partially approved' : 'Approved'} (+${totalApprovedDelta} units reserved via FEFO; total approved ${totalCumulativeApproved}/${totalRequestedUnits}, unfulfilled: ${totalUnfulfilledAfter}).`,
                metadata: {
                    totalApprovedDelta,
                    totalCumulativeApproved,
                    totalRequestedUnits,
                    totalUnfulfilledAfter,
                    items: itemSnapshots,
                    reservations: reservationRecords,
                },
            });

            await transaction.commit();
            return {
                success: true,
                stockRequestId: Number(stockRequestId),
                requestNumber: sr.RequestNumber,
                status: nextStatus,
                totalApprovedDelta,
                totalApprovedUnits: totalCumulativeApproved,
                totalUnfulfilledUnits: totalUnfulfilledAfter,
                reservations: reservationRecords,
                itemsSnapshot: itemSnapshots,
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Warehouse Admin Decision: REJECTION WITH MANDATORY REASON.
     */
    static async rejectStockRequest(pool, stockRequestId, adminUserId, rejectionReason) {
        const actor = await this.resolveActor(pool, adminUserId, { requireWarehouseAdmin: true });
        if (!rejectionReason || !String(rejectionReason).trim()) {
            throw this.httpError('A mandatory rejection reason must be provided.');
        }

        const reason = String(rejectionReason).trim();
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const lockReq = new sql.Request(transaction);
            lockReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const lockRes = await lockReq.query(`
                SELECT StockRequestID, RequestNumber, Status
                FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            if (lockRes.recordset.length === 0) {
                throw this.httpError(`Stock request ${stockRequestId} not found.`, 404);
            }

            const sr = lockRes.recordset[0];
            if (!this.isPendingReviewStatus(sr.Status)) {
                throw this.httpError(`Cannot reject request ${sr.RequestNumber} in status '${sr.Status}'.`);
            }

            const updateItemsReq = new sql.Request(transaction);
            updateItemsReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updateItemsReq.input('ModifiedBy', sql.Int, actor.userId);
            await updateItemsReq.query(`
                UPDATE Warehouse_StockRequestItems
                SET QuantityApproved = 0,
                    QuantityUnfulfilled = QuantityRequested,
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            const updateSrReq = new sql.Request(transaction);
            updateSrReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updateSrReq.input('Status', sql.NVarChar(50), this.STATUS.REJECTED);
            updateSrReq.input('RejectionReason', sql.NVarChar(sql.MAX), reason);
            updateSrReq.input('RejectedByUserID', sql.Int, actor.userId);
            updateSrReq.input('ModifiedBy', sql.Int, actor.userId);

            await updateSrReq.query(`
                UPDATE Warehouse_StockRequests
                SET Status = @Status,
                    RejectionReason = @RejectionReason,
                    RejectedByUserID = @RejectedByUserID,
                    RejectedDate = SYSUTCDATETIME(),
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID
            `);

            await this.logAudit(transaction, {
                stockRequestId,
                action: 'REJECTED',
                previousStatus: sr.Status,
                newStatus: this.STATUS.REJECTED,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: reason,
            });

            await transaction.commit();
            return {
                success: true,
                stockRequestId: Number(stockRequestId),
                requestNumber: sr.RequestNumber,
                status: this.STATUS.REJECTED,
                rejectionReason: reason,
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Record or update a stock shortage note and optionally transition status to STOCK_UNAVAILABLE
     * for an approved request awaiting Warehouse replenishment.
     */
    /**
     * Place an unfulfillable / out-of-stock request into the AWAITING_REPLENISHMENT queue
     * without deducting inventory or creating reservations.
     */
    static async markAwaitingReplenishment(pool, stockRequestId, adminUserId, payload = {}) {
        const actor = await this.resolveActor(pool, adminUserId, { requireWarehouseAdmin: true });
        const rawNotes = payload.shortageNotes ?? payload.notes ?? payload.reason ?? '';
        const notesText = String(rawNotes || '').trim() || 'Warehouse currently has 0 usable stock; queued for replenishment.';

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const lockReq = new sql.Request(transaction);
            lockReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const lockRes = await lockReq.query(`
                SELECT StockRequestID, RequestNumber, Status
                FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            if (lockRes.recordset.length === 0) {
                throw this.httpError(`Stock request ${stockRequestId} not found.`, 404);
            }

            const sr = lockRes.recordset[0];
            if (this.isTerminalStatus(sr.Status)) {
                throw this.httpError(`Cannot place request ${sr.RequestNumber} in Awaiting Replenishment from terminal status '${sr.Status}'.`);
            }

            const itemsReq = new sql.Request(transaction);
            itemsReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const itemsRes = await itemsReq.query(`
                SELECT StockRequestItemID, MedicineID, QuantityRequested, QuantityApproved, QuantityReleased
                FROM Warehouse_StockRequestItems WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            let totalRemainingUnapproved = 0;
            let totalApprovable = 0;
            let totalShortage = 0;

            for (const item of itemsRes.recordset) {
                const reqQty = Number(item.QuantityRequested || 0);
                const appQty = Number(item.QuantityApproved || 0);
                const remUnapproved = Math.max(0, reqQty - appQty);
                if (remUnapproved <= 0) continue;

                const stock = await this.calculateAvailableStock(transaction, item.MedicineID, 1);
                totalRemainingUnapproved += remUnapproved;
                totalApprovable += Math.min(remUnapproved, stock.availableUnreservedQuantity);
                totalShortage += Math.max(0, remUnapproved - stock.availableUnreservedQuantity);

                await new sql.Request(transaction)
                    .input('ItemID', sql.BigInt, item.StockRequestItemID)
                    .input('Unfulfilled', sql.Int, remUnapproved)
                    .input('ModifiedBy', sql.Int, actor.userId)
                    .query(`
                        UPDATE Warehouse_StockRequestItems
                        SET QuantityUnfulfilled = @Unfulfilled,
                            ModifiedBy = @ModifiedBy,
                            ModifiedDate = SYSUTCDATETIME()
                        WHERE StockRequestItemID = @ItemID
                    `);
            }

            if (totalRemainingUnapproved === 0) {
                throw this.httpError('Request has no remaining unapproved or unfulfilled quantities.');
            }
            if (totalShortage === 0 && totalApprovable >= totalRemainingUnapproved) {
                throw this.httpError(`Request ${sr.RequestNumber} has full eligible stock available (${totalApprovable} units). Approve it instead of marking Awaiting Replenishment.`);
            }

            const nextStatus = this.STATUS.AWAITING_REPLENISHMENT;

            const updReq = new sql.Request(transaction);
            updReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updReq.input('Status', sql.NVarChar(50), nextStatus);
            updReq.input('ShortageNotes', sql.NVarChar(sql.MAX), notesText);
            updReq.input('UserID', sql.Int, actor.userId);

            await updReq.query(`
                UPDATE Warehouse_StockRequests
                SET Status = @Status,
                    ShortageNotes = @ShortageNotes,
                    ShortageUpdatedByUserID = @UserID,
                    ShortageUpdatedDate = SYSUTCDATETIME(),
                    ModifiedBy = @UserID,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID
            `);

            await this.logAudit(transaction, {
                stockRequestId,
                action: 'AWAITING_REPLENISHMENT',
                previousStatus: sr.Status,
                newStatus: nextStatus,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: notesText,
                metadata: { totalRemainingUnapproved, totalApprovable, totalShortage },
            });

            await transaction.commit();
            return {
                success: true,
                stockRequestId: Number(stockRequestId),
                requestNumber: sr.RequestNumber,
                status: nextStatus,
                shortageNotes: notesText,
                totalShortage,
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Legacy / Shortage alias delegating to Awaiting Replenishment or logging shortage on partially fulfilled requests.
     */
    static async recordShortage(pool, stockRequestId, adminUserId, payload = {}) {
        return this.markAwaitingReplenishment(pool, stockRequestId, adminUserId, payload);
    }

    /**
     * Re-evaluates outstanding AWAITING_REPLENISHMENT / PARTIALLY_APPROVED requests
     * when a Delivery Receipt adds new usable inventory to the Central Warehouse.
     * Logs a REPLENISHMENT_DETECTED audit event without auto-approving.
     */
    static async recheckReplenishmentForMedicines(poolOrTx, medicineIds = [], actorUserId = 1, sourceReference = null) {
        const cleanMedIds = Array.from(new Set((medicineIds || []).map(Number).filter(id => id > 0)));
        if (cleanMedIds.length === 0) return [];

        const medList = cleanMedIds.join(',');
        const findReq = new sql.Request(poolOrTx);
        const candidates = await findReq.query(`
            SELECT DISTINCT sr.StockRequestID, sr.RequestNumber, sr.Status
            FROM Warehouse_StockRequests sr
            INNER JOIN Warehouse_StockRequestItems sri
                ON sr.StockRequestID = sri.StockRequestID
                AND sri.IsDeleted = 0
            WHERE sr.IsDeleted = 0
              AND UPPER(REPLACE(LTRIM(RTRIM(sr.Status)), ' ', '_')) IN (
                  'AWAITING_REPLENISHMENT', 'STOCK_UNAVAILABLE', 'PARTIALLY_APPROVED', 'PARTIALLY_FULFILLED'
              )
              AND sri.MedicineID IN (${medList})
              AND sri.QuantityRequested > ISNULL(sri.QuantityApproved, 0)
        `);

        const notified = [];
        for (const sr of candidates.recordset) {
            const itemsRes = await new sql.Request(poolOrTx)
                .input('StockRequestID', sql.BigInt, sr.StockRequestID)
                .query(`
                    SELECT sri.MedicineID, wm.ProductName, sri.QuantityRequested, ISNULL(sri.QuantityApproved, 0) AS QuantityApproved
                    FROM Warehouse_StockRequestItems sri
                    JOIN Warehouse_Medicines wm ON sri.MedicineID = wm.MedicineID
                    WHERE sri.StockRequestID = @StockRequestID AND sri.IsDeleted = 0
                `);

            let totalApprovableNow = 0;
            const replenishedItems = [];
            for (const item of itemsRes.recordset) {
                const rem = Math.max(0, Number(item.QuantityRequested) - Number(item.QuantityApproved));
                if (rem <= 0) continue;
                const stock = await this.calculateAvailableStock(poolOrTx, item.MedicineID, 1);
                const canApprove = Math.min(rem, stock.availableUnreservedQuantity);
                if (canApprove > 0) {
                    totalApprovableNow += canApprove;
                    replenishedItems.push({
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        remainingNeeded: rem,
                        nowAvailable: stock.availableUnreservedQuantity,
                        approvableNow: canApprove,
                    });
                }
            }

            if (totalApprovableNow > 0) {
                await this.logAudit(poolOrTx, {
                    stockRequestId: sr.StockRequestID,
                    action: 'REPLENISHMENT_DETECTED',
                    previousStatus: sr.Status,
                    newStatus: sr.Status,
                    actorUserId: actorUserId || 1,
                    actorRole: 'System Replenishment Monitor',
                    notes: sourceReference
                        ? `Replenishment arrived via ${sourceReference}: ${totalApprovableNow} requested unit(s) now available for Warehouse review.`
                        : `Replenishment arrived: ${totalApprovableNow} requested unit(s) now available for Warehouse review.`,
                    metadata: { sourceReference, totalApprovableNow, replenishedItems },
                });
                notified.push({
                    stockRequestId: Number(sr.StockRequestID),
                    requestNumber: sr.RequestNumber,
                    status: sr.Status,
                    totalApprovableNow,
                    replenishedItems,
                });
            }
        }
        return notified;
    }

    /**
     * CONTROLLED STOCK RELEASE OPERATION (Strictly separated from Request Approval).
     *
     * Rules:
     *  - Available ONLY for approved requests (APPROVED, STOCK_UNAVAILABLE, READY_FOR_FULFILLMENT, PARTIALLY_FULFILLED).
     *  - Re-validates eligible unreserved non-expired Warehouse stock inside SQL transaction immediately before commit.
     *  - Scenario A (0 available): Fails cleanly; never creates 0/negative release transactions.
     *  - Scenario B (partial): Releases up to live available balance, sets PARTIALLY_FULFILLED.
     *  - Scenario C (sufficient): Releases requested/remaining balance, sets FULFILLED.
     *  - Deducts Warehouse inventory & writes signed negative Warehouse_InventoryTransactions.
     *  - Creates & issues Warehouse_Distributions record ('Issued') for Pharmacy confirmation.
     *  - Does NOT credit Pharmacy_Stocks (Pharmacy confirms receipt via receiveWarehouseDistribution).
     */
    static async releaseApprovedStock(pool, stockRequestId, adminUserId, payload = {}) {
        const actor = await this.resolveActor(pool, adminUserId, { requireWarehouseAdmin: true });
        const { remarks = '', items: requestedReleases = null } = payload;

        const releaseOverrideMap = new Map();
        if (Array.isArray(requestedReleases)) {
            for (const row of requestedReleases) {
                const qty = Number(row.releaseQuantity ?? row.quantity ?? 0);
                if (!Number.isInteger(qty) || qty < 0) {
                    throw this.httpError('Release quantity must be a non-negative whole number.');
                }
                if (row.stockRequestItemId || row.StockRequestItemID) {
                    releaseOverrideMap.set(Number(row.stockRequestItemId || row.StockRequestItemID), qty);
                } else if (row.medicineId || row.MedicineID) {
                    releaseOverrideMap.set(`med:${Number(row.medicineId || row.MedicineID)}`, qty);
                }
            }
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const lockReq = new sql.Request(transaction);
            lockReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const lockRes = await lockReq.query(`
                SELECT StockRequestID, RequestNumber, RequestingLocationID, RequestedByUserID, ApprovedByUserID, Status
                FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            if (lockRes.recordset.length === 0) {
                throw this.httpError(`Stock request ${stockRequestId} not found.`, 404);
            }

            const sr = lockRes.recordset[0];
            if (!this.isApprovedReleasableStatus(sr.Status)) {
                throw this.httpError(
                    `Stock release is blocked: Request ${sr.RequestNumber} has status '${sr.Status}' and must be Approved before stock can be released.`
                );
            }

            const itemsReq = new sql.Request(transaction);
            itemsReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const itemsRes = await itemsReq.query(`
                SELECT sri.*, wm.ProductName
                FROM Warehouse_StockRequestItems sri
                JOIN Warehouse_Medicines wm ON sri.MedicineID = wm.MedicineID
                WHERE sri.StockRequestID = @StockRequestID AND sri.IsDeleted = 0
                ORDER BY sri.StockRequestItemID ASC
            `);

            if (itemsRes.recordset.length === 0) {
                throw this.httpError('Cannot release stock for a request with no active line items.');
            }

            const releasePlan = [];
            let liveTotalEligibleAcrossRemaining = 0;

            for (const item of itemsRes.recordset) {
                const itemId = Number(item.StockRequestItemID);
                const approvedQty = Number(item.QuantityApproved || 0);
                const releasedSoFar = Number(item.QuantityReleased || 0);
                const remaining = Math.max(0, approvedQty - releasedSoFar);
                if (remaining === 0) continue;

                // 1. Check active reservations locked specifically for this stock request item
                const resvReq = new sql.Request(transaction);
                resvReq.input('StockRequestItemID', sql.BigInt, itemId);
                const resvRes = await resvReq.query(`
                    SELECT
                        r.ReservationID, r.InventoryID, r.ReservedQuantity,
                        wi.BatchNumber, wi.LotNumber, wi.ExpiryDate, wi.UnitCost, wi.ReservedQuantity AS BatchReservedTotal
                    FROM Warehouse_StockReservations r WITH (UPDLOCK, HOLDLOCK)
                    JOIN Warehouse_Inventory wi WITH (UPDLOCK, HOLDLOCK) ON r.InventoryID = wi.InventoryID
                    WHERE r.StockRequestItemID = @StockRequestItemID
                      AND r.Status IN ('Active', 'Partially Consumed')
                      AND r.IsDeleted = 0
                      AND wi.IsDeleted = 0
                      AND wi.Status = 'Active'
                      AND (wi.ExpiryDate IS NULL OR wi.ExpiryDate > CAST(GETUTCDATE() AS DATE))
                    ORDER BY
                      CASE WHEN wi.ExpiryDate IS NULL THEN 1 ELSE 0 END,
                      wi.ExpiryDate ASC,
                      wi.CreatedDate ASC,
                      wi.InventoryID ASC
                `);

                // 2. Also fetch unreserved batches in case this is a legacy unreserved approved item
                const batchReq = new sql.Request(transaction);
                batchReq.input('MedicineID', sql.Int, item.MedicineID);
                batchReq.input('LocationID', sql.Int, 1);
                const batchRes = await batchReq.query(`
                    SELECT InventoryID, BatchNumber, LotNumber, ExpiryDate, QuantityAvailable, UnitCost
                    FROM Warehouse_Inventory WITH (UPDLOCK, HOLDLOCK)
                    WHERE MedicineID = @MedicineID
                      AND LocationID = @LocationID
                      AND QuantityAvailable > 0
                      AND Status = 'Active'
                      AND IsDeleted = 0
                      AND (ExpiryDate IS NULL OR ExpiryDate > CAST(GETUTCDATE() AS DATE))
                    ORDER BY
                      CASE WHEN ExpiryDate IS NULL THEN 1 ELSE 0 END,
                      ExpiryDate ASC,
                      CreatedDate ASC,
                      InventoryID ASC
                `);

                const reservedAvail = resvRes.recordset.reduce((sum, r) => sum + Number(r.ReservedQuantity || 0), 0);
                const unreservedAvail = batchRes.recordset.reduce((sum, b) => sum + Number(b.QuantityAvailable || 0), 0);
                const liveAvail = reservedAvail + unreservedAvail;
                liveTotalEligibleAcrossRemaining += liveAvail;

                let desiredRelease;
                if (releaseOverrideMap.has(itemId)) {
                    desiredRelease = releaseOverrideMap.get(itemId);
                } else if (releaseOverrideMap.has(`med:${item.MedicineID}`)) {
                    desiredRelease = releaseOverrideMap.get(`med:${item.MedicineID}`);
                } else if (Array.isArray(requestedReleases)) {
                    desiredRelease = 0;
                } else {
                    desiredRelease = Math.min(remaining, liveAvail);
                }

                if (desiredRelease > remaining) {
                    throw this.httpError(
                        `Cannot release ${desiredRelease} units of ${item.ProductName}: only ${remaining} approved unit(s) remain pending release.`
                    );
                }
                if (desiredRelease > liveAvail) {
                    throw this.httpError(
                        `Insufficient eligible Warehouse stock for ${item.ProductName}. Requested release: ${desiredRelease}, live eligible available (reserved + unreserved): ${liveAvail}.`
                    );
                }

                if (desiredRelease > 0) {
                    releasePlan.push({
                        item,
                        desiredRelease,
                        remaining,
                        reservations: resvRes.recordset,
                        batches: batchRes.recordset,
                    });
                }
            }

            const totalReleasedNow = releasePlan.reduce((sum, p) => sum + p.desiredRelease, 0);
            if (liveTotalEligibleAcrossRemaining === 0) {
                throw this.httpError('Stock release is unavailable because there is no eligible Warehouse inventory.');
            }
            if (totalReleasedNow <= 0) {
                throw this.httpError('Select at least one positive release quantity (> 0) to issue stock.');
            }

            const datePrefix = new Date().toISOString().slice(0, 7).replace('-', '');
            const distCountReq = new sql.Request(transaction);
            const distCountRes = await distCountReq.query(
                `SELECT COUNT(*) AS count FROM Warehouse_Distributions WHERE DistributionNumber LIKE 'DST-${datePrefix}%'`
            );
            const seq = (distCountRes.recordset[0]?.count || 0) + 1;
            const distNumber = `DST-${datePrefix}${String(seq).padStart(4, '0')}`;

            const distReq = new sql.Request(transaction);
            distReq.input('DistributionNumber', sql.NVarChar, distNumber);
            distReq.input('ReferenceStockRequestID', sql.BigInt, stockRequestId);
            distReq.input('SourceLocationID', sql.Int, 1);
            distReq.input('DestinationLocationID', sql.Int, sr.RequestingLocationID || 2);
            distReq.input('RequestedByUserID', sql.Int, sr.RequestedByUserID);
            distReq.input('ApprovedByUserID', sql.Int, sr.ApprovedByUserID || actor.userId);
            distReq.input('ReleasedByUserID', sql.Int, actor.userId);
            distReq.input('Remarks', sql.NVarChar, remarks ? String(remarks).trim() : `Controlled release for ${sr.RequestNumber}`);
            distReq.input('CreatedBy', sql.Int, actor.userId);

            const distRes = await distReq.query(`
                INSERT INTO Warehouse_Distributions (
                    DistributionNumber, ReferenceStockRequestID, SourceLocationID, DestinationLocationID,
                    RequestedByUserID, ApprovedByUserID, ReleasedByUserID, ReleasedDate,
                    Status, Remarks, CreatedBy, CreatedDate, IsDeleted
                )
                OUTPUT INSERTED.DistributionID
                VALUES (
                    @DistributionNumber, @ReferenceStockRequestID, @SourceLocationID, @DestinationLocationID,
                    @RequestedByUserID, @ApprovedByUserID, @ReleasedByUserID, SYSUTCDATETIME(),
                    'Issued', @Remarks, @CreatedBy, SYSUTCDATETIME(), 0
                )
            `);
            const distributionId = Number(distRes.recordset[0].DistributionID);

            const batchDeductions = [];
            for (const plan of releasePlan) {
                const { item, desiredRelease, reservations, batches } = plan;
                let leftToDeduct = desiredRelease;

                // Consume THIS request's reserved batches first (deduct ReservedQuantity, NEVER double-deduct QuantityAvailable)
                for (const resv of reservations) {
                    if (leftToDeduct <= 0) break;
                    const take = Math.min(leftToDeduct, Number(resv.ReservedQuantity || 0));
                    if (take <= 0) continue;

                    const unitCost = Number(resv.UnitCost || 0);
                    const totalCost = unitCost * take;

                    const dedResvInvReq = new sql.Request(transaction);
                    dedResvInvReq.input('InventoryID', sql.BigInt, resv.InventoryID);
                    dedResvInvReq.input('Qty', sql.Int, take);
                    dedResvInvReq.input('ModifiedBy', sql.Int, actor.userId);
                    const dedResvInvRes = await dedResvInvReq.query(`
                        UPDATE Warehouse_Inventory
                        SET ReservedQuantity = ReservedQuantity - @Qty,
                            ModifiedBy = @ModifiedBy,
                            ModifiedDate = SYSUTCDATETIME()
                        WHERE InventoryID = @InventoryID
                          AND ReservedQuantity >= @Qty
                          AND Status = 'Active'
                          AND IsDeleted = 0
                    `);
                    if (dedResvInvRes.rowsAffected[0] === 0) {
                        throw this.httpError(`Concurrent reservation mismatch on batch ${resv.LotNumber || resv.BatchNumber}. Please retry.`);
                    }

                    const remainingResv = Number(resv.ReservedQuantity) - take;
                    const updResvReq = new sql.Request(transaction);
                    updResvReq.input('ReservationID', sql.BigInt, resv.ReservationID);
                    updResvReq.input('RemainingQty', sql.Int, remainingResv > 0 ? remainingResv : Number(resv.ReservedQuantity));
                    updResvReq.input('NextResvStatus', sql.NVarChar(50), remainingResv > 0 ? 'Partially Consumed' : 'Consumed');
                    updResvReq.input('ModifiedBy', sql.Int, actor.userId);
                    await updResvReq.query(`
                        UPDATE Warehouse_StockReservations
                        SET ReservedQuantity = @RemainingQty,
                            Status = @NextResvStatus,
                            ConsumedDate = CASE WHEN @NextResvStatus = 'Consumed' THEN SYSUTCDATETIME() ELSE ConsumedDate END,
                            ModifiedBy = @ModifiedBy,
                            ModifiedDate = SYSUTCDATETIME()
                        WHERE ReservationID = @ReservationID
                    `);

                    const diReq = new sql.Request(transaction);
                    diReq.input('DistributionID', sql.BigInt, distributionId);
                    diReq.input('InventoryID', sql.BigInt, resv.InventoryID);
                    diReq.input('StockRequestItemID', sql.BigInt, item.StockRequestItemID);
                    diReq.input('Quantity', sql.Int, take);
                    diReq.input('UnitCost', sql.Decimal(18, 4), unitCost);
                    diReq.input('CreatedBy', sql.Int, actor.userId);
                    await diReq.query(`
                        INSERT INTO Warehouse_DistributionItems (
                            DistributionID, InventoryID, StockRequestItemID, Quantity,
                            UnitCostAtTimeOfRelease, CreatedBy, CreatedDate, IsDeleted
                        ) VALUES (
                            @DistributionID, @InventoryID, @StockRequestItemID, @Quantity,
                            @UnitCost, @CreatedBy, SYSUTCDATETIME(), 0
                        )
                    `);

                    const txReq = new sql.Request(transaction);
                    txReq.input('InventoryID', sql.BigInt, resv.InventoryID);
                    txReq.input('LocationID', sql.Int, 1);
                    txReq.input('MedicineID', sql.Int, item.MedicineID);
                    txReq.input('TransactionType', sql.NVarChar(50), 'DISTRIBUTION');
                    txReq.input('ReferenceDocument', sql.NVarChar, 'DISTRIBUTION');
                    txReq.input('ReferenceID', sql.BigInt, distributionId);
                    txReq.input('Quantity', sql.Int, -Math.abs(take));
                    txReq.input('UnitCost', sql.Decimal(18, 4), unitCost);
                    txReq.input('TotalCost', sql.Decimal(18, 4), totalCost);
                    txReq.input('Remarks', sql.NVarChar, `Controlled release (reserved FEFO) for ${sr.RequestNumber} via ${distNumber}`);
                    txReq.input('CreatedBy', sql.Int, actor.userId);
                    await txReq.query(`
                        INSERT INTO Warehouse_InventoryTransactions (
                            InventoryID, LocationID, MedicineID, TransactionType, ReferenceDocument, ReferenceID,
                            Quantity, UnitCost, TotalCost, Remarks, CreatedBy, CreatedDate
                        ) VALUES (
                            @InventoryID, @LocationID, @MedicineID, @TransactionType, @ReferenceDocument, @ReferenceID,
                            @Quantity, @UnitCost, @TotalCost, @Remarks, @CreatedBy, SYSUTCDATETIME()
                        )
                    `);

                    batchDeductions.push({
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        inventoryId: Number(resv.InventoryID),
                        lotNumber: resv.LotNumber,
                        batchNumber: resv.BatchNumber,
                        expiryDate: resv.ExpiryDate ? new Date(resv.ExpiryDate).toISOString().slice(0, 10) : null,
                        releasedQuantity: take,
                        fromReservation: true,
                    });

                    leftToDeduct -= take;
                }

                // Fallback ONLY for legacy unreserved approved items
                for (const batch of batches) {
                    if (leftToDeduct <= 0) break;
                    const take = Math.min(leftToDeduct, Number(batch.QuantityAvailable));
                    if (take <= 0) continue;

                    const unitCost = Number(batch.UnitCost || 0);
                    const totalCost = unitCost * take;

                    const dedReq = new sql.Request(transaction);
                    dedReq.input('InventoryID', sql.BigInt, batch.InventoryID);
                    dedReq.input('Qty', sql.Int, take);
                    dedReq.input('ModifiedBy', sql.Int, actor.userId);
                    const dedRes = await dedReq.query(`
                        UPDATE Warehouse_Inventory
                        SET QuantityAvailable = QuantityAvailable - @Qty,
                            ModifiedBy = @ModifiedBy,
                            ModifiedDate = SYSUTCDATETIME()
                        WHERE InventoryID = @InventoryID
                          AND QuantityAvailable >= @Qty
                          AND Status = 'Active'
                          AND IsDeleted = 0
                    `);
                    if (dedRes.rowsAffected[0] === 0) {
                        throw this.httpError(`Concurrent modification detected on batch ${batch.LotNumber || batch.BatchNumber}. Please retry.`);
                    }

                    const diReq = new sql.Request(transaction);
                    diReq.input('DistributionID', sql.BigInt, distributionId);
                    diReq.input('InventoryID', sql.BigInt, batch.InventoryID);
                    diReq.input('StockRequestItemID', sql.BigInt, item.StockRequestItemID);
                    diReq.input('Quantity', sql.Int, take);
                    diReq.input('UnitCost', sql.Decimal(18, 4), unitCost);
                    diReq.input('CreatedBy', sql.Int, actor.userId);
                    await diReq.query(`
                        INSERT INTO Warehouse_DistributionItems (
                            DistributionID, InventoryID, StockRequestItemID, Quantity,
                            UnitCostAtTimeOfRelease, CreatedBy, CreatedDate, IsDeleted
                        ) VALUES (
                            @DistributionID, @InventoryID, @StockRequestItemID, @Quantity,
                            @UnitCost, @CreatedBy, SYSUTCDATETIME(), 0
                        )
                    `);

                    const txReq = new sql.Request(transaction);
                    txReq.input('InventoryID', sql.BigInt, batch.InventoryID);
                    txReq.input('LocationID', sql.Int, 1);
                    txReq.input('MedicineID', sql.Int, item.MedicineID);
                    txReq.input('TransactionType', sql.NVarChar(50), 'DISTRIBUTION');
                    txReq.input('ReferenceDocument', sql.NVarChar, 'DISTRIBUTION');
                    txReq.input('ReferenceID', sql.BigInt, distributionId);
                    txReq.input('Quantity', sql.Int, -Math.abs(take));
                    txReq.input('UnitCost', sql.Decimal(18, 4), unitCost);
                    txReq.input('TotalCost', sql.Decimal(18, 4), totalCost);
                    txReq.input('Remarks', sql.NVarChar, `Controlled release for ${sr.RequestNumber} via ${distNumber}`);
                    txReq.input('CreatedBy', sql.Int, actor.userId);
                    await txReq.query(`
                        INSERT INTO Warehouse_InventoryTransactions (
                            InventoryID, LocationID, MedicineID, TransactionType, ReferenceDocument, ReferenceID,
                            Quantity, UnitCost, TotalCost, Remarks, CreatedBy, CreatedDate
                        ) VALUES (
                            @InventoryID, @LocationID, @MedicineID, @TransactionType, @ReferenceDocument, @ReferenceID,
                            @Quantity, @UnitCost, @TotalCost, @Remarks, @CreatedBy, SYSUTCDATETIME()
                        )
                    `);

                    batchDeductions.push({
                        medicineId: Number(item.MedicineID),
                        productName: item.ProductName,
                        inventoryId: Number(batch.InventoryID),
                        lotNumber: batch.LotNumber,
                        batchNumber: batch.BatchNumber,
                        expiryDate: batch.ExpiryDate ? new Date(batch.ExpiryDate).toISOString().slice(0, 10) : null,
                        releasedQuantity: take,
                        fromReservation: false,
                    });

                    leftToDeduct -= take;
                }

                const newReleased = Number(item.QuantityReleased || 0) + desiredRelease;
                const newUnfulfilled = Math.max(0, Number(item.QuantityRequested || 0) - newReleased);
                const updItemReq = new sql.Request(transaction);
                updItemReq.input('StockRequestItemID', sql.BigInt, item.StockRequestItemID);
                updItemReq.input('QuantityReleased', sql.Int, newReleased);
                updItemReq.input('QuantityUnfulfilled', sql.Int, newUnfulfilled);
                updItemReq.input('ModifiedBy', sql.Int, actor.userId);
                await updItemReq.query(`
                    UPDATE Warehouse_StockRequestItems
                    SET QuantityReleased = @QuantityReleased,
                        QuantityUnfulfilled = @QuantityUnfulfilled,
                        ModifiedBy = @ModifiedBy,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE StockRequestItemID = @StockRequestItemID
                `);
            }

            const remCheckReq = new sql.Request(transaction);
            remCheckReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const remCheckRes = await remCheckReq.query(`
                SELECT
                    ISNULL(SUM(
                        CASE
                            WHEN QuantityRequested > ISNULL(QuantityReleased, 0)
                            THEN QuantityRequested - ISNULL(QuantityReleased, 0)
                            ELSE 0
                        END
                    ), 0) AS TotalRemainingOverall,
                    ISNULL(SUM(
                        CASE
                            WHEN ISNULL(QuantityApproved, 0) > ISNULL(QuantityReleased, 0)
                            THEN ISNULL(QuantityApproved, 0) - ISNULL(QuantityReleased, 0)
                            ELSE 0
                        END
                    ), 0) AS TotalApprovedRemaining
                FROM Warehouse_StockRequestItems
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            const totalRemainingOverall = Number(remCheckRes.recordset[0]?.TotalRemainingOverall || 0);
            const newStatus = totalRemainingOverall > 0 ? this.STATUS.PARTIALLY_FULFILLED : this.STATUS.FULFILLED;

            const updSrReq = new sql.Request(transaction);
            updSrReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updSrReq.input('Status', sql.NVarChar(50), newStatus);
            updSrReq.input('ModifiedBy', sql.Int, actor.userId);
            await updSrReq.query(`
                UPDATE Warehouse_StockRequests
                SET Status = @Status,
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID
            `);

            await this.logAudit(transaction, {
                stockRequestId,
                distributionId,
                action: totalRemainingOverall > 0 ? 'PARTIAL_RELEASE' : 'FULL_RELEASE',
                previousStatus: sr.Status,
                newStatus,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: remarks
                    ? `Issued ${distNumber} (${totalReleasedNow} units): ${String(remarks).trim()}`
                    : `Issued ${distNumber} (${totalReleasedNow} units). Remaining unfulfilled: ${totalRemainingOverall}.`,
                metadata: { distributionId, distributionNumber: distNumber, totalReleasedNow, totalRemainingOverall, batches: batchDeductions },
            });

            await transaction.commit();
            return {
                success: true,
                stockRequestId: Number(stockRequestId),
                requestNumber: sr.RequestNumber,
                distributionId,
                distributionNumber: distNumber,
                status: newStatus,
                totalReleasedNow,
                totalRemainingOverall,
                batches: batchDeductions,
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Cancel an existing request before any stock has been physically released.
     */
    static async cancelStockRequest(pool, stockRequestId, userId, cancellationReason = '') {
        const actor = await this.resolveActor(pool, userId, { requireWarehouseAdmin: false });
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const lockReq = new sql.Request(transaction);
            lockReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const lockRes = await lockReq.query(`
                SELECT StockRequestID, RequestNumber, Status
                FROM Warehouse_StockRequests WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            if (lockRes.recordset.length === 0) {
                throw this.httpError(`Stock request ${stockRequestId} not found.`, 404);
            }

            const sr = lockRes.recordset[0];
            if (this.isTerminalStatus(sr.Status)) {
                throw this.httpError(`Cannot cancel request ${sr.RequestNumber} in terminal status '${sr.Status}'.`);
            }

            const relCheckReq = new sql.Request(transaction);
            relCheckReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const relCheckRes = await relCheckReq.query(`
                SELECT ISNULL(SUM(QuantityReleased), 0) AS ReleasedSum
                FROM Warehouse_StockRequestItems
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);
            if (Number(relCheckRes.recordset[0]?.ReleasedSum || 0) > 0) {
                throw this.httpError(
                    `Cannot cancel request ${sr.RequestNumber}: stock has already been partially released (${relCheckRes.recordset[0].ReleasedSum} units).`
                );
            }

            const resvReq = new sql.Request(transaction);
            resvReq.input('StockRequestID', sql.BigInt, stockRequestId);
            const resvRes = await resvReq.query(`
                SELECT ReservationID, InventoryID, ReservedQuantity
                FROM Warehouse_StockReservations WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID AND Status IN ('Active', 'Partially Consumed') AND IsDeleted = 0
            `);

            for (const r of resvRes.recordset) {
                const updInvReq = new sql.Request(transaction);
                updInvReq.input('InventoryID', sql.BigInt, r.InventoryID);
                updInvReq.input('Qty', sql.Int, r.ReservedQuantity);
                await updInvReq.query(`
                    UPDATE Warehouse_Inventory
                    SET QuantityAvailable = QuantityAvailable + @Qty,
                        ReservedQuantity = CASE WHEN ReservedQuantity >= @Qty THEN ReservedQuantity - @Qty ELSE 0 END,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE InventoryID = @InventoryID
                `);

                const updRReq = new sql.Request(transaction);
                updRReq.input('ReservationID', sql.BigInt, r.ReservationID);
                updRReq.input('ModifiedBy', sql.Int, actor.userId);
                await updRReq.query(`
                    UPDATE Warehouse_StockReservations
                    SET Status = 'Released',
                        ReleasedDate = SYSUTCDATETIME(),
                        ModifiedBy = @ModifiedBy,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE ReservationID = @ReservationID
                `);
            }

            const updItemsReq = new sql.Request(transaction);
            updItemsReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updItemsReq.input('ModifiedBy', sql.Int, actor.userId);
            await updItemsReq.query(`
                UPDATE Warehouse_StockRequestItems
                SET QuantityUnfulfilled = QuantityRequested,
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID AND IsDeleted = 0
            `);

            const reasonText = cancellationReason && String(cancellationReason).trim()
                ? String(cancellationReason).trim()
                : 'Cancelled prior to release';

            const updSrReq = new sql.Request(transaction);
            updSrReq.input('StockRequestID', sql.BigInt, stockRequestId);
            updSrReq.input('Status', sql.NVarChar(50), this.STATUS.CANCELLED);
            updSrReq.input('Reason', sql.NVarChar(sql.MAX), reasonText);
            updSrReq.input('ModifiedBy', sql.Int, actor.userId);

            await updSrReq.query(`
                UPDATE Warehouse_StockRequests
                SET Status = @Status,
                    RejectionReason = CASE WHEN RejectionReason IS NULL THEN @Reason ELSE RejectionReason END,
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = SYSUTCDATETIME()
                WHERE StockRequestID = @StockRequestID
            `);

            await this.logAudit(transaction, {
                stockRequestId,
                action: 'CANCELLED',
                previousStatus: sr.Status,
                newStatus: this.STATUS.CANCELLED,
                actorUserId: actor.userId,
                actorRole: actor.role,
                notes: reasonText,
            });

            await transaction.commit();
            return {
                success: true,
                stockRequestId: Number(stockRequestId),
                requestNumber: sr.RequestNumber,
                status: this.STATUS.CANCELLED,
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Consume active reservations (for any legacy reserved requests when distributing).
     */
    static async consumeReservationsForDistribution(transaction, distributionId, adminUserId) {
        const distReq = new sql.Request(transaction);
        distReq.input('DistributionID', sql.BigInt, distributionId);
        const distRes = await distReq.query(`
            SELECT DistributionID, ReferenceStockRequestID, DistributionNumber
            FROM Warehouse_Distributions WITH (UPDLOCK, HOLDLOCK)
            WHERE DistributionID = @DistributionID
        `);

        if (distRes.recordset.length === 0) return;
        const dist = distRes.recordset[0];
        if (!dist.ReferenceStockRequestID) return;

        const itemsReq = new sql.Request(transaction);
        itemsReq.input('DistributionID', sql.BigInt, distributionId);
        const itemsRes = await itemsReq.query(`
            SELECT InventoryID, Quantity
            FROM Warehouse_DistributionItems WITH (UPDLOCK, HOLDLOCK)
            WHERE DistributionID = @DistributionID AND IsDeleted = 0
        `);

        for (const item of itemsRes.recordset) {
            const resvReq = new sql.Request(transaction);
            resvReq.input('StockRequestID', sql.BigInt, dist.ReferenceStockRequestID);
            resvReq.input('InventoryID', sql.BigInt, item.InventoryID);
            const resvRes = await resvReq.query(`
                SELECT TOP 1 ReservationID, ReservedQuantity
                FROM Warehouse_StockReservations WITH (UPDLOCK, HOLDLOCK)
                WHERE StockRequestID = @StockRequestID
                  AND InventoryID = @InventoryID
                  AND Status = 'Active'
                  AND IsDeleted = 0
                ORDER BY ReservationID ASC
            `);

            if (resvRes.recordset.length > 0) {
                const r = resvRes.recordset[0];
                const updateResvReq = new sql.Request(transaction);
                updateResvReq.input('ReservationID', sql.BigInt, r.ReservationID);
                updateResvReq.input('ModifiedBy', sql.Int, adminUserId);
                await updateResvReq.query(`
                    UPDATE Warehouse_StockReservations
                    SET Status = 'Consumed',
                        ConsumedDate = SYSUTCDATETIME(),
                        ModifiedBy = @ModifiedBy,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE ReservationID = @ReservationID
                `);

                const invReq = new sql.Request(transaction);
                invReq.input('InventoryID', sql.BigInt, item.InventoryID);
                invReq.input('Qty', sql.Int, item.Quantity);
                await invReq.query(`
                    UPDATE Warehouse_Inventory
                    SET ReservedQuantity = CASE WHEN ReservedQuantity >= @Qty THEN ReservedQuantity - @Qty ELSE 0 END,
                        ModifiedDate = SYSUTCDATETIME()
                    WHERE InventoryID = @InventoryID
                `);
            }
        }
    }
}

module.exports = StockRequestService;
