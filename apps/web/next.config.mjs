/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    '@roamly/api-client',
    '@roamly/design-tokens',
    '@roamly/shared-types',
    '@roamly/shared-utils',
  ],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
      },
    ],
  },
};

export default nextConfig;
