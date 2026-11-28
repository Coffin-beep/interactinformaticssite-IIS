export type Difficulty = "easy" | "medium" | "hard";
export type AnswerFormat = "TEXT" | "INTEGER" | "DECIMAL" | "CODE";

export interface PublicTask {
  id: string;
  taskNumber: number;
  topic: string | null;
  topics: string[];
  difficulty: Difficulty;
  condition: string;
  answerFormat: AnswerFormat;
  isDemo?: boolean;
  isOriginal?: boolean;
}

export interface TaskPageResult {
  tasks: PublicTask[];
  total: number;
  page: number;
  limit: number;
  topics: string[];
  source: "database" | "fixture";
}

export interface TaskFilters {
  taskNumber?: number;
  topic?: string;
  difficulty?: Difficulty;
  page?: number;
  limit?: number;
}

export interface HomeStats {
  taskCount: number;
  topicCount: number;
  taskTypeCount: number;
  demoTaskCount: number;
  source: "database" | "fixture";
}
