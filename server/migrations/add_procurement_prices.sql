-- ============================================================================
-- eMEDICS — Phase 1: Medicine Procurement Price Management Idempotent Migration
-- Preserves all existing Warehouse_Medicines, Delivery Receipts & Batch Costs
-- ============================================================================

-- 1. Create Medicine_ProcurementPrices table
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Medicine_ProcurementPrices')
BEGIN
    CREATE TABLE Medicine_ProcurementPrices (
        ProcurementPriceID BIGINT IDENTITY(1,1) PRIMARY KEY,
        MedicineID INT NOT NULL FOREIGN KEY REFERENCES Warehouse_Medicines(MedicineID),
        UnitID INT NOT NULL FOREIGN KEY REFERENCES Warehouse_MedicineUnits(UnitID),
        UnitConversionFactor DECIMAL(18,4) NOT NULL DEFAULT 1,
        UnitCost DECIMAL(18,4) NOT NULL CHECK (UnitCost > 0),
        NormalizedBaseUnitCost DECIMAL(18,4) NOT NULL CHECK (NormalizedBaseUnitCost > 0),
        SupplierID INT NULL FOREIGN KEY REFERENCES Warehouse_Suppliers(SupplierID),
        ProcurementReference NVARCHAR(150) NULL,
        EffectiveFrom DATE NOT NULL,
        EffectiveTo DATE NULL,
        Status NVARCHAR(30) NOT NULL CHECK (Status IN ('Draft', 'Pending Approval', 'Active', 'Expired', 'Superseded', 'Rejected')),
        Remarks NVARCHAR(500) NULL,
        RejectionReason NVARCHAR(500) NULL,
        AttachmentName NVARCHAR(255) NULL,
        AttachmentURL NVARCHAR(500) NULL,

        -- Lifecycle & Audit Columns
        CreatedBy INT NOT NULL FOREIGN KEY REFERENCES Users(UserID),
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        SubmittedBy INT NULL FOREIGN KEY REFERENCES Users(UserID),
        SubmittedAt DATETIME2 NULL,
        ApprovedBy INT NULL FOREIGN KEY REFERENCES Users(UserID),
        ApprovedAt DATETIME2 NULL,
        RejectedBy INT NULL FOREIGN KEY REFERENCES Users(UserID),
        RejectedAt DATETIME2 NULL,
        UpdatedBy INT NULL FOREIGN KEY REFERENCES Users(UserID),
        UpdatedAt DATETIME2 NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,

        CONSTRAINT CK_ProcurementPrices_Dates CHECK (EffectiveTo IS NULL OR EffectiveTo >= EffectiveFrom),
        CONSTRAINT CK_ProcurementPrices_Conversion CHECK (UnitConversionFactor > 0)
    );
END;

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_ProcurementPrices_Lookup' AND object_id = OBJECT_ID('Medicine_ProcurementPrices'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_ProcurementPrices_Lookup
    ON Medicine_ProcurementPrices (MedicineID, UnitID, Status, EffectiveFrom, EffectiveTo)
    INCLUDE (SupplierID, ProcurementReference, UnitCost, NormalizedBaseUnitCost, UnitConversionFactor);
END;

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_ProcurementPrices_Supplier' AND object_id = OBJECT_ID('Medicine_ProcurementPrices'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_ProcurementPrices_Supplier
    ON Medicine_ProcurementPrices (SupplierID, Status, EffectiveFrom);
END;

-- 2. Create Medicine_ProcurementPriceAudit table (Immutable Audit Trail)
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Medicine_ProcurementPriceAudit')
BEGIN
    CREATE TABLE Medicine_ProcurementPriceAudit (
        AuditID BIGINT IDENTITY(1,1) PRIMARY KEY,
        ProcurementPriceID BIGINT NULL,
        MedicineID INT NOT NULL,
        EventType NVARCHAR(50) NOT NULL,
        PreviousUnitCost DECIMAL(18,4) NULL,
        NewUnitCost DECIMAL(18,4) NULL,
        PreviousEffectiveFrom DATE NULL,
        NewEffectiveFrom DATE NULL,
        PreviousEffectiveTo DATE NULL,
        NewEffectiveTo DATE NULL,
        ProcurementReference NVARCHAR(150) NULL,
        DeliveryReceiptID BIGINT NULL,
        ReferenceDocument NVARCHAR(100) NULL,
        Reason NVARCHAR(500) NULL,
        PerformedByUserID INT NOT NULL FOREIGN KEY REFERENCES Users(UserID),
        PerformedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_ProcurementPriceAudit_Med' AND object_id = OBJECT_ID('Medicine_ProcurementPriceAudit'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_ProcurementPriceAudit_Med
    ON Medicine_ProcurementPriceAudit (MedicineID, PerformedAt DESC);
END;

-- 3. Extend Warehouse_DeliveryReceiptItems with nullable procurement pricing traceability columns
IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'ProcurementPriceID') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD ProcurementPriceID BIGINT NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'PurchasingUnitID') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD PurchasingUnitID INT NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'UnitConversionFactor') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD UnitConversionFactor DECIMAL(18,4) NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'OriginalUnitCost') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD OriginalUnitCost DECIMAL(18,4) NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'PriceSource') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD PriceSource NVARCHAR(40) NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'PriceOverrideReason') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD PriceOverrideReason NVARCHAR(500) NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'PriceOverriddenBy') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD PriceOverriddenBy INT NULL;

IF COL_LENGTH('Warehouse_DeliveryReceiptItems', 'PriceOverriddenAt') IS NULL
    ALTER TABLE Warehouse_DeliveryReceiptItems ADD PriceOverriddenAt DATETIME2 NULL;

-- 4. Extend Warehouse_Inventory with nullable procurement price reference (never rewrites historical batch UnitCost)
IF COL_LENGTH('Warehouse_Inventory', 'ProcurementPriceID') IS NULL
    ALTER TABLE Warehouse_Inventory ADD ProcurementPriceID BIGINT NULL;

IF COL_LENGTH('Warehouse_Inventory', 'PriceSource') IS NULL
    ALTER TABLE Warehouse_Inventory ADD PriceSource NVARCHAR(40) NULL;
