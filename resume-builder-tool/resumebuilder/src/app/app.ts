import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

type ChatRole = 'assistant' | 'user';

interface ChatMessage {
  role: ChatRole;
  text: string;
}

interface PersonalDetails {
  name: string;
  email: string;
  phone: string;
}

interface ExperienceItem {
  company: string;
  role: string;
  start: string;
  end: string;
  description: string;
}

interface EducationItem {
  institution: string;
  degree: string;
  start: string;
  end: string;
}

interface ResumeData {
  personal: PersonalDetails;
  summary: string;
  skills: string[];
  experience: ExperienceItem[];
  education: EducationItem[];
}

interface ResumeAnalysis {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  summary: string;
  recommendedSkills: string[];
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('Resume Builder AI');
  protected readonly chatInput = signal('');
  protected readonly jobDescription = signal('');
  protected readonly isLoaded = signal(false);
  protected readonly isGenerating = signal(false);
  protected readonly loadError = signal('');
  protected readonly messages = signal<ChatMessage[]>([
    {
      role: 'assistant',
      text:
        'Paste a job description and I will tailor your resume, estimate ATS alignment, and prepare a print-ready PDF view.'
    }
  ]);
  protected readonly baseResume = signal<ResumeData | null>(null);
  protected readonly tailoredResume = signal<ResumeData | null>(null);
  protected readonly analysis = signal<ResumeAnalysis | null>(null);
  protected readonly topKeywords = computed(() => this.extractKeywords(this.jobDescription()).slice(0, 12));

  constructor() {
    void this.loadResume();
  }

  protected async submitPrompt(): Promise<void> {
    const prompt = this.chatInput().trim();

    if (!prompt || this.isGenerating()) {
      return;
    }

    this.messages.update((messages) => [...messages, { role: 'user', text: prompt }]);
    this.chatInput.set('');
    this.jobDescription.set(prompt);
    this.isGenerating.set(true);

    const sourceResume = this.baseResume();

    if (!sourceResume) {
      this.messages.update((messages) => [
        ...messages,
        {
          role: 'assistant',
          text: 'Resume data is not loaded yet. Check data/personal.json and reload the app.'
        }
      ]);
      this.isGenerating.set(false);
      return;
    }

    const tailoredResume = this.createTailoredResume(sourceResume, prompt);
    const analysis = this.analyzeResumeMatch(tailoredResume, prompt);

    this.tailoredResume.set(tailoredResume);
    this.analysis.set(analysis);
    this.messages.update((messages) => [
      ...messages,
      {
        role: 'assistant',
        text: `Resume tailored for the job description. Estimated ATS alignment: ${analysis.score}%. Matched keywords: ${analysis.matchedKeywords.slice(0, 8).join(', ') || 'none detected'}.`
      }
    ]);
    this.isGenerating.set(false);
  }

  protected exportPdf(): void {
    window.print();
  }

