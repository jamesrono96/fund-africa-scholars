-- Initial owner-review queue populated from official university pages checked on 2026-12-02.
-- These are private candidates only. Nothing is inserted into the public scholarships table.
-- Re-running this migration is safe because source IDs and normalized candidate URLs are stable.

INSERT OR IGNORE INTO scholarship_sources
  (id,name,official_domain,source_url,source_type,country,check_frequency_days,notes,is_active)
VALUES
  ('fas-src-stirling','University of Stirling Scholarships','stir.ac.uk','https://www.stir.ac.uk/scholarships/general/undergraduate/undergraduate-africa-scholarship/','university','United Kingdom',14,'Official Undergraduate Africa Scholarship page; initial source added for automated discovery.',1),
  ('fas-src-dundee','University of Dundee Scholarships','dundee.ac.uk','https://www.dundee.ac.uk/scholarships/undergraduate-africa','university','United Kingdom',14,'Official Africa undergraduate scholarship index; includes award-specific 2027 pages.',1),
  ('fas-src-leeds','University of Leeds Scholarships','leeds.ac.uk','https://www.leeds.ac.uk/scholarship/15/undergraduate-international-excellence-scholarships-2027','university','United Kingdom',14,'Official 2027 undergraduate international excellence scholarship page.',1),
  ('fas-src-essex','University of Essex Scholarships','essex.ac.uk','https://www.essex.ac.uk/scholarships/international-undergraduate-scholarship','university','United Kingdom',14,'Official 2027-28 international undergraduate scholarship page.',1);

INSERT OR IGNORE INTO scholarship_candidates
  (id,source_id,title,provider,destination_country,official_url,normalized_url,content_fingerprint,summary,application_deadline,extracted_data_json,review_status)
