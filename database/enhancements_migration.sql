-- ============================================================
-- Enhancements migration (safe to run more than once)
--   1. cross-citizen duplicate merge  -> unique co-reporter rows
--   2. automated SLA escalation       -> escalation level on complaints
--   3. forgot-password flow           -> password_resets table
-- Run once against an existing civic_crs database.
-- Fresh installs get all of this from schema.sql already.
-- ============================================================
USE civic_crs;

-- 1. A citizen can only be a co-reporter of a given ticket once.
--    (Remove any accidental duplicates first so the unique index can be added.)
DELETE cr1 FROM complaint_co_reporters cr1
JOIN complaint_co_reporters cr2
  ON cr1.complaint_id = cr2.complaint_id
 AND cr1.citizen_id   = cr2.citizen_id
 AND cr1.id > cr2.id;

ALTER TABLE complaint_co_reporters
    ADD UNIQUE INDEX IF NOT EXISTS uniq_co_reporter (complaint_id, citizen_id);

-- 2. SLA escalation state: 0 = on track, 1 = breached & flagged, 2 = breached badly & reassigned
ALTER TABLE complaints
    ADD COLUMN IF NOT EXISTS sla_escalation_level TINYINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sla_escalated_at TIMESTAMP NULL DEFAULT NULL;

-- 3. Password reset tokens (only a SHA-256 hash of the token is stored)
CREATE TABLE IF NOT EXISTS password_resets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_token_hash (token_hash),
    KEY idx_user_created (user_id, created_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
