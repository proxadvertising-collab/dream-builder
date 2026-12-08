/** @type {import('next').NextConfig} */
const nextConfig = {
  // manifold-3d loads a .wasm file next to its JS; keep it as a normal Node package
  serverExternalPackages: ['manifold-3d'],
  outputFileTracingIncludes: {
    '/api/**/*': ['./node_modules/manifold-3d/manifold.wasm'],
  },
  poweredByHeader: false,
};
export default nextConfig;