VALUES
  (
    'fas-cand-stirling-africa-2027','fas-src-stirling','Undergraduate Africa Scholarship (2027 entry)','University of Stirling','United Kingdom',
    'https://www.stir.ac.uk/scholarships/general/undergraduate/undergraduate-africa-scholarship/',
    'https://www.stir.ac.uk/scholarships/general/undergraduate/undergraduate-africa-scholarship',
    'fas-seed-stirling-africa-2027',
    '2027 undergraduate award for international students living in Africa at application. £5,000 per year (£20,000 over four years) as a tuition-fee reduction. Eligible starts include January 2027, September 2027 and January 2028. Automatic consideration after an eligible offer; no separate scholarship application. No separate scholarship closing date is stated on the official summary page. Not fully funded.',
    NULL,
    '{"research_checked_at":"2026-12-02","discovery_method":"official_page_research_seed","requires_human_verification":true,"funding_type_suggestion":"tuition_only","structured_suggestions":{"funding":[{"value":"£5,000 per year; £20,000 over four years as a reduction to annual fees","evidence":"offers eligible students £5,000 per year (£20,000 over four years) towards the payment of annual fees","confidence":"high"}],"study_levels":[{"value":"Undergraduate","evidence":"Level Undergraduate","confidence":"high"}],"eligibility":[{"value":"International fee status and living in Africa at the point of application; eligible full-time undergraduate course and offer required","evidence":"You must be classed as an International student for tuition fee purposes. You must be living in Africa at the point of application.","confidence":"high"}],"deadlines":[]}}',
    'pending'
  ),
  (
    'fas-cand-dundee-africa-jan2027','fas-src-dundee','Vice Chancellor''s Africa Undergraduate Scholarship (January 2027)','University of Dundee','United Kingdom',
    'https://www.dundee.ac.uk/scholarships/vice-chancellors-africa-undergraduate-scholarship-january-2027',
    'https://www.dundee.ac.uk/scholarships/vice-chancellors-africa-undergraduate-scholarship-january-2027',
    'fas-seed-dundee-africa-jan2027',
    'January 2027 undergraduate award for eligible African-domiciled applicants with international fee status. £6,500 in the entry year and £4,000 in each subsequent year for up to five years (maximum £22,500). Full-time on-campus eligible programmes only; Medicine and Dentistry excluded; programme fee must be £21,800 or above. No separate application; admissions team reviews eligibility. Deadline 31 January 2027 at 23:59 UK time. Partial tuition support, not fully funded.',
    '2027-01-31',
    '{"research_checked_at":"2026-12-02","discovery_method":"official_page_research_seed","requires_human_verification":true,"funding_type_suggestion":"tuition_only","structured_suggestions":{"funding":[{"value":"£6,500 in the entry year and £4,000 for each subsequent year up to five years; maximum £22,500","evidence":"The value of this scholarship is £6,500 in the entry year and £4,000 for any subsequent year of study for up to 5 years, up to a maximum of £22,500.","confidence":"high"}],"study_levels":[{"value":"Undergraduate","evidence":"Level of study Undergraduate","confidence":"high"}],"eligibility":[{"value":"African-domiciled applicants with international fee status; eligible full-time on-campus undergraduate programme; Medicine and Dentistry excluded; programme fee at least £21,800","evidence":"Full-time, on-campus programme (excludes Medicine and Dentistry). Programme fee must be £21,800 or above.","confidence":"high"}],"deadlines":[{"value":"31 January 2027, 23:59 UK time","evidence":"Sunday 31 January 2027 at 23:59 (UK time)","confidence":"high"}]}}',
    'pending'
  ),
  (
    'fas-cand-dundee-africa-sep2027','fas-src-dundee','Vice Chancellor''s Africa Undergraduate Scholarship (September 2027)','University of Dundee','United Kingdom',
    'https://www.dundee.ac.uk/scholarships/vice-chancellors-africa-undergraduate-scholarship-september-2027',
    'https://www.dundee.ac.uk/scholarships/vice-chancellors-africa-undergraduate-scholarship-september-2027',
    'fas-seed-dundee-africa-sep2027',
    'September 2027 undergraduate award for eligible African-domiciled applicants with international fee status. £2,000 in the entry year and for each subsequent year up to five years (maximum £10,000). Full-time on-campus eligible programmes only; Medicine and Dentistry excluded; programme fee must be £19,450 or above. No separate application; admissions team reviews eligibility. Deadline 11 October 2027 at 23:59 UK time. Partial tuition support, not fully funded.',
    '2027-10-11',
    '{"research_checked_at":"2026-12-02","discovery_method":"official_page_research_seed","requires_human_verification":true,"funding_type_suggestion":"tuition_only","structured_suggestions":{"funding":[{"value":"£2,000 in the entry year and each subsequent year for up to five years; maximum £10,000","evidence":"The value of this scholarship is £2,000 in the entry year and for any subsequent year of study for up to 5 years, up to a maximum of £10,000.","confidence":"high"}],"study_levels":[{"value":"Undergraduate","evidence":"Level of study Undergraduate","confidence":"high"}],"eligibility":[{"value":"African-domiciled applicants with international fee status; eligible full-time on-campus undergraduate programme; Medicine and Dentistry excluded; programme fee at least £19,450","evidence":"Undergraduate: full-time, on-campus programme (excludes Medicine and Dentistry). Programme fee must be £19,450 or above.","confidence":"high"}],"deadlines":[{"value":"11 October 2027, 23:59 UK time","evidence":"Monday 11 October 2027 at 23:59 (UK time)","confidence":"high"}]}}',
    'pending'
  ),
  (
    'fas-cand-leeds-intl-2027','fas-src-leeds','Undergraduate International Excellence Scholarships 2027','University of Leeds','United Kingdom',
    'https://www.leeds.ac.uk/scholarship/15/undergraduate-international-excellence-scholarships-2027',
    'https://www.leeds.ac.uk/scholarship/15/undergraduate-international-excellence-scholarships-2027',
    'fas-seed-leeds-intl-2027',
    '2027 undergraduate award for international-fee students with an eligible September 2027 course offer, entering Year 1 and self-funded or partially funded. Tuition-fee discounts of £3,000, £6,000 or £16,000 for year one, or selected three-year awards up to £8,000 per year. Application required by 11 April 2027. Medicine and Dental Surgery are excluded. Not a living-cost award.',
    '2027-04-11',
    '{"research_checked_at":"2026-12-02","discovery_method":"official_page_research_seed","requires_human_verification":true,"funding_type_suggestion":"tuition_only","structured_suggestions":{"funding":[{"value":"£3,000, £6,000 or £16,000 first-year tuition discount; selected three-year tuition discounts up to £8,000 per year","evidence":"First year award of £3,000, £6,000 or £16,000 tuition fee discount or, three-year award of tuition fee discount worth up to £8,000 per year.","confidence":"high"}],"study_levels":[{"value":"Undergraduate","evidence":"Study level Undergraduate","confidence":"high"}],"eligibility":[{"value":"International fee status; eligible undergraduate offer for September 2027; entering Year 1; self-funded or partially funded; Medicine and Dental Surgery excluded","evidence":"Have a conditional or unconditional offer for an eligible undergraduate course starting in September 2027.","confidence":"high"}],"deadlines":[{"value":"11 April 2027","evidence":"Final deadline 11 April 2027","confidence":"high"}]}}',
    'pending'
  ),
  (
    'fas-cand-essex-intl-2027','fas-src-essex','International Undergraduate Scholarship (2027-28)','University of Essex','United Kingdom',
    'https://www.essex.ac.uk/scholarships/international-undergraduate-scholarship',
    'https://www.essex.ac.uk/scholarships/international-undergraduate-scholarship',
    'fas-seed-essex-intl-2027',
    '2027-28 undergraduate award for overseas-fee international students from specified countries, including all African Union member states. £5,000 tuition-fee discount for the first year only. Automatic consideration for eligible applicants; no separate form. The official page search extract did not provide a separate scholarship deadline; do not infer one from admissions deadlines. Not fully funded.',
    NULL,
    '{"research_checked_at":"2026-12-02","discovery_method":"official_page_research_seed","requires_human_verification":true,"funding_type_suggestion":"tuition_only","structured_suggestions":{"funding":[{"value":"£5,000 tuition fee discount for the first year of study in 2027-28","evidence":"The award is offered as a £5,000 discount on your tuition fees for the first year of study in 2027-28 only.","confidence":"high"}],"study_levels":[{"value":"Undergraduate","evidence":"Level Undergraduate","confidence":"high"}],"eligibility":[{"value":"Overseas-fee international applicants from specified countries; African Union member states are included","evidence":"Africa | All member states of the African Union","confidence":"high"}],"deadlines":[]}}',
    'pending'
  );


