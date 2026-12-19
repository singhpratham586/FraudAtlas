BEGIN;
CREATE ROLE atlas_api NOLOGIN;
CREATE SCHEMA atlas;
REVOKE ALL ON SCHEMA atlas FROM PUBLIC;
GRANT USAGE ON SCHEMA atlas TO atlas_api;
ALTER ROLE atlas_api SET search_path TO atlas, pg_catalog;
SET LOCAL search_path TO atlas, pg_catalog;
CREATE TABLE transactions (
	id VARCHAR(64) NOT NULL, 
	timestamp TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	sender_id VARCHAR(64) NOT NULL, 
	sender_name VARCHAR(128) NOT NULL, 
	receiver_id VARCHAR(64) NOT NULL, 
	receiver_name VARCHAR(128) NOT NULL, 
	receiver_type VARCHAR(32) NOT NULL, 
	merchant_category VARCHAR(64) NOT NULL, 
	amount FLOAT NOT NULL, 
	currency VARCHAR(8) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	device_id VARCHAR(64) NOT NULL, 
	device_type VARCHAR(32) NOT NULL, 
	ip_address VARCHAR(64) NOT NULL, 
	location_city VARCHAR(64) NOT NULL, 
	channel VARCHAR(32) NOT NULL, 
	is_device_changed BOOLEAN NOT NULL, 
	is_location_changed BOOLEAN NOT NULL, 
	time_since_last_txn_sec FLOAT NOT NULL, 
	rolling_count_1h INTEGER NOT NULL, 
	rolling_amount_1h FLOAT NOT NULL, 
	rolling_count_24h INTEGER NOT NULL, 
	rolling_amount_24h FLOAT NOT NULL, 
	user_historical_mean FLOAT NOT NULL, 
	user_historical_std FLOAT NOT NULL, 
	amount_to_mean_ratio FLOAT NOT NULL, 
	is_fraud_simulated BOOLEAN NOT NULL, 
	fraud_scenario_tag VARCHAR(64) NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (amount > 0)
);
CREATE INDEX ix_transactions_is_fraud_simulated ON transactions (is_fraud_simulated);
CREATE INDEX ix_transactions_timestamp ON transactions (timestamp);
CREATE INDEX ix_transactions_id ON transactions (id);
CREATE INDEX ix_transactions_receiver_id ON transactions (receiver_id);
CREATE INDEX ix_transactions_amount ON transactions (amount);
CREATE INDEX ix_transactions_sender_id ON transactions (sender_id);
CREATE INDEX ix_transactions_merchant_category ON transactions (merchant_category);
CREATE TABLE dataset_metadata (
	id SERIAL NOT NULL, 
	version VARCHAR(32) NOT NULL, 
	total_records INTEGER NOT NULL, 
	fraud_count INTEGER NOT NULL, 
	fraud_rate FLOAT NOT NULL, 
	date_start TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	date_end TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	random_seed INTEGER NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);
CREATE TABLE users (
	id SERIAL NOT NULL, 
	email VARCHAR(254), 
	password_hash VARCHAR(256), 
	full_name VARCHAR(72) NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (email)
);
CREATE TABLE rate_windows (
	key VARCHAR(64) NOT NULL, 
	hits INTEGER NOT NULL, 
	minute INTEGER NOT NULL, 
	PRIMARY KEY (key)
);
CREATE INDEX ix_rate_windows_minute ON rate_windows (minute);
CREATE TABLE audit_events (
	id SERIAL NOT NULL, 
	transaction_id VARCHAR(64) NOT NULL, 
	action VARCHAR(64) NOT NULL, 
	previous_status VARCHAR(32), 
	new_status VARCHAR(32), 
	analyst_id VARCHAR(64) NOT NULL, 
	analyst_name VARCHAR(128), 
	details TEXT, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_audit_events_transaction_id ON audit_events (transaction_id);
CREATE TABLE detection_results (
	id SERIAL NOT NULL, 
	transaction_id VARCHAR(64) NOT NULL, 
	iqr_flag BOOLEAN NOT NULL, 
	iqr_score FLOAT NOT NULL, 
	iqr_reason VARCHAR(256) NOT NULL, 
	iforest_flag BOOLEAN NOT NULL, 
	iforest_score FLOAT NOT NULL, 
	iforest_reason VARCHAR(256) NOT NULL, 
	timeseries_flag BOOLEAN NOT NULL, 
	timeseries_score FLOAT NOT NULL, 
	timeseries_reason VARCHAR(256) NOT NULL, 
	ensemble_risk_score FLOAT NOT NULL, 
	risk_level VARCHAR(32) NOT NULL, 
	detection_signals TEXT NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CHECK (ensemble_risk_score BETWEEN 0 AND 100), 
	FOREIGN KEY(transaction_id) REFERENCES transactions (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ix_detection_results_transaction_id ON detection_results (transaction_id);
CREATE INDEX ix_detection_results_ensemble_risk_score ON detection_results (ensemble_risk_score);
CREATE INDEX ix_detection_results_risk_level ON detection_results (risk_level);
CREATE TABLE investigations (
	id SERIAL NOT NULL, 
	transaction_id VARCHAR(64) NOT NULL, 
	review_status VARCHAR(32) NOT NULL, 
	analyst_notes TEXT, 
	analyst_id VARCHAR(64) NOT NULL, 
	escalation_reason VARCHAR(256), 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (transaction_id, analyst_id), 
	CHECK (review_status IN ('New','Under Review','Reviewed','Escalated','Closed')), 
	FOREIGN KEY(transaction_id) REFERENCES transactions (id) ON DELETE CASCADE
);
CREATE INDEX ix_investigations_review_status ON investigations (review_status);
CREATE INDEX ix_investigations_transaction_id ON investigations (transaction_id);
CREATE INDEX ix_investigations_analyst_id ON investigations (analyst_id);
CREATE TABLE sessions (
	digest VARCHAR(64) NOT NULL, 
	user_id INTEGER NOT NULL, 
	expires TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (digest), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_sessions_user_id ON sessions (user_id);
CREATE INDEX ix_sessions_expires ON sessions (expires);
CREATE TABLE reports (
	owner INTEGER NOT NULL, 
	result TEXT NOT NULL, 
	PRIMARY KEY (owner), 
	FOREIGN KEY(owner) REFERENCES users (id)
);
CREATE FUNCTION atlas_round(double precision, integer) RETURNS numeric
LANGUAGE SQL IMMUTABLE STRICT SET search_path = pg_catalog AS 'SELECT round($1::numeric,$2)';
REVOKE ALL ON FUNCTION atlas_round(double precision,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas_round(double precision,integer) TO atlas_api;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA atlas TO atlas_api;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON audit_events TO atlas_api;
CREATE POLICY api_only ON audit_events FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE dataset_metadata ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON dataset_metadata TO atlas_api;
CREATE POLICY api_only ON dataset_metadata FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE rate_windows ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE, UPDATE ON rate_windows TO atlas_api;
CREATE POLICY api_only ON rate_windows FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON transactions TO atlas_api;
CREATE POLICY api_only ON transactions FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON users TO atlas_api;
CREATE POLICY api_only ON users FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE detection_results ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON detection_results TO atlas_api;
CREATE POLICY api_only ON detection_results FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE investigations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON investigations TO atlas_api;
CREATE POLICY api_only ON investigations FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON reports TO atlas_api;
CREATE POLICY api_only ON reports FOR ALL TO atlas_api USING (true) WITH CHECK (true);
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON sessions TO atlas_api;
CREATE POLICY api_only ON sessions FOR ALL TO atlas_api USING (true) WITH CHECK (true);
COMMIT;
