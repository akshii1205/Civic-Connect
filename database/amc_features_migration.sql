-- Run once against an existing civic_crs database created before AMC fields were added.
USE civic_crs;

ALTER TABLE complaints
    ADD COLUMN IF NOT EXISTS problem VARCHAR(150) NULL AFTER description,
    ADD COLUMN IF NOT EXISTS registration_type VARCHAR(30) NOT NULL DEFAULT 'Normal Registration' AFTER problem,
    ADD COLUMN IF NOT EXISTS landmark VARCHAR(255) NULL AFTER problem,
    ADD COLUMN IF NOT EXISTS contact_person_name VARCHAR(100) NULL AFTER landmark,
    ADD COLUMN IF NOT EXISTS contact_person_phone VARCHAR(15) NULL AFTER contact_person_name,
    ADD COLUMN IF NOT EXISTS complaint_mode VARCHAR(30) NOT NULL DEFAULT 'Online' AFTER contact_person_phone,
    ADD COLUMN IF NOT EXISTS latitude DECIMAL(10,7) NULL AFTER complaint_mode,
    ADD COLUMN IF NOT EXISTS longitude DECIMAL(10,7) NULL AFTER latitude;

ALTER TABLE complaints MODIFY COLUMN photo_path VARCHAR(255) NULL;

INSERT INTO categories (name, sla_days)
SELECT new_category.name, new_category.sla_days
FROM (SELECT 'Stray Animals' AS name, 3 AS sla_days UNION ALL
      SELECT 'Encroachment', 10 UNION ALL
      SELECT 'Sewerage', 5 UNION ALL
      SELECT 'Tree / Garden', 7 UNION ALL
      SELECT 'Traffic Signal', 3 UNION ALL
      SELECT 'Public Toilet', 3 UNION ALL
      SELECT 'Mosquito / Vector Control', 3 UNION ALL
      SELECT 'Parking', 7 UNION ALL
      SELECT 'Other Civic Services', 7) AS new_category
WHERE NOT EXISTS (SELECT 1 FROM categories existing WHERE existing.name = new_category.name);

CREATE TABLE IF NOT EXISTS complaint_feedback (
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
