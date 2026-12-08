import { api } from "./api";
import type { ItemAnswer, ItemContent, Kind } from "./task";

/** The four unpaid practice items shown before a worker's first task of a kind (PRD 7). Answers stay on the server. */
export interface PracticeView {
  kind: Kind;
  items: { id: number; content: ItemContent }[];
}
export interface PracticeResult {
  kind: Kind;
  score: number;
  total: number;
  passed: boolean;
  right: boolean[];
}

export const loadPractice = (kind: Kind) => api<PracticeView>("GET", `/api/practice/${kind}`);
export const sendPractice = (kind: Kind, answers: ItemAnswer[]) => api<PracticeResult>("POST", `/api/practice/${kind}`, { answers });
