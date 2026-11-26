export interface Entry { title: string; org?: string; dateline?: string; bullets: string[] }
export interface ResumeDoc { name: string; headline: string; contactLine: string;
  sections: { heading: string; paragraph?: string; list?: string[]; entries?: Entry[] }[] }
