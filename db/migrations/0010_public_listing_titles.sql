-- Keep the full scholarship title private; expose only a separately reviewed public title.
ALTER TABLE scholarships
ADD COLUMN public_title TEXT NOT NULL DEFAULT 'Scholarship opportunity';
