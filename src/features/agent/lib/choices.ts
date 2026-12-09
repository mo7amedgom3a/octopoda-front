import type { AgentChoiceQuestion } from '../schemas/events'

/** `Prompt: Label` per answered question, for the record and the transcript. */
export function answerLines(
  questions: AgentChoiceQuestion[],
  answers: Record<string, string[]>,
): string[] {
  return questions.flatMap((question) => {
    const chosen = (answers[question.id] ?? []).map(
      (id) => question.options.find((option) => option.id === id)?.label ?? id,
    )
    if (chosen.length === 0) return []
    return questions.length === 1
      ? [chosen.join(', ')]
      : [`${question.prompt.replace(/\?$/, '')}: ${chosen.join(', ')}`]
  })
}

/** The recommended option of every question (the first one when none is marked). */
export function recommendedAnswers(questions: AgentChoiceQuestion[]): Record<string, string[]> {
  return Object.fromEntries(
    questions.map((question) => [
      question.id,
      [question.recommended ?? question.options[0]?.id ?? ''].filter(Boolean),
    ]),
  )
}
