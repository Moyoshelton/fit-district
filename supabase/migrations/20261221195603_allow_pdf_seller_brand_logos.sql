-- Allow PDF brand marks in the existing public seller-media bucket.
-- Keep the existing image formats and current 8 MB size limit unchanged.
update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct mime_type order by mime_type)
  from unnest(coalesce(allowed_mime_types, array[]::text[]) || array['application/pdf']::text[]) as mime_type
)
where id = 'seller-media';
