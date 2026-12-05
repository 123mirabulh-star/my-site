export interface EducationalQualification {
  id: string;
  examLevel: string; // e.g. "SSC / Dakhil / O-Level", "HSC / Alim / A-Level", "Degree / Honors (B.A/B.Sc/B.Com)", "Masters (M.A/M.Sc)", "Other"
  boardOrUniversity: string;
  passingYear: string;
  subjectOrGroup: string;
  resultOrGpa: string;
}

export interface JobApplication {
  id: string;
  trackingId: string; // e.g. "JOB-2026-0001"
  postAppliedFor: string;
  fullNameEn: string;
  fullNameBn?: string;
  fatherName: string;
  motherName: string;
  dateOfBirth: string; // YYYY-MM-DD
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup?: string;
  religion?: string;
  maritalStatus?: string;
  nidOrBirthReg: string;
  phone: string;
  email: string;
  presentAddress: string;
  permanentAddress: string;
  qualifications: EducationalQualification[];
  experienceYears?: string;
  experienceDetails?: string;
  specialSkills?: string;
  photoUrl?: string; // base64 or URL
  signatureUrl?: string; // base64 or URL
  submittedAt: string; // ISO datetime
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface JobAdmitCard {
  id: string;
  applicantId: string; // foreign key to JobApplication.id
  trackingId: string; // foreign key to JobApplication.trackingId
  examRollNo: string; // e.g. "ROLL-2026-1001"
  examDate: string; // e.g. "2026-11-20"
  examTime: string; // e.g. "10:00 AM - 12:00 PM"
  examCenter: string; // e.g. "Main Academic Building, Room 204"
  instructions: string;
  isPublished: boolean; // Publish / Unpublish Toggle
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
  generatedBy?: string;
}

export const DEFAULT_EXAM_INSTRUCTIONS = `1. Candidates must bring this printed Admit Card to the Examination Hall.
2. Candidates must report to the examination center at least 30 minutes before the examination starts.
3. Bring black ballpoint pens. Use of pencil or erasable pen in the answer sheet is strictly prohibited.
4. Mobile phones, smart watches, programmable calculators, bags, and electronic communication devices are strictly forbidden inside the hall.
5. The signature in the attendance sheet must match the applicant's signature on the admit card.
6. Any attempt to adopt unfair means or disrupt the exam will lead to immediate disqualification.
7. Original NID or relevant educational certificates may be verified during the oral/viva examination.
8. No TA/DA will be provided for attending the examination.`;

export interface JobCircular {
  id: string;
  circularNo: string; // e.g. "CIR-2026-001"
  title: string;
  postNames: string[];
  description?: string;
  publishDate: string; // YYYY-MM-DD
  deadlineDate: string; // YYYY-MM-DD
  status: 'active' | 'inactive'; // 'active' = Publish on Website, 'inactive' = Draft / Hide from Website
  admitCardsPublished: boolean; // Admit Cards Published vs Admit Cards Hidden
  createdAt: string;
  updatedAt: string;
}

export interface RecruitmentSettings {
  isCircularActive: boolean; // Master toggle: Active (Publish on Website) vs Draft/Inactive (Hide)
  isAdmitCardPublished: boolean; // Master toggle: Admit Cards Published vs Admit Cards Hidden
  activeCircularTitle?: string;
  deadlineDate?: string;
  updatedAt?: string;
}

export interface RecruitmentStatusResponse {
  success: boolean;
  isCareersActive: boolean; // true only if circular is active and deadline not passed
  isAdmitCardActive: boolean; // true only if admit cards are published
  settings: RecruitmentSettings;
  circulars: JobCircular[];
  activeCircularsCount: number;
  publishedAdmitCardsCount: number;
  totalApplicationsCount: number;
}

