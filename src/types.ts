export interface ProjectInfo {
  name: string;
  path: string;
  techStack: string[];
  description: string;
  features: string[];
  lastModified: Date;
  type: 'web-app' | 'cli-tool' | 'library' | 'other';
}

export interface Activity {
  timestamp: Date;
  file: string;
  action: 'created' | 'modified' | 'deleted';
  language: string;
  linesChanged?: number;
}

export interface PostContent {
  text: string;
  hashtags: string[];
  projectName: string;
  type: 'manual' | 'daily-summary';
}

// Add these interfaces to your types.ts file
export interface OpenAIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface OpenAIChoice {
  message: OpenAIMessage;
  finish_reason: string;
  index: number;
}

export interface OpenAIResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: OpenAIChoice[];
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}
