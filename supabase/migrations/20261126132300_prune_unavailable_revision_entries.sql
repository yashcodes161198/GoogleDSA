CREATE OR REPLACE FUNCTION public.get_revision_session(p_expected_version INTEGER DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user UUID := private.lock_progress_user();
  v_session private.revision_sessions;
  v_current JSONB := '[]';
  v_kept JSONB := '[]';
  v_entries JSONB;
BEGIN
  IF p_expected_version IS NOT NULL AND p_expected_version < 1 THEN
    RAISE EXCEPTION 'Invalid revision session version';
  END IF;
  SELECT * INTO v_session FROM private.revision_sessions WHERE user_id = v_user FOR UPDATE;
  IF FOUND THEN
    -- Pending entries need a solved problem; completed entries retain their checkmark.
    SELECT coalesce(jsonb_agg(saved.entry ORDER BY saved.position), '[]'),
           coalesce(jsonb_agg(saved.entry ORDER BY saved.position) FILTER (WHERE NOT e.completed), '[]')
      INTO v_current, v_kept
      FROM jsonb_array_elements(v_session.entries) WITH ORDINALITY AS saved(entry, position)
      JOIN public.user_problems up ON up.problem_id = (saved.entry->>'id')::uuid AND up.user_id = v_user
      CROSS JOIN LATERAL (
        SELECT up.revision_count > (saved.entry->>'revisionCount')::integer AS completed
      ) e
      WHERE up.status = 'solved' OR e.completed;

    IF p_expected_version IS NULL OR p_expected_version <> v_session.version THEN
      IF v_current <> v_session.entries THEN
        UPDATE private.revision_sessions SET entries = v_current, version = v_session.version + 1
          WHERE user_id = v_user RETURNING * INTO v_session;
      END IF;
      RETURN jsonb_build_object('version', v_session.version, 'entries', v_session.entries);
    END IF;
  END IF;

  WITH candidates AS (
    SELECT p.id, up.revision_count, up.solved_at, up.last_revised_at
    FROM public.user_problems up JOIN public.problems p ON p.id = up.problem_id
    WHERE up.user_id = v_user AND up.status = 'solved'
      AND (up.solved_at IS NULL OR up.solved_at <= now() - interval '48 hours')
      AND (up.last_revised_at IS NULL OR up.last_revised_at <= now() - interval '48 hours')
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_current) e WHERE e->>'id' = p.id::text)
    ORDER BY (coalesce(up.revision_count, 0) = 0) DESC,
      CASE WHEN coalesce(up.revision_count, 0) = 0 THEN up.solved_at ELSE up.last_revised_at END ASC NULLS LAST,
      up.solved_at ASC NULLS LAST, p.id
    LIMIT greatest(0, 10 - jsonb_array_length(v_kept))
  ), entries AS (
    SELECT e AS entry FROM jsonb_array_elements(v_kept) e
    UNION ALL
    SELECT jsonb_build_object('id', id, 'revisionCount', coalesce(revision_count, 0)) FROM candidates
  )
  SELECT coalesce(jsonb_agg(e.entry ORDER BY (coalesce(up.revision_count, 0) = 0) DESC,
    CASE WHEN coalesce(up.revision_count, 0) = 0 THEN up.solved_at ELSE up.last_revised_at END ASC NULLS LAST,
    up.solved_at ASC NULLS LAST, up.problem_id), '[]') INTO v_entries
  FROM entries e LEFT JOIN public.user_problems up ON up.user_id = v_user AND up.problem_id = (e.entry->>'id')::uuid;

  INSERT INTO private.revision_sessions (user_id, version, entries)
    VALUES (v_user, coalesce(v_session.version, 0) + 1, v_entries)
    ON CONFLICT (user_id) DO UPDATE SET version = EXCLUDED.version, entries = EXCLUDED.entries
    RETURNING * INTO v_session;
  RETURN jsonb_build_object('version', v_session.version, 'entries', v_session.entries);
END;
$$;
