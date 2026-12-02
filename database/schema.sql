-- ============================================================
-- Smart Civic Issue Reporting and Resolution System
-- Database Schema (MySQL)
-- ============================================================

CREATE DATABASE IF NOT EXISTS civic_crs;
USE civic_crs;

-- ---------- WARDS ----------
CREATE TABLE wards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    zone VARCHAR(50) NOT NULL,
    ward_name VARCHAR(100) NOT NULL,
    lat DECIMAL(10,7) NOT NULL,   -- fixed centroid coordinate for map pin
    lng DECIMAL(10,7) NOT NULL
);

-- ---------- CATEGORIES ----------
CREATE TABLE categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    sla_days INT NOT NULL DEFAULT 7   -- resolution deadline used for escalation
);

-- ---------- USERS (citizens, officers, admin) ----------
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(15),
    password VARCHAR(255) NOT NULL,
    role ENUM('citizen','officer','admin') NOT NULL DEFAULT 'citizen',
    ward_id INT NULL,              -- only relevant for officers
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ward_id) REFERENCES wards(id)
);

-- ---------- OFFICERS (extra info + live workload count) ----------
CREATE TABLE officers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    ward_id INT NOT NULL,
    open_ticket_count INT NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (ward_id) REFERENCES wards(id)
);

-- ---------- COMPLAINTS ----------
CREATE TABLE complaints (
    id INT AUTO_INCREMENT PRIMARY KEY,
    citizen_id INT NOT NULL,
    category_id INT NOT NULL,
    ward_id INT NOT NULL,
    area_text VARCHAR(255),
    description TEXT,
    problem VARCHAR(150) NULL,
    registration_type VARCHAR(30) NOT NULL DEFAULT 'Normal Registration',
    landmark VARCHAR(255) NULL,
    contact_person_name VARCHAR(100) NULL,
    contact_person_phone VARCHAR(15) NULL,
    complaint_mode VARCHAR(30) NOT NULL DEFAULT 'Online',
    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,
    photo_path VARCHAR(255) NULL,
    ai_confidence DECIMAL(5,2),
    status ENUM('Reported','Verified','Assigned','In Progress','Resolved','Confirmed','Reopened','Flagged') NOT NULL DEFAULT 'Reported',
    priority_count INT NOT NULL DEFAULT 1,      -- bumped when duplicates merge in
    assigned_officer_id INT NULL,
    sla_escalation_level TINYINT NOT NULL DEFAULT 0,   -- 0 on track, 1 breached/flagged, 2 breached badly/reassigned
    sla_escalated_at TIMESTAMP NULL DEFAULT NULL,
    resolution_photo VARCHAR(255) NULL,
    similarity_score DECIMAL(5,2) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (citizen_id) REFERENCES users(id),
    FOREIGN KEY (category_id) REFERENCES categories(id),
    FOREIGN KEY (ward_id) REFERENCES wards(id),
    FOREIGN KEY (assigned_officer_id) REFERENCES officers(id)
);

-- ---------- CO-REPORTERS (citizens who confirmed a duplicate) ----------
CREATE TABLE complaint_co_reporters (
    id INT AUTO_INCREMENT PRIMARY KEY,
    complaint_id INT NOT NULL,
    citizen_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_co_reporter (complaint_id, citizen_id),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (citizen_id) REFERENCES users(id)
);

-- ---------- DIGITAL TWIN TIMELINE / STATUS LOG ----------
CREATE TABLE complaint_status_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    complaint_id INT NOT NULL,
    status VARCHAR(30) NOT NULL,
    actor VARCHAR(100),          -- e.g. 'system', 'officer:3', 'citizen:12'
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
);

-- ---------- CITIZEN FEEDBACK ----------
CREATE TABLE complaint_feedback (
    id INT AUTO_INCREMENT PRIMARY KEY,
    complaint_id INT NOT NULL,
    citizen_id INT NOT NULL,
    rating TINYINT NOT NULL,
    comment VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_feedback_per_citizen (complaint_id, citizen_id),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (citizen_id) REFERENCES users(id)
);

