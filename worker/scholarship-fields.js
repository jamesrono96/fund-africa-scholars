// Single definition of which scholarship fields each audience may receive.
//
// Free visitors and free students browse individual opportunities that are both
// published and verified, using only the public-safe fields below. Everything in
// PROTECTED_SCHOLARSHIP_FIELDS is read from the database only for students whose
// Premium entitlement was confirmed by membership.js for the current request, so
// it can never reach a free browser through the API, developer tools or hidden markup.

export const PUBLIC_SCHOLARSHIP_FIELDS = Object.freeze([
  "id", "title", "destination_country", "study_levels", "subject_areas",
  "funding_type", "eligibility_summary", "application_deadline"
]);

export const PROTECTED_SCHOLARSHIP_FIELDS = Object.freeze([
  "provider", "funding_details", "official_url", "source_checked_at"
]);

export const PUBLIC_SCHOLARSHIP_COLUMNS = PUBLIC_SCHOLARSHIP_FIELDS.join(", ");

// Free audiences only ever see opportunities that passed verification.
export const PUBLIC_SCHOLARSHIP_FILTER = "publication_status = 'published' AND verification_status = 'verified'";

export function availabilityStatus(deadline, now = new Date()) {
  if (typeof deadline !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(deadline)) return "deadline_not_listed";
  return deadline.slice(0, 10) >= now.toISOString().slice(0, 10) ? "open" : "closed";
}

// Allow-list projection: even if a query ever selected more columns, only public-safe
// fields leave the server for a free audience.
export function publicScholarship(row, now = new Date()) {
  const output = {};
  for (const field of PUBLIC_SCHOLARSHIP_FIELDS) output[field] = row[field] ?? null;
  output.availability = availabilityStatus(row.application_deadline, now);
  output.verification_status = "verified";
  return output;
}
