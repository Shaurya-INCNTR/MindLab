const createExpoWebpackConfigAsync = require('@expo/webpack-config');

module.exports = async function (env, argv) {
  const config = await createExpoWebpackConfigAsync(env, argv);
  
  // Add polyfills for React Native modules used in SJIC Lab
  config.resolve.fallback = {
    ...config.resolve.fallback,
    "crypto": require.resolve("expo-crypto"),
    "stream": require.resolve("stream-browserify"),
    "buffer": require.resolve("buffer"),
    "path": require.resolve("path-browserify"),
    "fs": false,
    "net": false,
    "tls": false,
  };

  // Add web-specific aliases for better compatibility
  config.resolve.alias = {
    ...config.resolve.alias,
    'react-native$': 'react-native-web',
    'react-native-maps': 'react-native-web-maps',
    '@stripe/stripe-react-native': false, // Exclude on web
    'expo-camera': false, // Exclude camera on web
    'react-native-fs': false, // File system not available on web
    '@react-native-community/datetimepicker': false, // Use HTML5 date inputs on web
    'react-native-webview': false, // Use iframe or regular web APIs
    '@react-native-picker/picker': false, // Use HTML select on web
    'react-native-image-picker': false, // Use HTML5 file input
    'expo-image-picker': false, // Use HTML5 file input
    'react-native-location': false, // Use web geolocation API
  };

  // Optimize bundle for production
  if (env.mode === 'production') {
    config.optimization = {
      ...config.optimization,
      splitChunks: {
        chunks: 'all',
        maxInitialRequests: Infinity,
        minSize: 0,
        cacheGroups: {
          vendor: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendors',
            chunks: 'all',
          },
          common: {
            name: 'common',
            minChunks: 2,
            chunks: 'all',
            enforce: true,
          },
        },
      },
    };
  }

  return config;
};
