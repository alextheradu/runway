INSERT INTO categories (tracker_id, name, sort_order)
SELECT DISTINCT c.tracker_id, 'Shop',
  coalesce((SELECT max(b.sort_order) + 1 FROM categories b WHERE b.tracker_id = c.tracker_id), 0)
FROM commitments c
WHERE c.kind = 'shop' AND c.created_by_email = 'api' AND c.external_id IS NOT NULL AND c.category_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM categories b WHERE b.tracker_id = c.tracker_id AND lower(trim(b.name)) = 'shop'
  );
--> statement-breakpoint
UPDATE commitments c
SET category_id = (
  SELECT b.id FROM categories b
  WHERE b.tracker_id = c.tracker_id AND lower(trim(b.name)) = 'shop'
  ORDER BY b.sort_order, b.id LIMIT 1
)
WHERE c.kind = 'shop' AND c.created_by_email = 'api' AND c.external_id IS NOT NULL AND c.category_id IS NULL;
