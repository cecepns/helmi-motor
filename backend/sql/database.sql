-- ============================================================================
-- HELMI MOTOR FINANCIAL MANAGEMENT SYSTEM (HMFS)
-- Database Schema & Initial Seed Data (MySQL)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `helmi_motor_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `helmi_motor_db`;

SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Table: branches (5 Cabang Helmi Motor)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `branches`;
CREATE TABLE `branches` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(20) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `address` TEXT NULL,
  `phone` VARCHAR(30) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_branches_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Table: users (Owner, Kantor Pusat, Kepala Bengkel, Admin/Kasir)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `username` VARCHAR(60) NOT NULL,
  `email` VARCHAR(120) NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('owner', 'kantor_pusat', 'kepala_bengkel', 'admin_kasir') NOT NULL DEFAULT 'admin_kasir',
  `branch_id` INT UNSIGNED NULL COMMENT 'NULL untuk Owner dan Kantor Pusat (akses semua cabang)',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  KEY `idx_users_branch` (`branch_id`),
  KEY `idx_users_role` (`role`),
  CONSTRAINT `fk_users_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Table: accounts (Kas Sparepart & Kas Laba & Jasa per Cabang)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `accounts`;
CREATE TABLE `accounts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `branch_id` INT UNSIGNED NOT NULL,
  `account_type` ENUM('sparepart', 'laba_jasa') NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `initial_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `current_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_accounts_branch_type` (`branch_id`, `account_type`),
  CONSTRAINT `fk_accounts_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Table: categories (M01-M05 Masuk, K01-K02 Keluar)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `categories`;
CREATE TABLE `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(10) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `type` ENUM('in', 'out') NOT NULL,
  `account_type` ENUM('sparepart', 'laba_jasa') NOT NULL,
  `description` TEXT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_code` (`code`),
  KEY `idx_categories_type` (`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Table: suppliers (Pemasok Sparepart)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `suppliers`;
CREATE TABLE `suppliers` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(30) NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `phone` VARCHAR(30) NULL,
  `address` TEXT NULL,
  `bank_name` VARCHAR(80) NULL,
  `bank_account` VARCHAR(80) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_suppliers_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Table: transactions (Semua Transaksi Uang Masuk & Keluar)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `transactions`;
CREATE TABLE `transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `trx_no` VARCHAR(50) NOT NULL,
  `branch_id` INT UNSIGNED NOT NULL,
  `account_id` INT UNSIGNED NOT NULL,
  `category_id` INT UNSIGNED NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `type` ENUM('in', 'out') NOT NULL,
  `amount` DECIMAL(15,2) NOT NULL,
  `trx_date` DATE NOT NULL,
  `description` TEXT NULL,
  `reference_no` VARCHAR(100) NULL,
  `proof_file` VARCHAR(255) NULL,
  `status` ENUM('active', 'void_requested', 'voided') NOT NULL DEFAULT 'active',
  `void_reason` TEXT NULL,
  `void_requested_by` INT UNSIGNED NULL,
  `void_approved_by` INT UNSIGNED NULL,
  `void_approved_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_transactions_no` (`trx_no`),
  KEY `idx_trx_branch_date` (`branch_id`, `trx_date`),
  KEY `idx_trx_account` (`account_id`),
  KEY `idx_trx_category` (`category_id`),
  KEY `idx_trx_status` (`status`),
  CONSTRAINT `fk_trx_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trx_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trx_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trx_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_trx_void_req` FOREIGN KEY (`void_requested_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_trx_void_app` FOREIGN KEY (`void_approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Table: supplier_payment_instructions
--    (Pembayaran Sparepart K01: Instruksi oleh Owner, Dieksekusi Kantor Pusat)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `supplier_payment_instructions`;
CREATE TABLE `supplier_payment_instructions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `instruction_no` VARCHAR(50) NOT NULL,
  `branch_id` INT UNSIGNED NOT NULL,
  `supplier_id` INT UNSIGNED NOT NULL,
  `amount` DECIMAL(15,2) NOT NULL,
  `invoice_no` VARCHAR(100) NULL,
  `instruction_date` DATE NOT NULL,
  `due_date` DATE NULL,
  `notes` TEXT NULL,
  `status` ENUM('instructed', 'paid', 'cancelled') NOT NULL DEFAULT 'instructed',
  `instructed_by` INT UNSIGNED NOT NULL,
  `instructed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `paid_by` INT UNSIGNED NULL,
  `paid_at` DATETIME NULL,
  `payment_proof` VARCHAR(255) NULL,
  `payment_notes` TEXT NULL,
  `transaction_id` BIGINT UNSIGNED NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_spi_no` (`instruction_no`),
  KEY `idx_spi_branch` (`branch_id`),
  KEY `idx_spi_supplier` (`supplier_id`),
  KEY `idx_spi_status` (`status`),
  CONSTRAINT `fk_spi_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_spi_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_spi_instructed_by` FOREIGN KEY (`instructed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_spi_paid_by` FOREIGN KEY (`paid_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_spi_transaction` FOREIGN KEY (`transaction_id`) REFERENCES `transactions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Table: transfers (Transfer Internal Antar Rekening dalam Cabang yang Sama)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `transfers`;
