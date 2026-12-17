export interface ProfileRequest {
  fullName: string;
  phone: string | null;
  dateOfBirth: string | null;
  location: string | null;
  headline: string | null;
  summary: string | null;
}
export interface DatedRequest {
  startDate: string;
  endDate: string | null;
  description: string | null;
}
export interface EducationRequest extends DatedRequest {
  schoolName: string;
  degree: string | null;
  major: string | null;
}
export interface ExperienceRequest extends DatedRequest {
  companyName: string;
  jobTitle: string;
}
export interface Education extends EducationRequest { educationId: number; }
export interface Experience extends ExperienceRequest { experienceId: number; }
export interface Skill { skillId: string; skillName: string; }
export interface SkillSelection { skillId: string; proficiency: string | null; }
export interface CandidateSkill extends Skill { proficiency: string | null; }
export interface CandidateProfile extends ProfileRequest {
  candidateProfileId: number;
  email: string;
  avatarUrl: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  educations: Education[];
  experiences: Experience[];
  skills: CandidateSkill[];
}
