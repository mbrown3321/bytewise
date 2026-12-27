import { Exercise, ExerciseCode, Hint } from "./exercise";

export { Exercise, Hint } from "./exercise";
export { ExerciseClient } from "./exercise-client";
export {
  EXERCISE_PASSED_EVENT,
  type ExercisePassedDetail,
} from "./use-exercise";

/** Spread into the MDX components map to make exercises available in lessons. */
export const exerciseComponents = { Exercise, ExerciseCode, Hint };
