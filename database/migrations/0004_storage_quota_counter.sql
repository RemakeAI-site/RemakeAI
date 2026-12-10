-- Derived, not backed up: previous quota semantics include trash until it is
-- actually purged, plus in-flight originals and previews.
CREATE TABLE studio_storage_quota (
  id INTEGER PRIMARY KEY CHECK(id=1),
  used_bytes INTEGER NOT NULL CHECK(used_bytes>=0)
);
INSERT INTO studio_storage_quota(id,used_bytes)
SELECT 1,
  COALESCE((SELECT SUM(file_size+preview_size) FROM media_assets),0) +
  COALESCE((SELECT SUM(file_size) FROM upload_sessions WHERE status!='done'),0) +
  COALESCE((SELECT SUM(size) FROM preview_uploads),0);

CREATE TRIGGER quota_asset_insert AFTER INSERT ON media_assets BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes+NEW.file_size+NEW.preview_size WHERE id=1;
END;
CREATE TRIGGER quota_asset_update AFTER UPDATE OF file_size,preview_size ON media_assets
WHEN OLD.file_size+OLD.preview_size != NEW.file_size+NEW.preview_size BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes+NEW.file_size+NEW.preview_size-OLD.file_size-OLD.preview_size WHERE id=1;
END;
CREATE TRIGGER quota_asset_delete AFTER DELETE ON media_assets BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes-OLD.file_size-OLD.preview_size WHERE id=1;
END;

CREATE TRIGGER quota_upload_insert AFTER INSERT ON upload_sessions
WHEN NEW.status!='done' BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes+NEW.file_size WHERE id=1;
END;
CREATE TRIGGER quota_upload_update AFTER UPDATE OF file_size,status ON upload_sessions
WHEN CASE WHEN OLD.status='done' THEN 0 ELSE OLD.file_size END != CASE WHEN NEW.status='done' THEN 0 ELSE NEW.file_size END BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes
    +CASE WHEN NEW.status='done' THEN 0 ELSE NEW.file_size END
    -CASE WHEN OLD.status='done' THEN 0 ELSE OLD.file_size END WHERE id=1;
END;
CREATE TRIGGER quota_upload_delete AFTER DELETE ON upload_sessions
WHEN OLD.status!='done' BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes-OLD.file_size WHERE id=1;
END;

CREATE TRIGGER quota_preview_insert AFTER INSERT ON preview_uploads BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes+NEW.size WHERE id=1;
END;
CREATE TRIGGER quota_preview_update AFTER UPDATE OF size ON preview_uploads
WHEN OLD.size!=NEW.size BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes+NEW.size-OLD.size WHERE id=1;
END;
CREATE TRIGGER quota_preview_delete AFTER DELETE ON preview_uploads BEGIN
  UPDATE studio_storage_quota SET used_bytes=used_bytes-OLD.size WHERE id=1;
END;
