// Keep the existing static-export configuration and exclude Node-only
// native packages from the browser bundle used by Transformers.js.
const nextConfig = {
  output: 'export',
  images: { unoptimized: true },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      'onnxruntime-node': false,
    };

    config.optimization.minimize = false;

    return config;
  },
};

module.exports = nextConfig;
