CREATE FUNCTION public.master_cv_admin_user_insights()
RETURNS TABLE (
  "madeCv" bigint, "main" bigint, "main30" bigint, "copies" bigint, "copies30" bigint,
  "letters" bigint, "letters30" bigint, "applications" bigint, "applications30" bigint,
  "arabicCv" bigint, "englishCv" bigint, "aiCompleted" bigint, "aiFailed" bigint,
  "aiRejected" bigint, "aiUsers" bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  cutoff timestamptz := now() - interval '720 hours';
  owner_id text;
  caller_scope text := current_setting('app.user_id', true);
  app_total bigint;
  app_recent bigint;
BEGIN
  SELECT count(DISTINCT u.id) FILTER (WHERE u.email_verified),
    count(*) FILTER (WHERE r.variant_kind = 'base'),
    count(*) FILTER (WHERE r.variant_kind = 'base' AND r.created_at >= cutoff),
    count(*) FILTER (WHERE r.variant_kind IN ('job', 'language')),
    count(*) FILTER (WHERE r.variant_kind IN ('job', 'language') AND r.created_at >= cutoff),
    count(*) FILTER (WHERE r.data #>> '{metadata,page,locale}' = 'ar-SA'),
    count(*) FILTER (WHERE r.data #>> '{metadata,page,locale}' = 'en-US')
  INTO "madeCv", "main", "main30", "copies", "copies30", "arabicCv", "englishCv"
  FROM public.resume r JOIN public."user" u ON u.id = r.user_id
  WHERE NOT u.is_anonymous AND r.trashed_at IS NULL;

  SELECT count(*), count(*) FILTER (WHERE l.created_at >= cutoff)
  INTO "letters", "letters30"
  FROM public.cover_letter l JOIN public."user" u ON u.id = l.user_id
  WHERE NOT u.is_anonymous AND l.trashed_at IS NULL;

  -- Applications have only an owner policy. Save and restore the caller's transaction-local scope.
  "applications" := 0;
  "applications30" := 0;
  FOR owner_id IN SELECT u.id FROM public."user" u WHERE NOT u.is_anonymous LOOP
    PERFORM set_config('app.user_id', owner_id, true);
    SELECT count(*), count(*) FILTER (WHERE a.created_at >= cutoff) INTO app_total, app_recent
    FROM public.application a WHERE a.user_id = owner_id;
    "applications" := "applications" + app_total;
    "applications30" := "applications30" + app_recent;
  END LOOP;
  PERFORM set_config('app.user_id', coalesce(caller_scope, ''), true);

  SELECT count(*) FILTER (WHERE o.state = 'succeeded'),
    count(*) FILTER (WHERE o.state = 'failed' AND o.failure_code IS DISTINCT FROM 'AI_VERIFICATION_FAILED'
      AND o.failure_code IS DISTINCT FROM 'AI_REVIEW_INVALID'),
    count(*) FILTER (WHERE o.state = 'failed' AND o.failure_code IN ('AI_VERIFICATION_FAILED', 'AI_REVIEW_INVALID')),
    count(DISTINCT o.user_id) FILTER (WHERE o.execution_started_at IS NOT NULL OR o.delivered_at IS NOT NULL
      OR o.failure_code IN ('AI_VERIFICATION_FAILED', 'AI_REVIEW_INVALID'))
  INTO "aiCompleted", "aiFailed", "aiRejected", "aiUsers"
  FROM public.ai_operation o JOIN public."user" u ON u.id = o.user_id
  WHERE NOT u.is_anonymous AND o.created_at >= cutoff;
  RETURN NEXT;
END
$function$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.master_cv_admin_user_insights() FROM PUBLIC;
--> statement-breakpoint
-- The existing direct queue grant identifies provisioned runtime roles on upgrade.
DO $migration$
DECLARE runtime_role name;
BEGIN
  FOR runtime_role IN
    SELECT r.rolname FROM pg_catalog.pg_proc p
      CROSS JOIN LATERAL pg_catalog.aclexplode(p.proacl) acl
      JOIN pg_catalog.pg_roles r ON r.oid = acl.grantee
    WHERE p.oid = 'public.master_cv_queue_owners()'::regprocedure
      AND acl.privilege_type = 'EXECUTE' AND acl.grantee <> p.proowner
      AND NOT r.rolsuper AND NOT r.rolbypassrls
      AND NOT pg_catalog.pg_has_role(r.oid, p.proowner, 'MEMBER')
  LOOP
    EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION public.master_cv_admin_user_insights() TO %I', runtime_role);
  END LOOP;
END
$migration$;
