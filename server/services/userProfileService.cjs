const sql = require('mssql');
const fs = require('fs');
const path = require('path');

const UPLOADS_DIR = path.join(__dirname, '../uploads');
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars');

// Ensure directories exist
try {
    if (!fs.existsSync(AVATARS_DIR)) {
        fs.mkdirSync(AVATARS_DIR, { recursive: true });
    }
} catch (e) {
    console.error('Failed to create avatars directory:', e);
}

class UserProfileService {

    /**
     * Helper to verify that the requesting user exists, is active,
     * and belongs to an authorized Pharmacy or Warehouse role.
     * BHW accounts are explicitly rejected.
     */
    static async verifyAuthorizedUser(pool, userId) {
        if (!userId || isNaN(Number(userId))) {
            const err = new Error('Unauthorized: Authentication required.');
            err.statusCode = 401;
            throw err;
        }

        const req = pool.request();
        req.input('id', sql.Int, Number(userId));

        const res = await req.query(`
            SELECT u.UserID, u.Username, u.FullName, u.Password, u.Role, u.Barangay,
                   u.LocationID, u.IsActive, u.DateCreated, u.LastLogin,
                   u.ProfilePhotoURL, u.Email, u.ContactNumber, u.UpdatedAt, u.PasswordChangedAt,
                   loc.LocationName, loc.LocationType
            FROM Users u
            LEFT JOIN Warehouse_Locations loc ON u.LocationID = loc.LocationID
            WHERE u.UserID = @id
        `);

        if (res.recordset.length === 0 || !res.recordset[0].IsActive) {
            const err = new Error('Unauthorized: Account is inactive or does not exist.');
            err.statusCode = 401;
            throw err;
        }

        const user = res.recordset[0];
        const role = (user.Role || '').toLowerCase().trim();

        // Check for BHW exclusion
        const isBhw = role.includes('bhw') || role.includes('barangay health worker') || role.includes('barangay');
        if (isBhw) {
            const err = new Error('Access Denied: Account profile management is only available to Pharmacy and Warehouse personnel.');
            err.statusCode = 403;
            throw err;
        }

        // Check for authorized roles (Warehouse or Pharmacy or Admin)
        const isAuthorized = role === 'admin' ||
            role.includes('warehouse') ||
            role.includes('pharmacy') ||
            role.includes('pharmacist') ||
            role.includes('inventory') ||
            role.includes('staff');

        if (!isAuthorized) {
            const err = new Error('Access Denied: Account profile management is restricted to authorized Pharmacy and Warehouse staff.');
            err.statusCode = 403;
            throw err;
        }

        return user;
    }

    /**
     * Retrieve the authenticated user's profile with safe, non-sensitive fields.
     */
    static async getOwnProfile(pool, userId) {
        const user = await this.verifyAuthorizedUser(pool, userId);

        let department = 'CHO Healthcare Operations';
        const roleLower = (user.Role || '').toLowerCase();
        if (roleLower.includes('warehouse')) {
            department = 'CHO Central Medical Warehouse';
        } else if (roleLower.includes('pharmacy') || roleLower.includes('pharmacist')) {
            department = 'City Health Office Pharmacy';
        } else if (roleLower === 'admin') {
            department = 'CHO Executive Administration';
        }

        return {
            userId: user.UserID,
            username: user.Username,
            fullName: user.FullName || '',
            email: user.Email || '',
            contactNumber: user.ContactNumber || '',
            profilePhotoUrl: user.ProfilePhotoURL || null,
            role: user.Role,
            department,
            locationId: user.LocationID || null,
            locationName: user.LocationName || (user.Barangay ? `BHS ${user.Barangay}` : 'Central Facility'),
            isActive: Boolean(user.IsActive),
            dateCreated: user.DateCreated,
            lastLogin: user.LastLogin,
            passwordChangedAt: user.PasswordChangedAt,
            updatedAt: user.UpdatedAt
        };
    }

