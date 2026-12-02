-- Run once against an existing civic_crs database to bring the wards table
-- up to the full 48-ward / 7-zone AMC index (Zone wise Ward List):
-- https://amccrs.apphost.in/AMCPortal/Home/WardList
--
-- Safe to re-run: each row is only inserted if a ward with that exact
-- name doesn't already exist, so it will not duplicate or disturb wards
-- you already have (and any complaints/officers linked to existing
-- ward_id values are untouched).
USE civic_crs;

INSERT INTO wards (zone, ward_name, lat, lng)
SELECT w.zone, w.ward_name, w.lat, w.lng FROM (
    -- Central Zone (4)
    SELECT 'Central Zone' AS zone, 'Jamalpur' AS ward_name, 23.0159 AS lat, 72.5797 AS lng UNION ALL
    SELECT 'Central Zone', 'Khadia', 23.0247, 72.5904 UNION ALL
    SELECT 'Central Zone', 'Shahibaug', 23.0453, 72.6023 UNION ALL
    SELECT 'Central Zone', 'Shahpur', 23.0328, 72.5865 UNION ALL
    -- East Zone (10)
    SELECT 'East Zone', 'Amraiwadi', 23.0159, 72.6272 UNION ALL
    SELECT 'East Zone', 'Asarva', 23.0589, 72.6103 UNION ALL
    SELECT 'East Zone', 'Bhaipura Hatkeshwar', 23.0089, 72.6198 UNION ALL
    SELECT 'East Zone', 'Dariapur', 23.0364, 72.5926 UNION ALL
    SELECT 'East Zone', 'Gomtipur', 23.0175, 72.6112 UNION ALL
    SELECT 'East Zone', 'Nikol', 23.0339, 72.6522 UNION ALL
    SELECT 'East Zone', 'Odhav', 23.0272, 72.6664 UNION ALL
    SELECT 'East Zone', 'Ramol Hathijan', 22.9945, 72.6733 UNION ALL
    SELECT 'East Zone', 'Vastral', 23.0089, 72.6739 UNION ALL
    SELECT 'East Zone', 'Virat nagar', 23.0364, 72.6531 UNION ALL
    -- North Zone (8)
    SELECT 'North Zone', 'Bapu nagar', 23.0364, 72.6198 UNION ALL
    SELECT 'North Zone', 'India Colony', 23.0417, 72.6231 UNION ALL
    SELECT 'North Zone', 'Kuber nagar', 23.0842, 72.6081 UNION ALL
    SELECT 'North Zone', 'Naroda', 23.0731, 72.6444 UNION ALL
    SELECT 'North Zone', 'Saijpur Bogha', 23.0644, 72.6231 UNION ALL
    SELECT 'North Zone', 'Saraspur', 23.0231, 72.6086 UNION ALL
    SELECT 'North Zone', 'Sardar nagar', 23.0672, 72.6231 UNION ALL
    SELECT 'North Zone', 'Thakkarbapa nagar', 23.0439, 72.6383 UNION ALL
    -- North West Zone (5)
    SELECT 'North West Zone', 'Bodakdev', 23.0396, 72.5069 UNION ALL
    SELECT 'North West Zone', 'Chandlodiya', 23.0736, 72.5539 UNION ALL
    SELECT 'North West Zone', 'Ghatlodiya', 23.0722, 72.5386 UNION ALL
    SELECT 'North West Zone', 'Gota', 23.0972, 72.5344 UNION ALL
    SELECT 'North West Zone', 'Thaltej', 23.0447, 72.5000 UNION ALL
    -- South Zone (8)
    SELECT 'South Zone', 'Behrampura', 22.9922, 72.5875 UNION ALL
    SELECT 'South Zone', 'Danilimda', 22.9906, 72.6017 UNION ALL
    SELECT 'South Zone', 'Indrapuri', 22.9814, 72.5794 UNION ALL
    SELECT 'South Zone', 'Isanpur', 22.9633, 72.5936 UNION ALL
    SELECT 'South Zone', 'Khokhra', 23.0083, 72.6047 UNION ALL
    SELECT 'South Zone', 'Lambha', 22.9394, 72.5794 UNION ALL
    SELECT 'South Zone', 'Maninagar', 22.9967, 72.6039 UNION ALL
    SELECT 'South Zone', 'Vatva', 22.9636, 72.6272 UNION ALL
    -- South West Zone (4)
    SELECT 'South West Zone', 'Jodhpur', 23.0175, 72.5211 UNION ALL
    SELECT 'South West Zone', 'Maktampura', 22.9944, 72.5619 UNION ALL
    SELECT 'South West Zone', 'Sarkhej', 22.9853, 72.5169 UNION ALL
    SELECT 'South West Zone', 'Vejalpur', 23.0064, 72.5133 UNION ALL
    -- West Zone (9)
    SELECT 'West Zone', 'Chandkheda Motera', 23.1044, 72.5981 UNION ALL
    SELECT 'West Zone', 'Naranpura', 23.0472, 72.5556 UNION ALL
    SELECT 'West Zone', 'Nava Vadaj', 23.0575, 72.5719 UNION ALL
    SELECT 'West Zone', 'Navrangpura', 23.0364, 72.5606 UNION ALL
    SELECT 'West Zone', 'Paldi', 23.0136, 72.5606 UNION ALL
    SELECT 'West Zone', 'Ranip', 23.0764, 72.5772 UNION ALL
    SELECT 'West Zone', 'Sabarmati', 23.0731, 72.5804 UNION ALL
    SELECT 'West Zone', 'SP Stadium', 23.0492, 72.5411 UNION ALL
    SELECT 'West Zone', 'Vasna', 22.9958, 72.5461
) AS w
WHERE NOT EXISTS (
    SELECT 1 FROM wards existing WHERE existing.ward_name = w.ward_name
);

-- Optional cleanup: if your old seed had a ward named exactly "Vastrapur"
-- (not part of AMC's official 48-ward list), you can remove it manually
-- once you've confirmed no complaints/officers still reference it:
-- DELETE FROM wards WHERE ward_name = 'Vastrapur';