-- ---------- PASSWORD RESET TOKENS (only a SHA-256 hash of the token is stored) ----------
CREATE TABLE password_resets (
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

-- ============================================================
-- SEED DATA
-- ============================================================

-- Full 48-ward / 7-zone index, matching AMC's public "Zone wise Ward List"
-- (https://amccrs.apphost.in/AMCPortal/Home/WardList). lat/lng are
-- approximate ward-area centroids used only to center the report map pin.
INSERT INTO wards (zone, ward_name, lat, lng) VALUES
-- Central Zone (4)
('Central Zone','Jamalpur', 23.0159, 72.5797),
('Central Zone','Khadia', 23.0247, 72.5904),
('Central Zone','Shahibaug', 23.0453, 72.6023),
('Central Zone','Shahpur', 23.0328, 72.5865),
-- East Zone (10)
('East Zone','Amraiwadi', 23.0159, 72.6272),
('East Zone','Asarva', 23.0589, 72.6103),
('East Zone','Bhaipura Hatkeshwar', 23.0089, 72.6198),
('East Zone','Dariapur', 23.0364, 72.5926),
('East Zone','Gomtipur', 23.0175, 72.6112),
('East Zone','Nikol', 23.0339, 72.6522),
('East Zone','Odhav', 23.0272, 72.6664),
('East Zone','Ramol Hathijan', 22.9945, 72.6733),
('East Zone','Vastral', 23.0089, 72.6739),
('East Zone','Virat nagar', 23.0364, 72.6531),
-- North Zone (8)
('North Zone','Bapu nagar', 23.0364, 72.6198),
('North Zone','India Colony', 23.0417, 72.6231),
('North Zone','Kuber nagar', 23.0842, 72.6081),
('North Zone','Naroda', 23.0731, 72.6444),
('North Zone','Saijpur Bogha', 23.0644, 72.6231),
('North Zone','Saraspur', 23.0231, 72.6086),
('North Zone','Sardar nagar', 23.0672, 72.6231),
('North Zone','Thakkarbapa nagar', 23.0439, 72.6383),
-- North West Zone (5)
('North West Zone','Bodakdev', 23.0396, 72.5069),
('North West Zone','Chandlodiya', 23.0736, 72.5539),
('North West Zone','Ghatlodiya', 23.0722, 72.5386),
('North West Zone','Gota', 23.0972, 72.5344),
('North West Zone','Thaltej', 23.0447, 72.5000),
-- South Zone (8)
('South Zone','Behrampura', 22.9922, 72.5875),
('South Zone','Danilimda', 22.9906, 72.6017),
('South Zone','Indrapuri', 22.9814, 72.5794),
('South Zone','Isanpur', 22.9633, 72.5936),
('South Zone','Khokhra', 23.0083, 72.6047),
('South Zone','Lambha', 22.9394, 72.5794),
('South Zone','Maninagar', 22.9967, 72.6039),
('South Zone','Vatva', 22.9636, 72.6272),
-- South West Zone (4)
('South West Zone','Jodhpur', 23.0175, 72.5211),
('South West Zone','Maktampura', 22.9944, 72.5619),
('South West Zone','Sarkhej', 22.9853, 72.5169),
('South West Zone','Vejalpur', 23.0064, 72.5133),
-- West Zone (9)
('West Zone','Chandkheda Motera', 23.1044, 72.5981),
('West Zone','Naranpura', 23.0472, 72.5556),
('West Zone','Nava Vadaj', 23.0575, 72.5719),
('West Zone','Navrangpura', 23.0364, 72.5606),
('West Zone','Paldi', 23.0136, 72.5606),
('West Zone','Ranip', 23.0764, 72.5772),
('West Zone','Sabarmati', 23.0731, 72.5804),
('West Zone','SP Stadium', 23.0492, 72.5411),
('West Zone','Vasna', 22.9958, 72.5461);

INSERT INTO categories (name, sla_days) VALUES
('Road / Pothole', 15),
('Garbage / Waste', 3),
('Streetlight', 7),
('Water Supply', 5),
('Drainage', 10),
('Public Property Damage', 10),
('Stray Animals', 3),
('Encroachment', 10),
('Sewerage', 5),
('Tree / Garden', 7),
('Traffic Signal', 3),
('Public Toilet', 3),
('Mosquito / Vector Control', 3),
('Parking', 7),
('Other Civic Services', 7);

INSERT INTO users (name, email, phone, password, role, ward_id) VALUES
('Municipal Admin','admin@civic.com','9999999999', '$2y$10$Euk4IDWbHLnx8QfV0m/uRu78V9DjeBSpBnJM2AUW5Jc4JLj9F7qEK', 'admin', NULL),
('Officer Raj','raj.officer@civic.com','9888888888','$2y$10$examplehashexamplehashexamplehash','officer', 1),
('Officer Meera','meera.officer@civic.com','9777777777','$2y$10$examplehashexamplehashexamplehash','officer', 3),
('Citizen Amit','amit@example.com','9666666666','$2y$10$examplehashexamplehashexamplehash','citizen', NULL);

INSERT INTO officers (user_id, ward_id, open_ticket_count) VALUES
(2, 1, 0),
(3, 3, 0);

-- Demo municipal administrator login: admin@civic.com / Municipal@123
-- Change this password immediately for any non-demo deployment.
