CREATE DATABASE IF NOT EXISTS `mon_agenda`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `mon_agenda`;

CREATE TABLE IF NOT EXISTS `tasks` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `scheduled_date` DATE DEFAULT NULL,
  `start_time` TIME DEFAULT NULL,
  `end_time` TIME DEFAULT NULL,
  `is_done` TINYINT(1) NOT NULL DEFAULT 0,
  `priority` ENUM('low', 'normal', 'high') NOT NULL DEFAULT 'normal',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_date_done` (`scheduled_date`, `is_done`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `token` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `tasks` (`title`, `scheduled_date`, `start_time`, `end_time`, `priority`) VALUES
('Tester la synchronisation Overlay PC <-> Mobile', CURDATE(), '14:00:00', '15:00:00', 'high'),
('Préparer la présentation du projet pour le BTS', CURDATE(), NULL, NULL, 'normal');