-- Move the legacy anniversary into the private dates collection without losing its source.
INSERT INTO access_settings (key,value_json,revision,updated_by,updated_at)
SELECT 'room.dates',json_object('items',json_array(json_object(
  'id','legacy-anniversary','kind','anniversary','repeat','annual',
  'name',json_extract(value_json,'$.name'),
  'month',json_extract(value_json,'$.month'),'day',json_extract(value_json,'$.day')))),
  'dates-v2-' || revision,updated_by,updated_at
FROM access_settings WHERE key='anniversary' AND json_type(value_json)='object'
ON CONFLICT(key) DO UPDATE SET
  value_json=json_insert(access_settings.value_json,'$.items[#]',
    json_extract(excluded.value_json,'$.items[0]')),
  revision=excluded.revision
WHERE NOT EXISTS (
  SELECT 1 FROM json_each(access_settings.value_json,'$.items')
  WHERE json_extract(value,'$.id')='legacy-anniversary'
);
