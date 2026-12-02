export type Difficulty = "easy" | "medium" | "hard";
export type AnswerFormat = "TEXT" | "INTEGER" | "DECIMAL" | "CODE";

export interface PublicTask {
  id: string;
  /** Official EGE task type number (1–27), independent from the catalog number. */
  taskNumber: number;
  /** Unique internal identifier for this task variation in the practice catalog. */
  catalogNumber: number | null;
  topic: string | null;
  topics: string[];
  difficulty: Difficulty;
  condition: string;
  imageUrl: string | null;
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
  catalogNumbers: number[];
  source: "database" | "fixture";
}

export interface TaskFilters {
  taskNumber?: number;
  catalogNumber?: number;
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
