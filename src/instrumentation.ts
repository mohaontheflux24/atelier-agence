/** Au démarrage du serveur : crée les données de départ (packs, options, templates, compte admin) si la base est vide. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { db } = await import("./lib/db");
    const [users, packs] = await Promise.all([db.user.count(), db.pack.count()]);
    if (users > 0 && packs > 0) return;
    const { seedDatabase } = await import("./lib/seed");
    await seedDatabase(db);
  } catch (err) {
    console.error("[initialisation] impossible d'initialiser la base :", err instanceof Error ? err.message : err);
  }
}
