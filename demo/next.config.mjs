/** @type {import('next').NextConfig} */
const config = {
  transpilePackages: ["@iserlabs/os-kit", "@iserlabs/web-kit"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};
export default config;
