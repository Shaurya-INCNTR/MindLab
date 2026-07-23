# Install Web Dependencies

# Install webpack and related packages for web builds
npm install --save-dev @expo/webpack-config webpack webpack-cli webpack-dev-server

# Install web-specific polyfills
npm install --save buffer stream-browserify path-browserify

# Install React Native Web if not already installed
npm install --save react-native-web

echo "Web dependencies installed! Now try: npm run web-build"