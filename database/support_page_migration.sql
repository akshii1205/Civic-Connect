-- ============================================================
-- Adds tables for the Support page's Poll Feedback and Customer
-- Feedback forms. Purely additive - run once in phpMyAdmin.
-- ============================================================

CREATE TABLE IF NOT EXISTS poll_responses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    topic VARCHAR(100) NOT NULL,
    citizen_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS general_feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    rating INT NOT NULL,
    comment TEXT NULL,
    citizen_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
