import { Explanation, Option, Question, Quiz } from "./quiz";

export { Explanation, Option, Question, Quiz } from "./quiz";

/** Spread into the MDX components map to make quizzes available in lessons. */
export const quizComponents = { Quiz, Question, Option, Explanation };
