-- MAT-279: readers can no longer write progress through the old tables, whose
-- triggers copy it (and its XP) into completions. record_quiz_answer took the
-- caller's word that an answer was correct, and lesson_progress that a lesson
-- was completed. The app saves through submit_attempt instead.
--
-- Apply this only once the app that uses submit_attempt is live: older
-- versions can't save without these rights. To go back to one, grant them
-- again. MAT-280 drops the tables and functions.

revoke execute on function public.record_exercise_attempt(text, text, text, text, text, text, text, int, int) from authenticated;
revoke execute on function public.record_quiz_answer(text, text, text, text, int[], int, text, boolean) from authenticated;
revoke insert, update, delete, truncate on public.lesson_progress from anon, authenticated;
