-- Teamtailor careers sites (for example Bamboo) publish a public RSS feed of their jobs.
ALTER TABLE companies MODIFY ats_type ENUM('greenhouse','lever','ashby','workable','teamtailor','smartrecruiters','none') NOT NULL DEFAULT 'none';
