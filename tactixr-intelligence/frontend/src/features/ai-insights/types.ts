import type { AnalysisResult } from "../../types";
export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };
export type Language = "en" | "fr";
export interface Evidence {
  metric: string;
  value: Json;
  source_path: string;
}
export interface Finding {
  title: string;
  explanation: string;
  evidence: Evidence[];
}
export interface AiReport {
  status: "success";
  analysis_id: string;
  language: Language;
  insights: {
    tactical_summary: string;
    strengths: Finding[];
    weaknesses: Finding[];
    optimization_comparison: {
      available: boolean;
      summary: string;
      improvements: string[];
      trade_offs: string[];
    };
    recommendations: {
      priority: "high" | "medium" | "low";
      title: string;
      action: string;
      reason: string;
      player_ids: string[];
      evidence: Evidence[];
      type: "ai_coaching_suggestion";
    }[];
    player_instructions: {
      player_id: string;
      instruction: string;
      tactical_purpose: string;
    }[];
    training_plan: { title: string; objective: string; instructions: string }[];
    limitations: string[];
  };
  metadata: {
    generated_by: string;
    source: "existing_tactical_engine";
    score_type: "heuristic";
    generated_at: string;
  };
}
export type AiRequest = AnalysisResult & {
  analysis_id: string;
  language: Language;
};
