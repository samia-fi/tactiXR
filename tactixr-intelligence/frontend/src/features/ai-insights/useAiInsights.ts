import { useEffect, useMemo, useRef, useState } from "react";
import type { AnalysisResult } from "../../types";
import type { AiReport, Language } from "./types";
import { generateReport } from "./api";

export function useAiInsights(result: AnalysisResult | null) {
  const snapshot = useMemo(
    () =>
      result?.validation.analysis_ready && result.calibration?.confirmed
        ? { id: crypto.randomUUID(), data: structuredClone(result) }
        : null,
    [result],
  );
  const [language, setLanguage] = useState<Language>("en");
  const [saved, setSaved] = useState<AiReport | null>(null),
    [errorState, setError] = useState<{
      id: string;
      language: Language;
      message: string;
    } | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null),
    [notice, setNotice] = useState("");
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const current = useRef(snapshot),
    requestedLanguage = useRef(language),
    pending = useRef(false),
    alive = useRef(true);
  current.current = snapshot;
  requestedLanguage.current = language;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setSaved(null);
    setError(null);
    setNotice("");
  }, [snapshot?.id]);
  const report =
    snapshot &&
    saved?.analysis_id === snapshot.id &&
    saved.language === language
      ? saved
      : null;
  async function generate() {
    if (!snapshot || pending.current) return;
    const captured = snapshot,
      locale = language;
    pending.current = true;
    setGeneratingId(captured.id);
    setStartedAt(Date.now());
    setError(null);
    setNotice("");
    try {
      const next = await generateReport({
        ...captured.data,
        analysis_id: captured.id,
        language: locale,
      });
      if (!alive.current) return;
      if (
        current.current?.id !== captured.id ||
        requestedLanguage.current !== locale
      ) {
        setNotice(
          "The tactic or language changed during generation. The older report was discarded.",
        );
        return;
      }
      setSaved(next);
    } catch (e) {
      if (
        alive.current &&
        current.current?.id === captured.id &&
        requestedLanguage.current === locale
      )
        setError({
          id: captured.id,
          language: locale,
          message: (e as Error).message,
        });
    } finally {
      pending.current = false;
      if (alive.current) setStartedAt(null);
    }
  }
  return {
    language,
    setLanguage,
    report,
    generate,
    generating: startedAt !== null,
    generatingCurrent: generatingId === snapshot?.id,
    startedAt,
    analysisId: snapshot?.id || null,
    ready: !!snapshot,
    error:
      snapshot &&
      errorState?.id === snapshot.id &&
      errorState.language === language
        ? errorState.message
        : "",
    notice,
  };
}
export type AiInsightsState = ReturnType<typeof useAiInsights>;
