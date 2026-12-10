// Aggregate each publication/idea once in its directly linked category.
// The recursive closure now joins compact grouped rows, not all posts.
export const categoryCountsSql = `WITH RECURSIVE closure(root_id, category_id) AS (
  SELECT id, id FROM categories WHERE deleted_at IS NULL
  UNION
  SELECT closure.root_id, child.id FROM closure
    JOIN categories AS child ON child.parent_id=closure.category_id WHERE child.deleted_at IS NULL
), publication_counts AS (
  SELECT category_id, count(*) AS total_count,
    count(*) FILTER (WHERE status_id='ready' AND published_at IS NULL) AS ready_count,
    count(*) FILTER (WHERE status_id='published' OR published_at IS NOT NULL) AS published_count
  FROM publications WHERE deleted_at IS NULL AND category_id IS NOT NULL GROUP BY category_id
), idea_counts AS (
  SELECT category_id, count(*) AS idea_count
  FROM ideas WHERE deleted_at IS NULL AND category_id IS NOT NULL GROUP BY category_id
)
SELECT closure.root_id AS id,coalesce(sum(p.ready_count),0) AS ready_count,
  coalesce(sum(p.total_count),0) AS total_count,coalesce(sum(p.published_count),0) AS published_count,
  coalesce(sum(i.idea_count),0) AS idea_count
FROM closure
LEFT JOIN publication_counts p ON p.category_id=closure.category_id
LEFT JOIN idea_counts i ON i.category_id=closure.category_id GROUP BY closure.root_id`;