CREATE TABLE `transfers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `transfer_no` VARCHAR(50) NOT NULL,
  `branch_id` INT UNSIGNED NOT NULL,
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
  UNIQUE KEY `uq_transfers_no` (`transfer_no`),
  KEY `idx_transfers_branch_date` (`branch_id`, `transfer_date`),
  CONSTRAINT `fk_transfers_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_transfers_from` FOREIGN KEY (`from_account_id`) REFERENCES `accounts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_transfers_to` FOREIGN KEY (`to_account_id`) REFERENCES `accounts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_transfers_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Table: daily_closings (Pengajuan & Persetujuan Closing Harian)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `daily_closings`;
CREATE TABLE `daily_closings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `branch_id` INT UNSIGNED NOT NULL,
  `closing_date` DATE NOT NULL,
  `total_in` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_out` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `sparepart_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `laba_jasa_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `trx_count` INT NOT NULL DEFAULT 0,
  `notes` TEXT NULL,
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `submitted_by` INT UNSIGNED NOT NULL,
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_by` INT UNSIGNED NULL,
  `reviewed_at` DATETIME NULL,
  `review_notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_closing_branch_date` (`branch_id`, `closing_date`),
  KEY `idx_closing_status` (`status`),
  CONSTRAINT `fk_closing_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_closing_submitted_by` FOREIGN KEY (`submitted_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_closing_reviewed_by` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Table: audit_logs (Jejak Pemeriksaan Aktivitas Pengguna)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NULL,
  `branch_id` INT UNSIGNED NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(50) NOT NULL,
  `entity_id` BIGINT UNSIGNED NULL,
  `description` TEXT NULL,
  `old_values` JSON NULL,
  `new_values` JSON NULL,
  `ip_address` VARCHAR(45) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_user` (`user_id`),
  KEY `idx_audit_branch` (`branch_id`),
  KEY `idx_audit_entity` (`entity_type`, `entity_id`),
  KEY `idx_audit_created` (`created_at`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_audit_branch` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- SEED DATA
-- ============================================================================

-- 1. Seed 5 Cabang Helmi Motor
INSERT INTO `branches` (`id`, `code`, `name`, `address`, `phone`, `is_active`) VALUES
(1, 'BJN', 'Banjaran', 'Jl. Raya Banjaran No. 12, Majalengka', '0812-2001-0001', 1),
(2, 'KWL', 'Kawali', 'Jl. Raya Kawali No. 45, Ciamis', '0812-2001-0002', 1),
(3, 'CKJ', 'Cikijing', 'Jl. Raya Cikijing No. 88, Majalengka', '0812-2001-0003', 1),
(4, 'MJL', 'Majalengka', 'Jl. KH. Abdul Halim No. 105, Majalengka', '0812-2001-0004', 1),
(5, 'MJA', 'Maja', 'Jl. Raya Maja Selatan No. 23, Majalengka', '0812-2001-0005', 1);

-- 2. Seed Users (Default password untuk semua akun demo: password123)
INSERT INTO `users` (`id`, `name`, `username`, `email`, `password_hash`, `role`, `branch_id`, `is_active`) VALUES
(1, 'H. Helmi (Owner)', 'owner', 'owner@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'owner', NULL, 1),
(2, 'Admin Kantor Pusat', 'pusat', 'pusat@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'kantor_pusat', NULL, 1),
(3, 'Kepala Bengkel Banjaran', 'kb_banjaran', 'kb.banjaran@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'kepala_bengkel', 1, 1),
(4, 'Kasir Banjaran', 'kasir_banjaran', 'kasir.banjaran@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'admin_kasir', 1, 1),
(5, 'Kepala Bengkel Kawali', 'kb_kawali', 'kb.kawali@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'kepala_bengkel', 2, 1),
(6, 'Kasir Kawali', 'kasir_kawali', 'kasir.kawali@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'admin_kasir', 2, 1),
(7, 'Kepala Bengkel Cikijing', 'kb_cikijing', 'kb.cikijing@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'kepala_bengkel', 3, 1),
(8, 'Kasir Cikijing', 'kasir_cikijing', 'kasir.cikijing@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'admin_kasir', 3, 1),
(9, 'Kepala Bengkel Majalengka', 'kb_majalengka', 'kb.majalengka@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'kepala_bengkel', 4, 1),
(10, 'Kasir Majalengka', 'kasir_majalengka', 'kasir.majalengka@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'admin_kasir', 4, 1),
(11, 'Kepala Bengkel Maja', 'kb_maja', 'kb.maja@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'kepala_bengkel', 5, 1),
(12, 'Kasir Maja', 'kasir_maja', 'kasir.maja@helmimotor.com', '$2a$10$N8r1dd9FX/VK8bgbPVF8NuR5izSyXU5vrZEokr8dMn6hmCTZUnpvm', 'admin_kasir', 5, 1);

-- 3. Seed Accounts (2 Rekening Terpisah per Cabang)
INSERT INTO `accounts` (`id`, `branch_id`, `account_type`, `name`, `initial_balance`, `current_balance`) VALUES
(1, 1, 'sparepart', 'Kas Sparepart - Banjaran', 15000000.00, 17250000.00),
(2, 1, 'laba_jasa', 'Kas Laba & Jasa - Banjaran', 5000000.00, 6650000.00),
(3, 2, 'sparepart', 'Kas Sparepart - Kawali', 12000000.00, 13800000.00),
(4, 2, 'laba_jasa', 'Kas Laba & Jasa - Kawali', 4500000.00, 5600000.00),
(5, 3, 'sparepart', 'Kas Sparepart - Cikijing', 10000000.00, 11500000.00),
(6, 3, 'laba_jasa', 'Kas Laba & Jasa - Cikijing', 4000000.00, 4950000.00),
(7, 4, 'sparepart', 'Kas Sparepart - Majalengka', 18000000.00, 21200000.00),
(8, 4, 'laba_jasa', 'Kas Laba & Jasa - Majalengka', 6500000.00, 8250000.00),
(9, 5, 'sparepart', 'Kas Sparepart - Maja', 9000000.00, 10200000.00),
(10, 5, 'laba_jasa', 'Kas Laba & Jasa - Maja', 3500000.00, 4250000.00);

-- 4. Seed Categories (Sesuai PRD Helmi Motor)
INSERT INTO `categories` (`id`, `code`, `name`, `type`, `account_type`, `description`, `is_active`) VALUES
(1, 'M01', 'Uang kas sparepart', 'in', 'sparepart', 'Penerimaan penjualan sparepart / kas sparepart', 1),
(2, 'M02', 'Uang laba sparepart', 'in', 'laba_jasa', 'Bagian laba yang dipisahkan dari kas sparepart', 1),
(3, 'M03', 'Uang jasa ringan', 'in', 'laba_jasa', 'Rincian pendapatan jasa servis ringan', 1),
(4, 'M04', 'Uang jasa KPB', 'in', 'laba_jasa', 'Rincian pendapatan jasa KPB (Kartu Perawatan Berkala)', 1),
(5, 'M05', 'Uang jasa lainnya', 'in', 'laba_jasa', 'Pendapatan jasa selain ringan dan KPB', 1),
(6, 'K01', 'Pembayaran pembelian sparepart', 'out', 'sparepart', 'Pembelian stok sparepart dari pemasok (instruksi Owner, dibayar Kantor Pusat)', 1),
(7, 'K02', 'Operasional bengkel', 'out', 'laba_jasa', 'Gaji, listrik, air, ATK, konsumsi, perawatan alat, dan biaya lainnya', 1);

-- 5. Seed Suppliers
INSERT INTO `suppliers` (`id`, `code`, `name`, `phone`, `address`, `bank_name`, `bank_account`, `is_active`) VALUES
(1, 'SUP-001', 'PT Daya Adicipta Motora (Main Dealer)', '022-7201234', 'Jl. Raya Cibeureum No. 26, Bandung', 'BCA', '1234567890', 1),
(2, 'SUP-002', 'CV Sumber Jaya Sparepart', '0233-281990', 'Jl. Siliwangi No. 14, Cirebon', 'Mandiri', '1340009876543', 1),
(3, 'SUP-003', 'UD Mandiri Oli & Pelumas', '0231-482110', 'Jl. Tuparev No. 77, Cirebon', 'BRI', '012301004567501', 1),
(4, 'SUP-004', 'PT Federal Izumi Parts', '021-8901234', 'Kawasan Industri Jababeka, Bekasi', 'BNI', '0098765432', 1);

-- 6. Seed Sample Transactions (Konsisten dengan current_balance di atas)
INSERT INTO `transactions` (`id`, `trx_no`, `branch_id`, `account_id`, `category_id`, `user_id`, `type`, `amount`, `trx_date`, `description`, `reference_no`, `status`) VALUES
-- Banjaran (Initial: SP 15.000.000, LJ 5.000.000) -> +2.250.000 SP, +1.650.000 LJ
(1, 'TRX-BJN-20261221-001', 1, 1, 1, 4, 'in', 3250000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Penjualan sparepart harian sesi pagi & sore', 'INV-BJN-01', 'active'),
(2, 'TRX-BJN-20261221-002', 1, 2, 2, 4, 'in', 650000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Laba penjualan sparepart harian', 'INV-BJN-01', 'active'),
(3, 'TRX-BJN-20261221-003', 1, 2, 3, 4, 'in', 850000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Jasa servis ringan 17 unit motor', 'SRV-BJN-01', 'active'),
(4, 'TRX-BJN-20261221-004', 1, 2, 4, 4, 'in', 450000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Klaim jasa KPB 9 unit', 'KPB-BJN-01', 'active'),
(5, 'TRX-BJN-20261221-005', 1, 2, 7, 4, 'out', 300000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Beli token listrik & konsumsi mekanik', 'OPR-BJN-01', 'active'),
(6, 'TRX-BJN-20261221-006', 1, 1, 6, 2, 'out', 1000000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Pembayaran faktur sparepart PT Daya Adicipta Motora (Instruksi Owner)', 'SPI-202612-001', 'active'),

-- Kawali (Initial: SP 12.000.000, LJ 4.500.000) -> +1.800.000 SP, +1.100.000 LJ
(7, 'TRX-KWL-20261221-001', 2, 3, 1, 6, 'in', 1800000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Penjualan sparepart harian', 'INV-KWL-01', 'active'),
(8, 'TRX-KWL-20261221-002', 2, 4, 2, 6, 'in', 400000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Laba sparepart harian', 'INV-KWL-01', 'active'),
(9, 'TRX-KWL-20261221-003', 2, 4, 3, 6, 'in', 600000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Jasa servis ringan', 'SRV-KWL-01', 'active'),
(10, 'TRX-KWL-20261221-004', 2, 4, 5, 6, 'in', 250000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Jasa turun mesin ringan', 'SRV-KWL-02', 'active'),
(11, 'TRX-KWL-20261221-005', 2, 4, 7, 6, 'out', 150000.00, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'ATK & air mineral bengkel', 'OPR-KWL-01', 'active'),

-- Cikijing (Initial: SP 10.000.000, LJ 4.000.000) -> +1.500.000 SP, +950.000 LJ
(12, 'TRX-CKJ-20261221-001', 3, 5, 1, 8, 'in', 1500000.00, CURDATE(), 'Penjualan sparepart sesi pagi', 'INV-CKJ-01', 'active'),
(13, 'TRX-CKJ-20261221-002', 3, 6, 2, 8, 'in', 350000.00, CURDATE(), 'Laba sparepart sesi pagi', 'INV-CKJ-01', 'active'),
(14, 'TRX-CKJ-20261221-003', 3, 6, 3, 8, 'in', 600000.00, CURDATE(), 'Jasa servis ringan', 'SRV-CKJ-01', 'active'),

-- Majalengka (Initial: SP 18.000.000, LJ 6.500.000) -> +3.200.000 SP, +1.750.000 LJ
(15, 'TRX-MJL-20261221-001', 4, 7, 1, 10, 'in', 3200000.00, CURDATE(), 'Penjualan sparepart harian', 'INV-MJL-01', 'active'),
(16, 'TRX-MJL-20261221-002', 4, 8, 2, 10, 'in', 700000.00, CURDATE(), 'Laba sparepart harian', 'INV-MJL-01', 'active'),
(17, 'TRX-MJL-20261221-003', 4, 8, 3, 10, 'in', 900000.00, CURDATE(), 'Jasa servis ringan', 'SRV-MJL-01', 'active'),
(18, 'TRX-MJL-20261221-004', 4, 8, 4, 10, 'in', 400000.00, CURDATE(), 'Jasa KPB', 'KPB-MJL-01', 'active'),
(19, 'TRX-MJL-20261221-005', 4, 8, 7, 10, 'out', 250000.00, CURDATE(), 'Perawatan kompresor & kebersihan', 'OPR-MJL-01', 'active'),

-- Maja (Initial: SP 9.000.000, LJ 3.500.000) -> +1.200.000 SP, +750.000 LJ
(20, 'TRX-MJA-20261221-001', 5, 9, 1, 12, 'in', 1200000.00, CURDATE(), 'Penjualan sparepart harian', 'INV-MJA-01', 'active'),
(21, 'TRX-MJA-20261221-002', 5, 10, 2, 12, 'in', 250000.00, CURDATE(), 'Laba sparepart harian', 'INV-MJA-01', 'active'),
(22, 'TRX-MJA-20261221-003', 5, 10, 3, 12, 'in', 500000.00, CURDATE(), 'Jasa servis ringan', 'SRV-MJA-01', 'active');

-- 7. Seed Supplier Payment Instructions
INSERT INTO `supplier_payment_instructions`
(`id`, `instruction_no`, `branch_id`, `supplier_id`, `amount`, `invoice_no`, `instruction_date`, `due_date`, `notes`, `status`, `instructed_by`, `instructed_at`, `paid_by`, `paid_at`, `payment_notes`, `transaction_id`) VALUES
(1, 'SPI-202612-001', 1, 1, 1000000.00, 'FKT-DAM-8812', DATE_SUB(CURDATE(), INTERVAL 1 DAY), CURDATE(), 'Bayar faktur sparepart fast moving Banjaran', 'paid', 1, DATE_SUB(NOW(), INTERVAL 1 DAY), 2, DATE_SUB(NOW(), INTERVAL 1 DAY), 'Transfer BCA dari rekening pusat', 6),
(2, 'SPI-202612-002', 4, 2, 2500000.00, 'FKT-SJS-4410', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Mohon segera dibayar untuk stok oli & ban Majalengka', 'instructed', 1, NOW(), NULL, NULL, NULL, NULL),
(3, 'SPI-202612-003', 2, 3, 1250000.00, 'FKT-MDR-1092', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 3 DAY), 'Pembayaran pelumas cabang Kawali', 'instructed', 1, NOW(), NULL, NULL, NULL, NULL);

-- 8. Seed Sample Daily Closings
INSERT INTO `daily_closings`
(`id`, `branch_id`, `closing_date`, `total_in`, `total_out`, `sparepart_balance`, `laba_jasa_balance`, `trx_count`, `notes`, `status`, `submitted_by`, `submitted_at`, `reviewed_by`, `reviewed_at`, `review_notes`) VALUES
(1, 1, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 5200000.00, 1300000.00, 17250000.00, 6650000.00, 6, 'Closing harian Banjaran sesuai fisik kas', 'approved', 4, DATE_SUB(NOW(), INTERVAL 1 DAY), 3, DATE_SUB(NOW(), INTERVAL 20 HOUR), 'Disetujui, nominal cocok dengan nota'),
(2, 2, DATE_SUB(CURDATE(), INTERVAL 1 DAY), 3050000.00, 150000.00, 13800000.00, 5600000.00, 5, 'Closing harian Kawali', 'pending', 6, NOW(), NULL, NULL, NULL);

-- 9. Seed Sample Audit Log
INSERT INTO `audit_logs` (`user_id`, `branch_id`, `action`, `entity_type`, `entity_id`, `description`) VALUES
(1, 1, 'INSTRUCT_SUPPLIER_PAYMENT', 'supplier_payment_instructions', 1, 'Owner menginstruksikan pembayaran supplier PT Daya Adicipta Motora sebesar Rp 1.000.000 untuk cabang Banjaran'),
(2, 1, 'PAY_SUPPLIER_INSTRUCTION', 'supplier_payment_instructions', 1, 'Kantor Pusat membayarkan instruksi SPI-202612-001 dan memotong Kas Sparepart Banjaran');
