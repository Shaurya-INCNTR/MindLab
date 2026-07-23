@echo off
echo 🚀 Building MindLab Web App for Production Deployment
echo ==================================================

REM Clean previous builds
echo 🧹 Cleaning previous builds...
if exist dist rmdir /s /q dist
if exist .expo rmdir /s /q .expo

REM Install dependencies if needed
echo 📦 Installing dependencies...
call npm install

REM Build the web app
echo 🔨 Building web app...
call npx expo export:web

REM Check if build was successful
if exist dist (
    echo ✅ Build successful! Files ready in 'dist' folder
    echo.
    echo 🌐 Ready for deployment!
    echo.
    echo Next steps:
    echo 1. For Netlify: Drag the 'dist' folder to netlify.com
    echo 2. For Vercel: Run 'vercel --prod'
    echo 3. For EC2: Upload dist contents to your server
) else (
    echo ❌ Build failed! Check the output above for errors.
    pause
    exit /b 1
)

pause