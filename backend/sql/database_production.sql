-- ============================================================================
-- HELMI MOTOR FINANCIAL MANAGEMENT SYSTEM (HMFS)
-- Database Schema & Production Seed Data (MySQL - Tanpa Data Dummy Transaksi)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `helmi_motor_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `helmi_motor_db`;

SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Table: branches (Cabang Bengkel & Wadah Kantor Pusat)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `branches`;
CREATE TABLE `branches` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(20) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `address` TEXT NULL,
  `phone` VARCHAR(30) NULL,
  `is_head_office` TINYINT(1) NOT NULL DEFAULT 0,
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
-- 3. Table: accounts (Kas Sparepart, Kas Laba, & Kas Jasa per Cabang/Pusat)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `accounts`;
CREATE TABLE `accounts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `branch_id` INT UNSIGNED NOT NULL,
  `account_type` ENUM('sparepart', 'laba', 'jasa') NOT NULL,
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
  `account_type` ENUM('sparepart', 'laba', 'jasa') NOT NULL,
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
-- 9. Table: head_office_transfers (Setoran / Pemindahan Kas Cabang ke Kantor Pusat)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `head_office_transfers`;
CREATE TABLE `head_office_transfers` (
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
-- 10. Table: daily_closings (Pengajuan & Persetujuan Closing Harian)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `daily_closings`;
CREATE TABLE `daily_closings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `branch_id` INT UNSIGNED NOT NULL,
  `closing_date` DATE NOT NULL,
  `total_in` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_out` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `sparepart_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `laba_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `jasa_balance` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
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
-- 11. Table: audit_logs (Jejak Pemeriksaan Aktivitas Pengguna)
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
-- SEED DATA (PRODUCTION)
-- ============================================================================

-- 1. Seed 5 Cabang + 1 Wadah Kantor Pusat
INSERT INTO `branches` (`id`, `code`, `name`, `address`, `phone`, `is_head_office`, `is_active`) VALUES
(1, 'BJN', 'Banjaran', 'Jl. Raya Banjaran No. 12, Majalengka', '0812-2001-0001', 0, 1),
(2, 'KWL', 'Kawali', 'Jl. Raya Kawali No. 45, Ciamis', '0812-2001-0002', 0, 1),
(3, 'CKJ', 'Cikijing', 'Jl. Raya Cikijing No. 88, Majalengka', '0812-2001-0003', 0, 1),
(4, 'MJL', 'Majalengka', 'Jl. KH. Abdul Halim No. 105, Majalengka', '0812-2001-0004', 0, 1),
(5, 'MJA', 'Maja', 'Jl. Raya Maja Selatan No. 23, Majalengka', '0812-2001-0005', 0, 1),
(6, 'PUSAT', 'Kantor Pusat', 'Wadah Pengumpulan Kas Cabang & Pembelian Supplier Luar', '-', 1, 1);

-- 2. Seed Users (Default password awal: password123 - segera ubah setelah login)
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

-- 3. Seed Accounts (3 Rekening Terpisah: Kas Sparepart, Kas Laba, Kas Jasa per Cabang & Kantor Pusat)
INSERT INTO `accounts` (`id`, `branch_id`, `account_type`, `name`, `initial_balance`, `current_balance`) VALUES
(1, 1, 'sparepart', 'Kas Sparepart - Banjaran', 0.00, 0.00),
(2, 1, 'laba', 'Kas Laba - Banjaran', 0.00, 0.00),
(3, 1, 'jasa', 'Kas Jasa - Banjaran', 0.00, 0.00),
(4, 2, 'sparepart', 'Kas Sparepart - Kawali', 0.00, 0.00),
(5, 2, 'laba', 'Kas Laba - Kawali', 0.00, 0.00),
(6, 2, 'jasa', 'Kas Jasa - Kawali', 0.00, 0.00),
(7, 3, 'sparepart', 'Kas Sparepart - Cikijing', 0.00, 0.00),
(8, 3, 'laba', 'Kas Laba - Cikijing', 0.00, 0.00),
(9, 3, 'jasa', 'Kas Jasa - Cikijing', 0.00, 0.00),
(10, 4, 'sparepart', 'Kas Sparepart - Majalengka', 0.00, 0.00),
(11, 4, 'laba', 'Kas Laba - Majalengka', 0.00, 0.00),
(12, 4, 'jasa', 'Kas Jasa - Majalengka', 0.00, 0.00),
(13, 5, 'sparepart', 'Kas Sparepart - Maja', 0.00, 0.00),
(14, 5, 'laba', 'Kas Laba - Maja', 0.00, 0.00),
(15, 5, 'jasa', 'Kas Jasa - Maja', 0.00, 0.00),
(16, 6, 'sparepart', 'Kas Sparepart - Kantor Pusat', 0.00, 0.00),
(17, 6, 'laba', 'Kas Laba - Kantor Pusat', 0.00, 0.00),
(18, 6, 'jasa', 'Kas Jasa - Kantor Pusat', 0.00, 0.00);

-- 4. Seed Categories (Sesuai PRD & Revisi Helmi Motor)
INSERT INTO `categories` (`id`, `code`, `name`, `type`, `account_type`, `description`, `is_active`) VALUES
(1, 'M01', 'Uang kas sparepart', 'in', 'sparepart', 'Penerimaan penjualan sparepart / kas sparepart', 1),
(2, 'M02', 'Uang laba sparepart', 'in', 'laba', 'Bagian laba yang dipisahkan dari kas sparepart', 1),
(3, 'M03', 'Uang jasa ringan', 'in', 'jasa', 'Rincian pendapatan jasa servis ringan', 1),
(4, 'M04', 'Uang jasa KPB', 'in', 'jasa', 'Rincian pendapatan jasa KPB (Kartu Perawatan Berkala)', 1),
(5, 'M05', 'Uang jasa reguler', 'in', 'jasa', 'Pendapatan jasa reguler / selain ringan & KPB', 1),
(6, 'K01', 'Pembayaran pembelian sparepart', 'out', 'sparepart', 'Pembelian stok sparepart dari pemasok (instruksi Owner, dibayar Kantor Pusat)', 1),
(7, 'K02', 'Operasional bengkel', 'out', 'jasa', 'Gaji, listrik, air, ATK, konsumsi, perawatan alat, dan biaya lainnya', 1);

-- Catatan Production: Tidak ada data dummy transaksi, supplier, transfer, closing, atau audit log.
-- Segera ubah password akun default melalui menu Manajemen Pengguna setelah deploy.
