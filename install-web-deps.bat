@echo off
echo 📦 Installing Web Dependencies for React Native Web Build
echo =========================================================

echo.
echo Installing webpack and related packages...
call npm install --save-dev @expo/webpack-config webpack webpack-cli webpack-dev-server

echo.
echo Installing web-specific polyfills...
call npm install --save buffer stream-browserify path-browserify

echo.
echo Ensuring React Native Web is installed...
call npm install --save react-native-web

echo.
echo ✅ Web dependencies installed!
echo.
echo Now try: npm run web-build
echo.
pause