export type PracticeAnswer = { wordId: string; answer: "KNOWN" | "NEEDS_REVIEW" };
export type PracticeSession = {
  queue: string[];
  answers: PracticeAnswer[];
  deferred: string[];
  omitted: string[];
  review: number | null;
};
export type PracticeNavigation = "next" | "previous" | "skip";

export function newPracticeSession(ids: readonly string[]): PracticeSession {
  return { queue: [...new Set(ids)], answers: [], deferred: [], omitted: [], review: null };
}
export function practiceCurrentId(session: PracticeSession): string | undefined {
  return session.review === null ? session.queue[0] : session.answers[session.review]?.wordId;
}
export function practiceRecordedAnswer(session: PracticeSession): boolean | null {
  const answer = session.answers.find(row => row.wordId === practiceCurrentId(session));
  return answer ? answer.answer === "KNOWN" : null;
}
export function practiceCanGoBack(session: PracticeSession): boolean {
  if (session.review !== null) return session.review > 0;
  return session.answers.length - (practiceRecordedAnswer(session) === null ? 0 : 1) > 0;
}
export function recordPracticeAnswer(session: PracticeSession, known: boolean): PracticeSession {
  const wordId = session.queue[0];
  if (!wordId || session.review !== null || practiceRecordedAnswer(session) !== null) return session;
  return { ...session, answers: [...session.answers, { wordId, answer: known ? "KNOWN" : "NEEDS_REVIEW" }] };
}
export function navigatePractice(session: PracticeSession, action: PracticeNavigation): PracticeSession {
  if (action === "previous") {
    if (!practiceCanGoBack(session)) return session;
    return { ...session, review: session.review === null
      ? session.answers.length - (practiceRecordedAnswer(session) === null ? 1 : 2)
      : session.review - 1 };
  }
  if (action === "next") {
    if (session.review !== null) {
      const next = session.review + 1;
      return { ...session, review: next < session.answers.length && session.answers[next].wordId !== session.queue[0] ? next : null };
    }
    if (practiceRecordedAnswer(session) === null) return session;
    return { ...session, queue: session.queue.slice(1) };
  }
  if (session.review !== null || !session.queue.length || practiceRecordedAnswer(session) !== null) return session;
  const [wordId, ...remaining] = session.queue;
  // Defer once. A second skip (or the only remaining word) is left ungraded;
  // this bounds the session even when every word is skipped.
  if (remaining.length && !session.deferred.includes(wordId)) {
    return { ...session, queue: [...remaining, wordId], deferred: [...session.deferred, wordId] };
  }
  return { ...session, queue: remaining, omitted: [...session.omitted, wordId] };
}
