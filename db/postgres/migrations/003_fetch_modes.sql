-- Phase 2: platforms whose pages need a real browser to render. Safe to re-run.
UPDATE platforms SET fetch_mode = 'browser' WHERE platform_slug IN ('truemeds', 'apollo247');
