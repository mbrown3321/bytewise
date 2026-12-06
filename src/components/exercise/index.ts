import { Exercise, ExerciseCode, Hint } from "./exercise";

export { Exercise, Hint } from "./exercise";
export {
  EXERCISE_PASSED_EVENT,
  ExerciseClient,
  type ExercisePassedDetail,
} from "./exercise-client";

/** Spread into the MDX components map to make exercises available in lessons. */
export const exerciseComponents = { Exercise, ExerciseCode, Hint };