    /**
     * Update permitted personal profile information (FullName, Email, ContactNumber).
     * Protected columns (Role, LocationID, Status, UserID) cannot be modified.
     */
    static async updateOwnProfile(pool, userId, data) {
        const user = await this.verifyAuthorizedUser(pool, userId);
        const { fullName, email, contactNumber } = data || {};

        if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
            const err = new Error('Full Name is required.');
            err.statusCode = 400;
            throw err;
        }

        const cleanFullName = fullName.trim();
        if (cleanFullName.length > 100) {
            const err = new Error('Full Name cannot exceed 100 characters.');
            err.statusCode = 400;
            throw err;
        }

        let cleanEmail = null;
        if (email !== undefined && email !== null && String(email).trim() !== '') {
            cleanEmail = String(email).trim().toLowerCase();
            if (cleanEmail.length > 150) {
                const err = new Error('Email address cannot exceed 150 characters.');
                err.statusCode = 400;
                throw err;
            }
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(cleanEmail)) {
                const err = new Error('Please provide a valid email address.');
                err.statusCode = 400;
                throw err;
            }

            // Check duplicate email
            const checkReq = pool.request();
            checkReq.input('email', sql.NVarChar, cleanEmail);
            checkReq.input('userId', sql.Int, user.UserID);
            const checkRes = await checkReq.query(`
                SELECT UserID FROM Users 
                WHERE LOWER(Email) = LOWER(@email) AND UserID != @userId AND IsActive = 1
            `);
            if (checkRes.recordset.length > 0) {
                const err = new Error('This email address is already in use by another active account.');
                err.statusCode = 400;
                throw err;
            }
        }

        let cleanPhone = null;
        if (contactNumber !== undefined && contactNumber !== null && String(contactNumber).trim() !== '') {
            cleanPhone = String(contactNumber).trim();
            if (cleanPhone.length > 50) {
                const err = new Error('Contact number cannot exceed 50 characters.');
                err.statusCode = 400;
                throw err;
            }
            // Basic phone format check: must contain at least 7 digits
            const digitsOnly = cleanPhone.replace(/\D/g, '');
            if (digitsOnly.length < 7 || digitsOnly.length > 15) {
                const err = new Error('Please provide a valid contact number (7-15 digits).');
                err.statusCode = 400;
                throw err;
            }
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const updateReq = new sql.Request(transaction);
            updateReq.input('id', sql.Int, user.UserID);
            updateReq.input('fullName', sql.NVarChar, cleanFullName);
            updateReq.input('email', sql.NVarChar, cleanEmail);
            updateReq.input('contact', sql.NVarChar, cleanPhone);

            await updateReq.query(`
                UPDATE Users
                SET FullName = @fullName,
                    Email = @email,
                    ContactNumber = @contact,
                    UpdatedAt = SYSUTCDATETIME()
                WHERE UserID = @id
            `);

            // Audit log
            const auditReq = new sql.Request(transaction);
            auditReq.input('targetId', sql.Int, user.UserID);
            auditReq.input('action', sql.NVarChar, 'PROFILE_UPDATED');
            auditReq.input('locId', sql.Int, user.LocationID);
            auditReq.input('bgy', sql.NVarChar, user.Barangay);
            auditReq.input('reason', sql.NVarChar, `Updated personal profile details: ${cleanFullName}`);
            auditReq.input('adminId', sql.Int, user.UserID);

            await auditReq.query(`
                INSERT INTO User_AuditLogs (
                    TargetUserID, Action, PreviousLocationID, NewLocationID,
                    PreviousBarangay, NewBarangay, PreviousStatus, NewStatus,
                    Reason, PerformedByUserID, PerformedDate
                )
                VALUES (
                    @targetId, @action, @locId, @locId,
                    @bgy, @bgy, 1, 1,
                    @reason, @adminId, SYSUTCDATETIME()
                )
            `);

            await transaction.commit();

            return await this.getOwnProfile(pool, user.UserID);
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Validate image buffer headers (magic bytes) to prevent executable/malicious uploads.
     */
    static validateImageBuffer(buffer) {
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            return { valid: false, reason: 'Invalid or empty image buffer.' };
        }

        // Max 5 MB
        const MAX_SIZE = 5 * 1024 * 1024;
        if (buffer.length > MAX_SIZE) {
            return { valid: false, reason: 'Image file size exceeds the 5 MB limit.' };
        }

        // Check magic bytes
        // JPEG: FF D8 FF
        if (buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
            return { valid: true, mimeType: 'image/jpeg', ext: 'jpg' };
        }

        // PNG: 89 50 4E 47
        if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
            return { valid: true, mimeType: 'image/png', ext: 'png' };
        }

        // WebP: RIFF .... WEBP
        if (buffer.length >= 12) {
            const riff = buffer.toString('utf8', 0, 4);
            const webp = buffer.toString('utf8', 8, 12);
            if (riff === 'RIFF' && webp === 'WEBP') {
                return { valid: true, mimeType: 'image/webp', ext: 'webp' };
            }
        }

        return { valid: false, reason: 'Unsupported file format. Only JPG, PNG, and WebP images are allowed.' };
    }

    /**
     * Upload or update profile photo.
     * Supports base64 data URLs or binary buffers.
     */
    static async uploadProfilePhoto(pool, userId, fileData) {
        const user = await this.verifyAuthorizedUser(pool, userId);

        let buffer;
        if (typeof fileData === 'string') {
            // Check base64 format (e.g. data:image/png;base64,....)
            const matches = fileData.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
            if (matches) {
                buffer = Buffer.from(matches[2], 'base64');
            } else {
                buffer = Buffer.from(fileData, 'base64');
            }
        } else if (Buffer.isBuffer(fileData)) {
            buffer = fileData;
        } else {
            const err = new Error('Invalid image data provided.');
            err.statusCode = 400;
            throw err;
        }

        const validation = this.validateImageBuffer(buffer);
        if (!validation.valid) {
            const err = new Error(validation.reason);
            err.statusCode = 400;
            throw err;
        }

        // Unique filename: avatar-user-<userId>-<timestamp>.<ext>
        const fileName = `avatar-user-${user.UserID}-${Date.now()}.${validation.ext}`;
        const filePath = path.join(AVATARS_DIR, fileName);
        const publicUrl = `/uploads/avatars/${fileName}`;

        // Save new file
        await fs.promises.writeFile(filePath, buffer);

        // Update database
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const updateReq = new sql.Request(transaction);
            updateReq.input('id', sql.Int, user.UserID);
            updateReq.input('photoUrl', sql.NVarChar, publicUrl);

            await updateReq.query(`
                UPDATE Users
                SET ProfilePhotoURL = @photoUrl,
                    UpdatedAt = SYSUTCDATETIME()
                WHERE UserID = @id
            `);

            // Audit log
            const auditReq = new sql.Request(transaction);
            auditReq.input('targetId', sql.Int, user.UserID);
            auditReq.input('action', sql.NVarChar, user.ProfilePhotoURL ? 'PROFILE_PHOTO_UPDATED' : 'PROFILE_PHOTO_UPLOADED');
            auditReq.input('locId', sql.Int, user.LocationID);
            auditReq.input('bgy', sql.NVarChar, user.Barangay);
            auditReq.input('reason', sql.NVarChar, `Profile photo saved: ${fileName}`);
            auditReq.input('adminId', sql.Int, user.UserID);

            await auditReq.query(`
                INSERT INTO User_AuditLogs (
                    TargetUserID, Action, PreviousLocationID, NewLocationID,
                    PreviousBarangay, NewBarangay, PreviousStatus, NewStatus,
                    Reason, PerformedByUserID, PerformedDate
                )
                VALUES (
                    @targetId, @action, @locId, @locId,
                    @bgy, @bgy, 1, 1,
                    @reason, @adminId, SYSUTCDATETIME()
                )
            `);

            await transaction.commit();

            // Safely delete previous local photo if existed to prevent orphans
            if (user.ProfilePhotoURL && user.ProfilePhotoURL.startsWith('/uploads/avatars/')) {
                const oldFileName = path.basename(user.ProfilePhotoURL);
                const oldFilePath = path.join(AVATARS_DIR, oldFileName);
                if (oldFilePath !== filePath && fs.existsSync(oldFilePath)) {
                    fs.unlink(oldFilePath, (err) => {
                        if (err) console.warn('Could not delete old avatar file:', err.message);
                    });
                }
            }

            return {
                success: true,
                profilePhotoUrl: publicUrl,
                message: 'Profile photo uploaded successfully.'
            };
        } catch (err) {
            await transaction.rollback();
            // Delete newly created file if DB update fails so we don't leave orphaned files
            if (fs.existsSync(filePath)) {
                try { fs.unlinkSync(filePath); } catch (e) {}
            }
            throw err;
        }
    }

    /**
     * Remove profile photo and restore default initials-based avatar.
     */
    static async removeProfilePhoto(pool, userId) {
        const user = await this.verifyAuthorizedUser(pool, userId);

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const updateReq = new sql.Request(transaction);
            updateReq.input('id', sql.Int, user.UserID);

            await updateReq.query(`
                UPDATE Users
                SET ProfilePhotoURL = NULL,
                    UpdatedAt = SYSUTCDATETIME()
                WHERE UserID = @id
            `);

            // Audit log
            const auditReq = new sql.Request(transaction);
            auditReq.input('targetId', sql.Int, user.UserID);
            auditReq.input('action', sql.NVarChar, 'PROFILE_PHOTO_REMOVED');
            auditReq.input('locId', sql.Int, user.LocationID);
            auditReq.input('bgy', sql.NVarChar, user.Barangay);
            auditReq.input('reason', sql.NVarChar, 'User removed profile photo');
            auditReq.input('adminId', sql.Int, user.UserID);

            await auditReq.query(`
                INSERT INTO User_AuditLogs (
                    TargetUserID, Action, PreviousLocationID, NewLocationID,
                    PreviousBarangay, NewBarangay, PreviousStatus, NewStatus,
                    Reason, PerformedByUserID, PerformedDate
                )
                VALUES (
                    @targetId, @action, @locId, @locId,
                    @bgy, @bgy, 1, 1,
                    @reason, @adminId, SYSUTCDATETIME()
                )
            `);

            await transaction.commit();

            // Safely delete old local file if existed
            if (user.ProfilePhotoURL && user.ProfilePhotoURL.startsWith('/uploads/avatars/')) {
                const oldFileName = path.basename(user.ProfilePhotoURL);
                const oldFilePath = path.join(AVATARS_DIR, oldFileName);
                if (fs.existsSync(oldFilePath)) {
                    fs.unlink(oldFilePath, (err) => {
                        if (err) console.warn('Could not delete old avatar file:', err.message);
                    });
                }
            }

            return {
                success: true,
                profilePhotoUrl: null,
                message: 'Profile photo removed successfully.'
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }

    /**
     * Securely change user password after verifying current password.
     * Enforces password complexity, mismatch checking, and audit logging.
     */
    static async changePassword(pool, userId, data) {
        const user = await this.verifyAuthorizedUser(pool, userId);
        const { currentPassword, newPassword, confirmPassword } = data || {};

        if (!currentPassword || !String(currentPassword).trim()) {
            const err = new Error('Current password is required.');
            err.statusCode = 400;
            throw err;
        }

        if (!newPassword || !String(newPassword).trim()) {
            const err = new Error('New password is required.');
            err.statusCode = 400;
            throw err;
        }

        if (!confirmPassword || !String(confirmPassword).trim()) {
            const err = new Error('Password confirmation is required.');
            err.statusCode = 400;
            throw err;
        }

        const cleanCurrent = String(currentPassword).trim();
        const cleanNew = String(newPassword).trim();
        const cleanConfirm = String(confirmPassword).trim();

        // Verify current password against stored password
        if (user.Password !== cleanCurrent) {
            // Audit failed attempt
            try {
                const failAuditReq = pool.request();
                failAuditReq.input('targetId', sql.Int, user.UserID);
                failAuditReq.input('action', sql.NVarChar, 'PASSWORD_CHANGE_FAILED');
                failAuditReq.input('locId', sql.Int, user.LocationID);
                failAuditReq.input('bgy', sql.NVarChar, user.Barangay);
                failAuditReq.input('reason', sql.NVarChar, 'Failed password change: Current password incorrect');
                failAuditReq.input('adminId', sql.Int, user.UserID);

                await failAuditReq.query(`
                    INSERT INTO User_AuditLogs (
                        TargetUserID, Action, PreviousLocationID, NewLocationID,
                        PreviousBarangay, NewBarangay, PreviousStatus, NewStatus,
                        Reason, PerformedByUserID, PerformedDate
                    )
                    VALUES (
                        @targetId, @action, @locId, @locId,
                        @bgy, @bgy, 1, 1,
                        @reason, @adminId, SYSUTCDATETIME()
                    )
                `);
            } catch (auditErr) {
                console.error('Failed to log password change failure audit:', auditErr);
            }

            const err = new Error('The current password you entered is incorrect.');
            err.statusCode = 400;
            throw err;
        }

        // Confirm new passwords match
        if (cleanNew !== cleanConfirm) {
            const err = new Error('New password and confirmation do not match.');
            err.statusCode = 400;
            throw err;
        }

        // New password must differ from current password
        if (cleanNew === cleanCurrent) {
            const err = new Error('New password must be different from your current password.');
            err.statusCode = 400;
            throw err;
        }

        // Password requirements:
        // - Minimum 8 characters
        // - Must contain at least one letter
        // - Must contain at least one number
        if (cleanNew.length < 8) {
            const err = new Error('Your new password does not meet the security requirements: Must be at least 8 characters.');
            err.statusCode = 400;
            throw err;
        }

        const hasLetter = /[a-zA-Z]/.test(cleanNew);
        const hasNumber = /[0-9]/.test(cleanNew);
        if (!hasLetter || !hasNumber) {
            const err = new Error('Your new password does not meet the security requirements: Must contain at least one letter and one number.');
            err.statusCode = 400;
            throw err;
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const updateReq = new sql.Request(transaction);
            updateReq.input('id', sql.Int, user.UserID);
            updateReq.input('pw', sql.NVarChar, cleanNew);

            await updateReq.query(`
                UPDATE Users
                SET Password = @pw,
                    MustChangePassword = 0,
                    PasswordChangedAt = SYSUTCDATETIME(),
                    UpdatedAt = SYSUTCDATETIME()
                WHERE UserID = @id
            `);

            // Audit log
            const auditReq = new sql.Request(transaction);
            auditReq.input('targetId', sql.Int, user.UserID);
            auditReq.input('action', sql.NVarChar, 'PASSWORD_CHANGED');
            auditReq.input('locId', sql.Int, user.LocationID);
            auditReq.input('bgy', sql.NVarChar, user.Barangay);
            auditReq.input('reason', sql.NVarChar, 'User successfully changed account password');
            auditReq.input('adminId', sql.Int, user.UserID);

            await auditReq.query(`
                INSERT INTO User_AuditLogs (
                    TargetUserID, Action, PreviousLocationID, NewLocationID,
                    PreviousBarangay, NewBarangay, PreviousStatus, NewStatus,
                    Reason, PerformedByUserID, PerformedDate
                )
                VALUES (
                    @targetId, @action, @locId, @locId,
                    @bgy, @bgy, 1, 1,
                    @reason, @adminId, SYSUTCDATETIME()
                )
            `);

            await transaction.commit();

            return {
                success: true,
                message: 'Your password has been changed successfully.'
            };
        } catch (err) {
            await transaction.rollback();
            throw err;
        }
    }
}

module.exports = UserProfileService;
