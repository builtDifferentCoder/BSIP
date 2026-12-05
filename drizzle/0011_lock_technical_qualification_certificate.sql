CREATE OR REPLACE FUNCTION "is_locked_application_document_path"(field_path text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT EXISTS (
    SELECT 1
    FROM unnest(ARRAY[
      'personal.photo',
      'technical.certificate', 'technical.licences', 'technical.pcaa', 'driving.front', 'driving.back'
    ]) AS locked(prefix)
    CROSS JOIN (SELECT regexp_replace(field_path, '\[([0-9]+)\]', '.\1', 'g') AS path) AS normalized
    WHERE path = prefix OR starts_with(path, prefix || '.')
  );
$$;
