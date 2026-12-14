const sql = require('mssql');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    port: 1433,
    options: { encrypt: true, trustServerCertificate: false }
};

async function migrate() {
    console.log('Connecting to Azure SQL Database for User Profile fields migration...');
    const pool = await sql.connect(config);

    try {
        const query = `
            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'ProfilePhotoURL')
            BEGIN
                ALTER TABLE Users ADD ProfilePhotoURL NVARCHAR(500) NULL;
                PRINT 'Added ProfilePhotoURL to Users';
            END

            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'Email')
            BEGIN
                ALTER TABLE Users ADD Email NVARCHAR(150) NULL;
                PRINT 'Added Email to Users';
            END

            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'ContactNumber')
            BEGIN
                ALTER TABLE Users ADD ContactNumber NVARCHAR(50) NULL;
                PRINT 'Added ContactNumber to Users';
            END

            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'UpdatedAt')
            BEGIN
                ALTER TABLE Users ADD UpdatedAt DATETIME2 NULL;
                PRINT 'Added UpdatedAt to Users';
            END

            IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('Users') AND name = 'PasswordChangedAt')
            BEGIN
                ALTER TABLE Users ADD PasswordChangedAt DATETIME2 NULL;
                PRINT 'Added PasswordChangedAt to Users';
            END
        `;

        await pool.request().query(query);
        console.log('✅ User Profile fields migration completed successfully.');

        // Verify columns
        const cols = await pool.request().query(`
            SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_NAME = 'Users'
            ORDER BY ORDINAL_POSITION
        `);
        console.log('--- Current Users Columns ---');
        console.table(cols.recordset);

    } catch (err) {
        console.error('Migration failed:', err);
        throw err;
    } finally {
        await pool.close();
    }
}

migrate().catch((err) => {
    console.error(err);
    process.exit(1);
});
