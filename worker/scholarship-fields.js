// Public scholarship cards use a separate title that administrators must write
// without naming the school/provider. The original title and provider stay protected.
export const PUBLIC_SCHOLARSHIP_FIELDS = Object.freeze([
  "id", "title", "destination_country", "study_levels", "subject_areas",
  "funding_type", "eligibility_summary", "application_deadline"
]);

export const PROTECTED_SCHOLARSHIP_FIELDS = Object.freeze([
  "provider", "funding_details", "official_url", "source_checked_at"
]);

// The database column is public_title; the API preserves the existing "title" key.
export const PUBLIC_SCHOLARSHIP_COLUMNS = [
  "id", "public_title", "destination_country", "study_levels", "subject_areas",
  "funding_type", "eligibility_summary", "application_deadline"
].join(", ");

export const PUBLIC_SCHOLARSHIP_FILTER = "publication_status = 'published' AND verification_status = 'verified'";

export function availabilityStatus(deadline, now = new Date()) {
  if (typeof deadline !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(deadline)) return "deadline_not_listed";
  return deadline.slice(0, 10) >= now.toISOString().slice(0, 10) ? "open" : "closed";
}

export function publicScholarship(row, now = new Date()) {
  const output = {
    id: row.id,
    title: typeof row.public_title === "string" && row.public_title.trim()
      ? row.public_title.trim()
      : "Scholarship opportunity"
  };
  for (const field of PUBLIC_SCHOLARSHIP_FIELDS) {
    if (field !== "id" && field !== "title") output[field] = row[field] ?? null;
  }
  output.availability = availabilityStatus(row.application_deadline, now);
  output.verification_status = "verified";
  return output;
}
