-- Run this once in phpMyAdmin if you already imported schema.sql before the demo login was added.
UPDATE users
SET name = 'Municipal Admin',
    password = '$2y$10$Euk4IDWbHLnx8QfV0m/uRu78V9DjeBSpBnJM2AUW5Jc4JLj9F7qEK',
    role = 'admin'
WHERE email = 'admin@civic.com';
