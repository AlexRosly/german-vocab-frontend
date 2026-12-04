"use client";
import { WordImage } from "./word-image";
import { useRef, useState } from "react";
import { barePracticeGerman, correctPracticeArticle, fullPracticeGerman, practicePlurals, type NounArticle, type PracticeMode, type PracticeWord } from "@/lib/practice-modes";
import { displayTranslation } from "@/lib/word-view";
import type { WordExample } from "@/lib/card-draft";
import { useI18n } from "./ui-language-provider";
import styles from "./practice-card.module.css";
import { neutralCardStyle } from "@/lib/organization-client";
import { WrittenAnswer } from "./written-answer";

export function PracticeCard({ imagesEnabled = false, neutralColor, word, mode, examples, revealed, onReveal, onAnswer, saving, speechSupported, onSpeak, onSpeakExample, last, recordedAnswer, reviewing, canGoBack, deferred, onPrevious, onNext, onSkip }: {
  imagesEnabled?: boolean; neutralColor?: string|null; word: PracticeWord; mode: PracticeMode; examples: WordExample[]; revealed: boolean;
  onReveal: () => void; onAnswer: (known: boolean) => void; saving: boolean;
  speechSupported: boolean; onSpeak: () => void; onSpeakExample: (example: WordExample) => void; last: boolean;
  recordedAnswer: boolean|null; reviewing: boolean; canGoBack: boolean; deferred: boolean;
  onPrevious: () => void; onNext: () => void; onSkip: () => void;
}) {
  const { t } = useI18n();
  const [choice, setChoice] = useState<NounArticle | null>(null);
  const choiceLock = useRef(false);
  const [writtenResult, setWrittenResult] = useState<boolean | null>(null);
  const pluralMode = mode === "plural";
  const spellingMode = mode === "spelling";
  const writtenMode = pluralMode || spellingMode;
  const articleMode = mode === "article";
  const answered = recordedAnswer !== null;
  const answerVisible = answered || (writtenMode ? writtenResult !== null : articleMode ? choice !== null : revealed);
  const color = mode !== "forward" ? "article-neutral" : word.grammaticalNumber === "plural" ? "article-orange" : word.article === "der" ? "article-blue" : word.article === "das" ? "article-green" : word.article === "die" ? "article-red" : "article-neutral";

  function choose(article: NounArticle) {
    if (choiceLock.current || saving || answered || reviewing) return;
    choiceLock.current = true; setChoice(article); onAnswer(correctPracticeArticle(word, article));
  }

  return <div className={`study-card ${color} ${styles.card}`} style={neutralCardStyle(word,neutralColor)}>
    <p className="eyebrow">{t(mode === "reverse" ? "Перевод → немецкий" : articleMode ? "Выберите артикль" : spellingMode ? "Написание по переводу" : pluralMode ? "Введите множественное число" : "Немецкий → перевод")}</p>
    {reviewing && <p role="status" className={styles.hint}>{t("Просмотр прошлого ответа. Прогресс не меняется.")}</p>}
    {deferred && !answered && !reviewing && <p className={styles.hint}>{t("Отложенное слово. Повторный пропуск оставит его без оценки.")}</p>}
    <h3 dir="auto">{((mode === "reverse" && !answerVisible) || (spellingMode && !answerVisible)) ? word.selectedTranslation.text : articleMode && !answerVisible ? `___ ${barePracticeGerman(word)}` : fullPracticeGerman(word)}</h3>

    {(mode === "forward" || answerVisible) && <button type="button" className="speak-button" disabled={!speechSupported || saving} onClick={onSpeak}>{t("🔊 Прослушать")}</button>}

    {articleMode && <>
      <div className={styles.articleChoices} role="group" aria-label={t("Выберите артикль")}>
        {(["der", "die", "das"] as const).map(article => <button key={article} type="button" disabled={answered || choice !== null || saving || reviewing} aria-pressed={choice === article}
          className={!answerVisible ? "" : article === word.article ? styles.correct : article === choice ? styles.incorrect : ""}
          onClick={() => choose(article)}>{article}</button>)}
      </div>
      {answerVisible && <p role="status" className={recordedAnswer ? styles.success : styles.error}>
        {recordedAnswer ? t("Верно!") : t("Правильный артикль: {0}", { 0: word.article })}
      </p>}
    </>}

    {writtenMode && !reviewing && (!answered || writtenResult !== null) && <WrittenAnswer word={word} mode={spellingMode ? "spelling" : "plural"} saving={saving} onChecked={correct => { setWrittenResult(correct); onAnswer(correct); }} />}

    {answerVisible && <div className="study-answer">
      <WordImage key={word.id} wordId={word.id} german={word.german} enabled={imagesEnabled} />
      <h4 dir="auto">{displayTranslation(word, t("Перевод отсутствует"))}</h4>
      {pluralMode && (reviewing || writtenResult === null) && <p><strong>{t("Множественное число:")}</strong> {practicePlurals(word).map(form => `die ${form}`).join(" / ")}</p>}
      {!pluralMode && word.pluralForm && <p>{t("Множественное число:")} {word.pluralForm}</p>}
      {word.notes && <p>{word.notes}</p>}
      {examples.slice(0, 2).map(example => <div key={example.id} className="study-example">
        <p>{example.german}</p><p dir="auto">{displayTranslation(example, t("Перевод отсутствует"))}</p>{example.selectedTranslation.source === "personal" && <p>{t("Мой перевод примера")}</p>}
        <button type="button" className="small-button secondary-button" disabled={!speechSupported || saving} onClick={() => onSpeakExample(example)}>{t("🔊 Слушать пример")}</button>
      </div>)}
    </div>}

    {!articleMode && !writtenMode && !answered && !reviewing && <div className="study-card-actions">
      {!answerVisible && <button type="button" className="study-reveal-button" onClick={onReveal} disabled={saving}>{t(mode === "reverse" ? "Показать немецкое слово" : "Показать перевод")}</button>}
      {(mode === "forward" || answerVisible) && <>
        <button type="button" className="study-unknown-button" disabled={saving} onClick={() => onAnswer(false)}>{t(mode === "reverse" ? "Не вспомнил" : "Не знаю — повторить позже")}</button>
        <button type="button" className="study-known-button" disabled={saving} onClick={() => onAnswer(true)}>{t(mode === "reverse" ? "Вспомнил" : "Знаю слово")}</button>
      </>}
    </div>}
    {answered && <p role="status">{t("Ответ выбран:")} <strong>{t(recordedAnswer ? "Знаю" : "Нужно повторить")}</strong></p>}
    <div className={styles.navigation} role="group" aria-label={t("Навигация тренировки")}>
      <button type="button" className="secondary-button" disabled={saving || !canGoBack} onClick={onPrevious}>{t("Назад")}</button>
      {!answered && !reviewing && <button type="button" className="secondary-button" disabled={saving} onClick={onSkip}>{t("Пропустить слово")}</button>}
      {(answered || reviewing) && <button type="button" disabled={saving} onClick={onNext}>{t(last && !reviewing ? "Завершить тренировку" : "Следующая карточка")}</button>}
    </div>
    {!answered && !reviewing && <p className={styles.hint}>{t("Пропуск откладывает слово в конец. Оно не получает оценку и не меняет прогресс.")}</p>}
  </div>;
}
