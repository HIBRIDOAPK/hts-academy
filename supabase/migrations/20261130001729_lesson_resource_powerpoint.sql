-- Add presentation formats without changing the bucket's privacy, size limit,
-- or any other allowed types. A NULL allowlist already allows every type.
UPDATE storage.buckets
SET allowed_mime_types = array_remove(array_remove(allowed_mime_types,
  'application/vnd.ms-powerpoint'),
  'application/vnd.openxmlformats-officedocument.presentationml.presentation') || ARRAY[
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
]::text[]
WHERE id = 'lesson-resources'
  AND allowed_mime_types IS NOT NULL
  AND NOT allowed_mime_types @> ARRAY[
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]::text[];
