import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  experimental: { serverActions: { bodySizeLimit: "15mb" } },
  // Le moteur 3D est relu côté serveur pour être copié dans les sites publiés et les ZIP.
  outputFileTracingIncludes: { "/**": ["./public/3d/**"] },
  // Empêche le navigateur de garder une ancienne page en cache après une mise à jour :
  // les pages (HTML) sont toujours revalidées, les fichiers internes versionnés restent en cache.
  async headers() {
    return [
      {
        source: "/((?!_next/static|_next/image|favicon.ico).*)",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
