-- ============================================================================
-- HELMI MOTOR FINANCIAL MANAGEMENT SYSTEM (HMFS)
-- Migration Script: v1 -> v2
-- Perubahan:
--   1. Tambah kolom is_head_office pada branches + seed wadah Kantor Pusat
--   2. Pisahkan rekening menjadi 3: Kas Sparepart, Kas Laba, Kas Jasa
--   3. Update kategori M02 -> laba, M03/M04/M05/K02 -> jasa, M05 -> Uang jasa reguler
--   4. Tambah tabel head_office_transfers (setoran kas cabang ke Kantor Pusat)
--   5. Update daily_closings: pisahkan laba_balance & jasa_balance
-- ============================================================================

USE `helmi_motor_db`;

-- ----------------------------------------------------------------------------
-- 1. Table branches: tambah is_head_office & wadah Kantor Pusat
-- ----------------------------------------------------------------------------
ALTER TABLE `branches`
  ADD COLUMN `is_head_office` TINYINT(1) NOT NULL DEFAULT 0 AFTER `phone`;

INSERT IGNORE INTO `branches` (`code`, `name`, `address`, `phone`, `is_head_office`, `is_active`)
VALUES ('PUSAT', 'Kantor Pusat', 'Wadah Pengumpulan Kas Cabang & Pembelian Supplier Luar', '-', 1, 1);

-- ----------------------------------------------------------------------------
-- 2. Table accounts: ubah ENUM menjadi ('sparepart', 'laba', 'jasa')
-- ----------------------------------------------------------------------------
ALTER TABLE `accounts`
  MODIFY COLUMN `account_type` ENUM('sparepart', 'laba_jasa', 'laba', 'jasa') NOT NULL;

UPDATE `accounts`
SET `account_type` = 'jasa',
    `name` = REPLACE(`name`, 'Kas Laba & Jasa', 'Kas Jasa')
WHERE `account_type` = 'laba_jasa';

ALTER TABLE `accounts`
  MODIFY COLUMN `account_type` ENUM('sparepart', 'laba', 'jasa') NOT NULL;

-- Pastikan semua cabang & Kantor Pusat memiliki 3 rekening lengkap
INSERT IGNORE INTO `accounts` (`branch_id`, `account_type`, `name`, `initial_balance`, `current_balance`)
SELECT
  b.`id`,
  t.`account_type`,
  CONCAT(
    CASE t.`account_type`
      WHEN 'sparepart' THEN 'Kas Sparepart - '
      WHEN 'laba' THEN 'Kas Laba - '
      ELSE 'Kas Jasa - '
    END,
    b.`name`
  ),
  0.00,
  0.00
FROM `branches` b
CROSS JOIN (
  SELECT 'sparepart' AS `account_type`
  UNION ALL SELECT 'laba'
  UNION ALL SELECT 'jasa'
) t;

-- ----------------------------------------------------------------------------
-- 3. Table categories: update account_type & nama M05 -> Uang jasa reguler
-- ----------------------------------------------------------------------------
ALTER TABLE `categories`
  MODIFY COLUMN `account_type` ENUM('sparepart', 'laba_jasa', 'laba', 'jasa') NOT NULL;

UPDATE `categories` SET `account_type` = 'laba' WHERE `code` = 'M02';
UPDATE `categories` SET `account_type` = 'jasa' WHERE `code` IN ('M03', 'M04', 'M05', 'K02');
UPDATE `categories`
SET `name` = 'Uang jasa reguler',
    `description` = 'Pendapatan jasa reguler / selain ringan & KPB'
WHERE `code` = 'M05';

ALTER TABLE `categories`
  MODIFY COLUMN `account_type` ENUM('sparepart', 'laba', 'jasa') NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. Table head_office_transfers: setoran kas cabang ke wadah Kantor Pusat
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `head_office_transfers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `transfer_no` VARCHAR(50) NOT NULL,
  `branch_id` INT UNSIGNED NOT NULL,
  `account_type` ENUM('sparepart', 'laba', 'jasa') NOT NULL,
  `from_account_id` INT UNSIGNED NOT NULL,
  `to_account_id` INT UNSIGNED NOT NULL,
  `amount` DECIMAL(15,2) NOT NULL,
  `transfer_date` DATE NOT NULL,
  `notes` TEXT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `proof_file` VARCHAR(255) NULL,
  `status` ENUM('active', 'voided') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_hot_no` (`transfer_no`),
  KEY `idx_hot_branch_date` (`branch_id`, `transfer_date`),
  CONSTRAINT `fk_hot_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_hot_from` FOREIGN KEY (`from_account_id`) REFERENCES `accounts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_hot_to` FOREIGN KEY (`to_account_id`) REFERENCES `accounts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_hot_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Table daily_closings: pisahkan laba_balance & jasa_balance
-- ----------------------------------------------------------------------------
ALTER TABLE `daily_closings`
  CHANGE COLUMN `laba_jasa_balance` `jasa_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN `laba_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER `sparepart_balance`;
