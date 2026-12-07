-- Run with writes stopped. Keep the original anniversary as a historical archive.
INSERT INTO access_settings (key,value_json,revision,updated_by,updated_at)
SELECT 'room.dates',jsonb_build_object('items',jsonb_build_array(jsonb_build_object(
  'id','legacy-anniversary','kind','anniversary','repeat','annual',
  'name',value_json::jsonb->'name',
  'month',value_json::jsonb->'month','day',value_json::jsonb->'day')))::text,
  'dates-v2-' || revision,updated_by,updated_at
FROM access_settings WHERE key='anniversary' AND jsonb_typeof(value_json::jsonb)='object'
ON CONFLICT(key) DO UPDATE SET
  value_json=jsonb_set(access_settings.value_json::jsonb,'{items}',
    (access_settings.value_json::jsonb->'items') ||
    (excluded.value_json::jsonb->'items'))::text,
  revision=excluded.revision
WHERE NOT EXISTS (
  SELECT 1 FROM jsonb_array_elements(access_settings.value_json::jsonb->'items') AS item
  WHERE item->>'id'='legacy-anniversary'
);
