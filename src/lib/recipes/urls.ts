// URLs for the git reference. Every link to a recipe goes through these so
// the routes under app/git and the links to them can't drift apart.

export const GIT_PATH = "/git";

export function recipeHref(recipe: { slug: string }) {
  return `${GIT_PATH}/${recipe.slug}`;
}
