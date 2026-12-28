export interface SessionUser {
  id: number;
  username: string;
  fullname: string;
  role: 'admin' | 'user';
}

export interface UserRecord {
  id: number;
  username: string;
  fullname: string;
  password?: string;
  role: 'admin' | 'user';
  status: string; // '1' | '0'
}

export interface TopicRecord {
  topic_id: number;
  topic: string;
  document_count?: number;
}

export interface SectionRecord {
  section_id: number;
  section: string;
  topic_id: number;
  topic?: string;
}

export interface SubSectionRecord {
  subsec_id: number;
  sub_section: string;
  topic_id: number;
  section_id: number;
  topic?: string;
  section?: string;
  document_count?: number;
  documents?: DocumentRecord[];
}

export interface DocumentRecord {
  id: number;
  title: string;
  filename: string;
  subsec_id: number;
  topic_id: number;
  section_id: number;
  uploaded_by: number | null;
  upload_date: string;
}

export interface PublicDocumentRecord {
  id: number;
  title: string;
  filename: string;
  subsec_id: number;
  topic_id: number;
  section_id: number;
  upload_date: string;
  can_delete: boolean;
}

export interface SectionWithSubSections {
  section_id: number;
  section_name: string;
  sub_sections: SubSectionRecord[];
}

export interface TopicDetailResponse {
  topic: TopicRecord;
  sections: SectionWithSubSections[];
}

export interface InstitutionSettings {
  hospital_name: string;
  hospital_location: string;
  system_title: string;
  system_short_title: string;
}
