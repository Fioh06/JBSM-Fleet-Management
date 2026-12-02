-- Jalankan hanya pada database jbsm_fleet_test.
CREATE TABLE IF NOT EXISTS vehicle_checklists (
 id BIGSERIAL PRIMARY KEY, driver_id VARCHAR(80), truck VARCHAR(80) NOT NULL, km DOUBLE PRECISION,
 tires VARCHAR(30) NOT NULL DEFAULT 'baik', brakes VARCHAR(30) NOT NULL DEFAULT 'baik', lights VARCHAR(30) NOT NULL DEFAULT 'baik',
 horn VARCHAR(30) NOT NULL DEFAULT 'baik', oil VARCHAR(30) NOT NULL DEFAULT 'baik', coolant VARCHAR(30) NOT NULL DEFAULT 'baik',
 leaks VARCHAR(30) NOT NULL DEFAULT 'baik', cabin VARCHAR(30) NOT NULL DEFAULT 'baik', notes TEXT, p2h_items JSONB,
 unit_no VARCHAR(80), model VARCHAR(120), project_name VARCHAR(120), location_pit VARCHAR(120), shift_name VARCHAR(30),
 foreman_name VARCHAR(120), documents JSONB, operator_findings TEXT, operation_allowed BOOLEAN, mechanic_recommendation TEXT,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS suggestions (
 id BIGSERIAL PRIMARY KEY, user_name VARCHAR(120), suggestion TEXT, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
