import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { CandidateProfile, ProfileRequest, Education, EducationRequest,
  Experience, ExperienceRequest, Skill, SkillSelection, CandidateSkill } from '../models/candidate-profile.models';

@Injectable({ providedIn: 'root' })
export class CandidateProfileApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/candidate/profile`;

  get() { return this.http.get<CandidateProfile>(this.url); }
  create(request: ProfileRequest) { return this.http.post<CandidateProfile>(this.url, request); }
  update(request: ProfileRequest) { return this.http.put<CandidateProfile>(this.url, request); }
  saveEducation(id: number | null, request: EducationRequest) {
    const url = `${this.url}/educations`;
    return id === null ? this.http.post<Education>(url, request) : this.http.put<Education>(`${url}/${id}`, request);
  }
  deleteEducation(id: number) { return this.http.delete<void>(`${this.url}/educations/${id}`); }
  saveExperience(id: number | null, request: ExperienceRequest) {
    const url = `${this.url}/experiences`;
    return id === null ? this.http.post<Experience>(url, request) : this.http.put<Experience>(`${url}/${id}`, request);
  }
  deleteExperience(id: number) { return this.http.delete<void>(`${this.url}/experiences/${id}`); }
  searchSkills(q: string) { return this.http.get<Skill[]>(`${environment.apiUrl}/skills`, { params: { q } }); }
  replaceSkills(skills: SkillSelection[]) { return this.http.put<CandidateSkill[]>(`${this.url}/skills`, { skills }); }
}