-- Oxford's 2027 Reach Oxford cycle is announced but its detailed application
-- instructions are scheduled to appear in January 2027; retain as a pending lead.
INSERT OR IGNORE INTO scholarship_sources
  (id,name,official_domain,source_url,source_type,country,check_frequency_days,notes,is_active)
VALUES
  ('fas-src-oxford','University of Oxford Scholarships','ox.ac.uk','https://www.ox.ac.uk/admissions/undergraduate/fees-and-funding/oxford-bursaries-and-scholarships/reach-oxford','university','United Kingdom',14,'Official Reach Oxford page; recheck when 2027 application instructions are published in January.',1);

INSERT OR IGNORE INTO scholarship_candidates
  (id,source_id,title,provider,destination_country,official_url,normalized_url,content_fingerprint,summary,application_deadline,extracted_data_json,review_status)
VALUES
  (
    'fas-cand-oxford-reach-2027','fas-src-oxford','Reach Oxford Scholarship (2027 entry)','University of Oxford','United Kingdom',
    'https://www.ox.ac.uk/admissions/undergraduate/fees-and-funding/oxford-bursaries-and-scholarships/reach-oxford',
    'https://www.ox.ac.uk/admissions/undergraduate/fees-and-funding/oxford-bursaries-and-scholarships/reach-oxford',
    'fas-seed-oxford-reach-2027',
    '2027-entry undergraduate scholarship for nationals of eligible low-income / DAC ODA countries, including Somalia. Covers course fees, a grant for living costs and one return air fare per year for 3 or 4 years depending on course length. Applicants must first secure an Oxford admission offer; highest academic ability, financial need and social commitment are considered. Medicine is excluded. The University says 2027 application details will be published in January 2027; the published scholarship deadline is 26 January 2027 at 12 noon UK time. Highly competitive; around 2–3 awards per year. Keep pending until the 2027 application instructions are released and checked.',
    '2027-01-26',
    '{"research_checked_at":"2026-12-02","discovery_method":"official_page_research_seed","requires_human_verification":true,"funding_type_suggestion":"fully_funded","application_deadline_time":"12:00 UK time","application_details_expected":"January 2027","structured_suggestions":{"funding":[{"value":"Course fees, a grant for living costs and one return air fare per year","evidence":"Course fees, a grant for living costs and one return air fare per year","confidence":"high"}],"study_levels":[{"value":"Undergraduate","evidence":"Undergraduate","confidence":"high"}],"eligibility":[{"value":"Nationals of eligible DAC ODA countries including Somalia; new undergraduate students; all listed subjects except Medicine; admission offer required","evidence":"Somalia","confidence":"high"}],"deadlines":[{"value":"26 January 2027, 12 noon UK time; 2027 application details published in January 2027","evidence":"For 2027 entry applicants who apply by the 26 January 2027 scholarship deadline","confidence":"high"}]}}',
    'pending'
  );