  private async loadResume(): Promise<void> {
    try {
      const response = await fetch('/data/personal.json');

      if (!response.ok) {
        throw new Error(`Failed to load resume data (${response.status})`);
      }

      const resume = (await response.json()) as ResumeData;
      const normalizedResume = {
        ...resume,
        summary: resume.summary?.trim() || this.buildDefaultSummary(resume)
      } satisfies ResumeData;

      this.baseResume.set(normalizedResume);
      this.tailoredResume.set(normalizedResume);
      this.analysis.set({
        score: 0,
        matchedKeywords: [],
        missingKeywords: [],
        summary: 'Provide a job description to generate an ATS-aligned resume.',
        recommendedSkills: []
      });
      this.isLoaded.set(true);
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : 'Unknown error loading resume data');
    }
  }

  private createTailoredResume(resume: ResumeData, jobDescription: string): ResumeData {
    const keywords = this.extractKeywords(jobDescription);
    const normalizedSkillSet = new Map(resume.skills.map((skill) => [skill.toLowerCase(), skill]));

    for (const keyword of keywords.slice(0, 12)) {
      if (!normalizedSkillSet.has(keyword.toLowerCase())) {
        normalizedSkillSet.set(keyword.toLowerCase(), this.toTitleCase(keyword));
      }
    }

    return {
      ...resume,
      summary: this.buildTailoredSummary(resume, keywords),
      skills: Array.from(normalizedSkillSet.values()).slice(0, 18),
      experience: resume.experience.map((item) => ({
        ...item,
        description: this.rewriteExperience(item, keywords)
      }))
    };
  }

  private analyzeResumeMatch(resume: ResumeData, jobDescription: string): ResumeAnalysis {
    const keywords = this.extractKeywords(jobDescription);
    const resumeText = [
      resume.summary,
      resume.skills.join(' '),
      ...resume.experience.map((item) => `${item.role} ${item.description} ${item.company}`)
    ]
      .join(' ')
      .toLowerCase();
    const matchedKeywords = Array.from(new Set(keywords.filter((keyword) => resumeText.includes(keyword))));
    const missingKeywords = keywords.filter((keyword) => !matchedKeywords.includes(keyword));
    const totalKeywords = keywords.length || 1;
    const rawScore = Math.round((matchedKeywords.length / totalKeywords) * 100);

    return {
      score: Math.min(100, Math.max(35, rawScore)),
      matchedKeywords,
      missingKeywords,
      summary:
        matchedKeywords.length > 0
          ? `The tailored resume emphasizes ${matchedKeywords.slice(0, 6).join(', ')}.`
          : 'The job description needs more specific role keywords for a stronger ATS estimate.',
      recommendedSkills: missingKeywords.slice(0, 6).map((keyword) => this.toTitleCase(keyword))
    };
  }

  private buildDefaultSummary(resume: ResumeData): string {
    const latestExperience = resume.experience[0];
    const leadSkill = resume.skills[0] ?? 'software development';

    if (!latestExperience) {
      return `${resume.personal.name} is a candidate with experience in ${leadSkill}.`;
    }

    return `${resume.personal.name} is a ${latestExperience.role} with experience delivering ${leadSkill}-focused solutions at ${latestExperience.company}.`;
  }

  private buildTailoredSummary(resume: ResumeData, keywords: string[]): string {
    const focusWords = keywords.slice(0, 5).map((keyword) => this.toTitleCase(keyword));
    const baseSummary = this.buildDefaultSummary(resume);

    if (focusWords.length === 0) {
      return baseSummary;
    }

    return `${baseSummary} Targeting roles that require ${focusWords.join(', ')}.`;
  }

  private rewriteExperience(experience: ExperienceItem, keywords: string[]): string {
    const focusWords = keywords.slice(0, 4).map((keyword) => this.toTitleCase(keyword));

    if (focusWords.length === 0) {
      return experience.description;
    }

    return `${experience.description}. Delivered outcomes related to ${focusWords.join(', ')}.`;
  }

  private extractKeywords(jobDescription: string): string[] {
    const stopWords = new Set([
      'about',
      'after',
      'again',
      'along',
      'also',
      'among',
      'an',
      'and',
      'are',
      'based',
      'building',
      'candidate',
      'company',
      'data',
      'for',
      'from',
      'have',
      'into',
      'looking',
      'must',
      'our',
      'role',
      'team',
      'that',
      'the',
      'their',
      'then',
      'this',
      'with',
      'work',
      'years'
    ]);
    const words = jobDescription.toLowerCase().match(/[a-z][a-z+#.]{2,}/g) ?? [];
    const uniqueKeywords: string[] = [];

    for (const word of words) {
      if (stopWords.has(word) || uniqueKeywords.includes(word)) {
        continue;
      }

      uniqueKeywords.push(word);
    }

    return uniqueKeywords;
  }

  private toTitleCase(value: string): string {
    return value
      .split(/\s+/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
}
