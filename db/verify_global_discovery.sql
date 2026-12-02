SELECT COUNT(*) AS active_sources FROM scholarship_sources WHERE is_active=1;
SELECT COUNT(*) AS pending_candidates FROM scholarship_candidates WHERE review_status='pending';
