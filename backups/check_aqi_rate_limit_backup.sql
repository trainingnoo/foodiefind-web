CREATE OR REPLACE FUNCTION public.check_api_rate_limit(
p_bucket_key text,
p_max_requests integer,
p_window_seconds integer
)
RETURNS TABLE (
allowed boolean,
retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
v_count integer;
v_started timestamptz;
BEGIN
INSERT INTO public.api_rate_limits (
bucket_key, window_started_at, request_count
)
VALUES (p_bucket_key, now(), 1)
ON CONFLICT (bucket_key)
DO UPDATE SET
request_count = CASE
WHEN api_rate_limits.window_started_at
<= now() - make_interval(secs => p_window_seconds)
THEN 1
ELSE api_rate_limits.request_count + 1
END,
window_started_at = CASE
WHEN api_rate_limits.window_started_at
<= now() - make_interval(secs => p_window_seconds)
THEN now()
ELSE api_rate_limits.window_started_at
END
RETURNING request_count, window_started_at
INTO v_count, v_started;

RETURN QUERY
SELECT
v_count <= p_max_requests,
GREATEST(
0,
CEIL(EXTRACT(EPOCH FROM (
v_started + make_interval(secs => p_window_seconds) - now()
)))::integer
);
END;
$$;

REVOKE ALL ON FUNCTION public.check_api_rate_limit(text, integer, integer)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_api_rate_limit(text, integer, integer)
TO service_role;