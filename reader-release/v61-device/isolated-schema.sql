-- Optional separate login candidate, not the closeout deployment.
-- Apply only to an isolated synthetic database unless the owner approves separately.
CREATE TABLE ave_reader_device_v61 (
  device_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  credential_tag CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (device_hash),
  INDEX reader_device_expiry (expires_at)
) ENGINE=InnoDB;
