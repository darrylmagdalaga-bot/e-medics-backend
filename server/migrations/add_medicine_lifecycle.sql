-- ============================================================================
-- eMEDICS — Medicine Lifecycle Management Idempotent Migration
-- Reuses Warehouse_Medicines.Status & Medicines.IsActive while adding audit columns
-- ============================================================================

IF COL_LENGTH('Warehouse_Medicines', 'IsActive') IS NULL
    ALTER TABLE Warehouse_Medicines ADD IsActive BIT NOT NULL CONSTRAINT DF_Warehouse_Medicines_IsActive DEFAULT 1;

IF COL_LENGTH('Warehouse_Medicines', 'DeactivatedAt') IS NULL
    ALTER TABLE Warehouse_Medicines ADD DeactivatedAt DATETIME2 NULL;

IF COL_LENGTH('Warehouse_Medicines', 'DeactivatedBy') IS NULL
    ALTER TABLE Warehouse_Medicines ADD DeactivatedBy INT NULL;

IF COL_LENGTH('Warehouse_Medicines', 'DeactivationReason') IS NULL
    ALTER TABLE Warehouse_Medicines ADD DeactivationReason NVARCHAR(500) NULL;

IF COL_LENGTH('Warehouse_Medicines', 'DeactivationRemarks') IS NULL
    ALTER TABLE Warehouse_Medicines ADD DeactivationRemarks NVARCHAR(500) NULL;

IF COL_LENGTH('Warehouse_Medicines', 'ReactivatedAt') IS NULL
    ALTER TABLE Warehouse_Medicines ADD ReactivatedAt DATETIME2 NULL;

IF COL_LENGTH('Warehouse_Medicines', 'ReactivatedBy') IS NULL
    ALTER TABLE Warehouse_Medicines ADD ReactivatedBy INT NULL;

IF COL_LENGTH('Warehouse_Medicines', 'ReactivationReason') IS NULL
    ALTER TABLE Warehouse_Medicines ADD ReactivationReason NVARCHAR(500) NULL;

IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'Medicine_StatusAudit')
BEGIN
    CREATE TABLE Medicine_StatusAudit (
        StatusAuditID BIGINT IDENTITY(1,1) PRIMARY KEY,
        MedicineID INT NOT NULL FOREIGN KEY REFERENCES Warehouse_Medicines(MedicineID),
        EventType NVARCHAR(30) NOT NULL CHECK (EventType IN ('DEACTIVATED', 'REACTIVATED', 'STATUS_UPDATED')),
        PreviousStatus NVARCHAR(50) NOT NULL,
        NewStatus NVARCHAR(50) NOT NULL,
        Reason NVARCHAR(500) NULL,
        Remarks NVARCHAR(500) NULL,
        OperationalSnapshotJSON NVARCHAR(MAX) NULL,
        PerformedByUserID INT NOT NULL FOREIGN KEY REFERENCES Users(UserID),
        PerformedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'IX_Medicine_StatusAudit_Med' AND object_id = OBJECT_ID('Medicine_StatusAudit'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_Medicine_StatusAudit_Med
    ON Medicine_StatusAudit (MedicineID, PerformedAt DESC);
END;
