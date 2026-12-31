-- Recruitee careers sites (for example DVT in Johannesburg) publish their open jobs as public JSON.
ALTER TABLE companies MODIFY ats_type ENUM('greenhouse','lever','ashby','workable','teamtailor','smartrecruiters','recruitee','none') NOT NULL DEFAULT 'none';
