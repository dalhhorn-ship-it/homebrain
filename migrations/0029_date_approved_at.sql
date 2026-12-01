-- HC-53: moment a Date was approved by the BSO/school (via mail or the manual button). NULL = not approved. Additive: old code keeps running.
ALTER TABLE dates ADD COLUMN approved_at TEXT;
