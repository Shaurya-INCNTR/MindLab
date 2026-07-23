@echo off
echo ðŸš€ Building MindLab Web App for EC2 Deployment
echo ===============================================

echo.
echo ðŸ§¹ Cleaning previous builds...
if exist dist rmdir /s /q dist
if exist web-build rmdir /s /q web-build

echo.
echo ðŸ“¦ Installing/updating dependencies...
call npm install

echo.
echo ðŸ”¨ Building web app using package.json script...
call npm run web-build
if exist dist goto :build_success
goto :check_build

:build_success
echo.
echo âœ… Build successful! 

if exist dist (
    echo ðŸ“ Build folder: dist
    set BUILD_FOLDER=dist
) else (
    echo ðŸ“ Build folder: web-build  
    set BUILD_FOLDER=web-build
)

echo.
echo ðŸ“Š Build contents:
dir /B %BUILD_FOLDER%

echo.
echo ðŸš€ Next steps to deploy to EC2:
echo.
echo 1. Create archive:
echo    cd %BUILD_FOLDER% ^&^& tar -czf webapp.tar.gz *
echo.
echo 2. Upload to EC2:
echo    scp -i "C:\path\to\your-key.pem" webapp.tar.gz root@YOUR_DEV_SERVER_IP:/var/www/html/
echo.
echo 3. SSH and extract:
echo    ssh -i "C:\path\to\your-key.pem" root@YOUR_DEV_SERVER_IP
echo    cd /var/www/html
echo    tar -xzf webapp.tar.gz
echo    rm webapp.tar.gz
echo.
goto :end

:check_build
if exist dist goto :build_success
if exist web-build goto :build_success

echo.
echo âŒ All build attempts failed!
echo.
echo ðŸ” Troubleshooting suggestions:
echo 1. Check if you have the latest Expo CLI: npm install -g @expo/cli
echo 2. Try: npx expo install --web
echo 3. Check package.json for web dependencies
echo 4. Ensure webpack.config.js is properly configured
echo.
pause
exit /b 1

:end
pause