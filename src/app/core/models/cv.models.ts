// SCRUM-170 - Contract of SCRUM-169 backend CvResponse (camelCase JSON)
export interface CandidateCv {
  cvId: string;
  originalFileName: string;
  contentType: string;
  fileSizeBytes: number;
  uploadedAtUtc: string;
}
