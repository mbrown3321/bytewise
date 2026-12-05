import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;
// bcrypt, which Supabase Auth uses, rejects passwords over 72 bytes.
const MAX_PASSWORD_BYTES = 72;

const email = z
  .string()
  .trim()
  .min(1, "Enter your email.")
  .pipe(z.email("Enter a valid email address."));

// Rules for a password the user is choosing, at sign up or reset.
const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  .refine(
    (password) =>
      new TextEncoder().encode(password).length <= MAX_PASSWORD_BYTES,
    "That password is too long.",
  );

export const logInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z.object({ email, password: newPassword });

export const emailSchema = z.object({ email });

export const newPasswordSchema = z.object({ password: newPassword });

export type Credentials = z.infer<typeof logInSchema>;

export type FieldErrors = Partial<Record<keyof Credentials, string>>;

export type AuthFormState = {
  // Echoed back so the email field keeps its value after an error.
  email?: string;
  fieldErrors?: FieldErrors;
  error?: string;
  checkEmail?: boolean;
};

type AuthSchema = z.ZodObject<Partial<Record<keyof Credentials, z.ZodType>>>;

// Validates the schema's fields from the form, returning the parsed data or
// the first error per field.
export function parseForm<S extends AuthSchema>(
  schema: S,
  formData: FormData,
):
  | { success: true; data: z.infer<S> }
  | { success: false; fieldErrors: FieldErrors } {
  const input = Object.fromEntries(
    Object.keys(schema.shape).map((key) => [key, formData.get(key) ?? ""]),
  );
  const result = schema.safeParse(input);
  if (result.success) return { success: true, data: result.data };

  const fieldErrors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof Credentials;
    fieldErrors[field] ??= issue.message;
  }
  return { success: false, fieldErrors };
}
