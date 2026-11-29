CREATE DATABASE IF NOT EXISTS cricket_turf
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cricket_turf;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(24) NULL,
  password_hash CHAR(128) NOT NULL,
  password_salt CHAR(32) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS turfs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  city VARCHAR(80) NOT NULL,
  area VARCHAR(100) NOT NULL,
  address VARCHAR(255) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  price_per_hour DECIMAL(10, 2) NOT NULL,
  rating DECIMAL(2, 1) NOT NULL DEFAULT 0,
  review_count INT UNSIGNED NOT NULL DEFAULT 0,
  image_url VARCHAR(1000) NOT NULL DEFAULT '',
  amenities JSON NOT NULL,
  surface VARCHAR(80) NOT NULL DEFAULT 'Artificial turf',
  capacity SMALLINT UNSIGNED NOT NULL DEFAULT 14,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_turfs_city_active (city, is_active)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  turf_id BIGINT UNSIGNED NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('pending_payment', 'confirmed', 'cancelled') NOT NULL DEFAULT 'pending_payment',
  payment_status ENUM('pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
  expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bookings_turf_date (turf_id, booking_date, status, start_time, end_time),
  KEY idx_bookings_user (user_id, booking_date),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_bookings_turf FOREIGN KEY (turf_id) REFERENCES turfs(id)
) ENGINE=InnoDB;

INSERT INTO turfs (name, city, area, address, description, price_per_hour, rating, review_count, image_url, amenities, surface, capacity)
SELECT 'The Boundary Club', 'Bengaluru', 'Koramangala', '80 Feet Road, Koramangala, Bengaluru',
  'Book a well-equipped cricket ground for your team. Choose a date, reserve the hours you need, and pay at the venue.', 1800, 4.9, 128,
  'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1400&q=85',
  JSON_ARRAY('Floodlights', 'Pro nets', 'Changing room', 'Parking'), 'Premium natural grass', 16
WHERE NOT EXISTS (SELECT 1 FROM turfs WHERE name = 'The Boundary Club' AND city = 'Bengaluru');
